/**
 * Characterization: the order cmdk gives search results in 0.5.0, pinned in
 * `test-fixtures/search-order-0.5.0.json` so the list rework (own listbox,
 * windowing, no cmdk) can prove it ranks the same way.
 *
 * The selector is loaded with every model in `test-fixtures/dataset/*.json`,
 * mounted and opened afresh for each query in `SEARCH_ORDER_QUERIES`, and the
 * query is set with a single `fireEvent.change`. Per query the golden file records:
 * - `system`: whether the system-default row matches;
 * - `favorites` / `all`: the first 20 option ids of each group in DOM order,
 *   extended to the end of a tie group that straddles position 20;
 * - `groupOrder`: the visible groups in DOM order;
 * - `ties`: runs of ids with equal `createModelFilter` scores.
 *
 * Order across tie groups is compared exactly and order within a tie group as
 * a set (the contract for the rework). Each query runs on a fresh mount, so
 * cmdk's tie order is the list order and the file does not depend on which
 * queries ran before.
 *
 * Regenerate (only after a deliberate change, and review the diff):
 *   UPDATE_GOLDEN=1 npx vitest run --project component src/components/search-order.test.tsx
 * The file is written only when every query ran, so a `-t` run cannot clobber it.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ModelSelector, SYSTEM_DEFAULT_VALUE } from './model-selector'
import { defaultFilter } from 'cmdk'
import { commandScore } from './command-score'
import { buildSearchIndex, createModelFilter, rankRows } from './model-search'
import { SEARCH_ORDER_QUERIES } from './search-order.queries'
import { defaultModelNormalizer } from '../utils/normalizers'
import { isDeprecated } from '../utils/helpers'
import type { AnyModel } from '../types'

/**
 * The clock every test here runs on. The dataset holds models with future
 * deprecation dates (the `gpt-5` family from 2026-12-11), and "past
 * deprecation" sorts last, so the order depends on the date. Only `Date` is
 * faked: React and user-event timers stay real.
 */
const PINNED_NOW = '2026-12-08T12:00:00Z'
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(PINNED_NOW))
})
afterEach(() => {
  vi.useRealTimers()
})

it('runs on the pinned clock', () => {
  expect(new Date(Date.now()).toISOString()).toBe('2026-12-08T12:00:00.000Z')
})

type GroupName = 'system' | 'favorites' | 'all'

interface QueryRecord {
  system: boolean
  favorites: string[]
  all: string[]
  groupOrder: GroupName[]
  ties: string[][]
}

type Golden = Record<string, QueryRecord>

interface DatasetFile {
  data: Record<string, unknown>[]
}

const TOP_N = 20
const GOLDEN_FILE = 'test-fixtures/search-order-0.5.0.json'
const UPDATE = (process.env as Record<string, string | undefined>).UPDATE_GOLDEN === '1'

// Node's fs, loaded at run time: `src` is typechecked without Node typings.
interface Fs {
  readFileSync(path: string, encoding: 'utf8'): string
  writeFileSync(path: string, data: string): void
}
const loadFs = async (): Promise<Fs> => (await import(/* @vite-ignore */ 'node:' + 'fs')) as Fs

// Vite-resolved glob keeps this free of Node typings.
const modules = (
  import.meta as unknown as {
    glob: (p: string, o: { eager: true; import: 'default' }) => Record<string, DatasetFile>
  }
).glob('../../test-fixtures/dataset/*.json', { eager: true, import: 'default' })
const files = Object.keys(modules).sort()

/** Every dataset model, normalized, deduped by id (last file wins, as the selector merges). */
function loadDataset(): AnyModel[] {
  const byId = new Map<string, AnyModel>()
  for (const f of files) {
    for (const raw of modules[f].data) {
      const m = defaultModelNormalizer(raw)
      byId.set(m.id, m)
    }
  }
  return [...byId.values()]
}

const firstId = (provider: string): string => {
  const file = files.find((f) => f.endsWith(`/${provider}.json`))!
  return modules[file].data[0].id as string
}

/** The two favourites: the first OpenRouter id and the first Groq id, by dataset order. */
const FAVORITE_IDS = [firstId('openrouter'), firstId('groq')]

/** The keywords a row passes to cmdk (see `model-item.tsx`). */
const keywordsOf = (m: AnyModel): string[] =>
  [m.name, m.provider, m.type].filter(Boolean).map((k) => String(k).trim())

/** Splits `ids` (DOM order) into runs of equal score; returns runs of two or more. */
function tieRuns(ids: string[], score: (id: string) => number): string[][] {
  const runs: string[][] = []
  let run: string[] = []
  for (const id of ids) {
    if (run.length > 0 && score(run[0]) !== score(id)) {
      if (run.length > 1) runs.push(run)
      run = []
    }
    run.push(id)
  }
  if (run.length > 1) runs.push(run)
  return runs
}

/** The first TOP_N ids, extended to the end of a tie group that straddles position TOP_N. */
function topWithTies(ids: string[], score: (id: string) => number): string[] {
  let end = Math.min(TOP_N, ids.length)
  while (end > 0 && end < ids.length && score(ids[end]) === score(ids[end - 1])) end++
  return ids.slice(0, end)
}

/** Collapses each run of ids from one tie group into a single sorted token. */
function normalizeTies(ids: string[], ties: string[][]): string[] {
  const group = new Map<string, number>()
  ties.forEach((t, i) => t.forEach((id) => group.set(id, i)))
  const out: string[] = []
  let i = 0
  while (i < ids.length) {
    const g = group.get(ids[i])
    if (g === undefined) {
      out.push(ids[i])
      i++
      continue
    }
    const run: string[] = []
    while (i < ids.length && group.get(ids[i]) === g) run.push(ids[i++])
    out.push(`tie{${[...run].sort().join('|')}}`)
  }
  return out
}

// Each test mounts the full dataset (about 2 s, more under coverage).
describe('search order (0.5.0 golden)', { timeout: 60_000 }, () => {
  const dataset = loadDataset()
  const byId = new Map(dataset.map((m) => [m.id, m]))
  const filter = createModelFilter(buildSearchIndex(dataset))
  const results: Golden = {}
  let listbox: HTMLElement
  let input: HTMLElement

  /** The score cmdk computes for a row: trimmed id, raw search, the row's keywords. */
  const scoreFor = (query: string) => (id: string) => {
    const m = byId.get(id)
    return filter(id.trim(), query, m ? keywordsOf(m) : [])
  }

  let goldenData: Golden | undefined
  let goldenPath: string

  beforeAll(async () => {
    // import.meta.url is not a file URL under jsdom; resolve from the test's own path.
    goldenPath = expect
      .getState()
      .testPath!.replace(/src\/components\/search-order\.test\.tsx$/, GOLDEN_FILE)
    localStorage.clear()
    localStorage.setItem('open-model-selector-favorites', JSON.stringify(FAVORITE_IDS))
    if (!UPDATE) {
      const fs = await loadFs()
      goldenData = JSON.parse(fs.readFileSync(goldenPath, 'utf8')) as Golden
    }
  }, 60_000)

  /**
   * Mounts a fresh selector and opens it. Every query gets its own mount: cmdk
   * stable-sorts whatever DOM order earlier searches left, so on a shared
   * mount the order inside tie groups depends on the queries run before.
   */
  async function mount() {
    cleanup()
    const user = userEvent.setup()
    render(<ModelSelector models={dataset} onChange={() => {}} />)
    await user.click(screen.getByRole('combobox'))
    listbox = await screen.findByRole('listbox')
    input = screen.getByRole('combobox', { name: 'Search models' })
    await waitFor(() =>
      expect(listbox.querySelectorAll('[role="option"]').length).toBe(dataset.length + 1),
    )
  }

  afterAll(async () => {
    cleanup()
    localStorage.clear()
    if (!UPDATE) return
    // Write only a complete run, so a filtered run cannot clobber the file.
    expect(Object.keys(results)).toEqual([...SEARCH_ORDER_QUERIES])
    const prettier = await import('prettier')
    const fs = await loadFs()
    const json = await prettier.format(JSON.stringify(results), {
      ...(await prettier.resolveConfig(goldenPath)),
      parser: 'json',
    })
    fs.writeFileSync(goldenPath, json)
  }, 60_000)

  it('loads every dataset model with unique ids and both favourites', async () => {
    await mount()
    expect(new Set(dataset.map((m) => m.id)).size).toBe(dataset.length)
    const values = [...listbox.querySelectorAll('[role="option"]')].map((o) =>
      o.getAttribute('data-value'),
    )
    expect(new Set(values).size).toBe(values.length)
    expect(FAVORITE_IDS).toEqual(['aion-labs/aion-2.0', 'allam-2-7b'])
    for (const id of FAVORITE_IDS) expect(byId.has(id)).toBe(true)
  })

  it('has 30 queries', () => {
    expect(SEARCH_ORDER_QUERIES).toHaveLength(30)
    expect(new Set(SEARCH_ORDER_QUERIES).size).toBe(30)
  })

  it('description-only queries match no id, name, provider or type, only descriptions', () => {
    for (const word of ['diarization', 'roleplaying', 'cybersecurity', 'storytelling']) {
      expect(SEARCH_ORDER_QUERIES).toContain(word)
      const score = scoreFor(word)
      // The fuzzy band (id plus name, provider and type) scores above 1; only
      // the description band scores 0.5.
      for (const m of dataset) {
        expect([0, 0.5], `${word} on ${m.id}`).toContain(score(m.id))
      }
      expect(filter(SYSTEM_DEFAULT_VALUE, word, [])).toBe(0)
      expect(dataset.some((m) => score(m.id) === 0.5)).toBe(true)
    }
  })

  /** Reads one group's option ids in DOM order. */
  const groupIds = (name: GroupName): string[] => {
    const group = visibleGroups().find((g) => g.name === name)
    if (!group) return []
    return [...group.el.querySelectorAll('[role="option"]')].map((o) =>
      o.getAttribute('data-value')!,
    )
  }

  /** The visible groups in DOM order, named by their heading (none for the system group). */
  const visibleGroups = (): { name: GroupName; el: Element }[] =>
    [...listbox.querySelectorAll('[role="group"]')]
      .filter((g) => !g.closest('[hidden]'))
      .map((g) => {
        const labelledBy = g.getAttribute('aria-labelledby')
        const heading = labelledBy ? document.getElementById(labelledBy)?.textContent : null
        const name: GroupName =
          heading === 'Favorites' ? 'favorites' : heading === 'All Models' ? 'all' : 'system'
        if (name === 'system') {
          expect(g.querySelector(`[data-value="${SYSTEM_DEFAULT_VALUE}"]`)).not.toBeNull()
        }
        return { name, el: g }
      })

  /**
   * Sets `query` in one change on a freshly opened selector, as when a user
   * types or pastes it into a new popover (see the `[known bug]` test below),
   * and reads the groups.
   */
  async function readQuery(query: string) {
    await mount()
    fireEvent.change(input, { target: { value: query } })
    return { favorites: groupIds('favorites'), all: groupIds('all'), score: scoreFor(query) }
  }

  it.each(SEARCH_ORDER_QUERIES.map((q) => [JSON.stringify(q), q]))(
    'query %s',
    async (_label, query) => {
      const { favorites, all, score } = await readQuery(query)

      // Within each group the DOM is sorted by score, highest first. A failure
      // means the score mirror above differs from what cmdk used.
      for (const ids of [favorites, all]) {
        for (let i = 1; i < ids.length; i++) {
          expect(score(ids[i]), `${ids[i - 1]} before ${ids[i]}`).toBeLessThanOrEqual(
            score(ids[i - 1]),
          )
        }
      }

      const favTop = topWithTies(favorites, score)
      const allTop = topWithTies(all, score)
      const actual: QueryRecord = {
        system: groupIds('system').includes(SYSTEM_DEFAULT_VALUE),
        favorites: favTop,
        all: allTop,
        groupOrder: visibleGroups().map((g) => g.name),
        ties: [...tieRuns(favTop, score), ...tieRuns(allTop, score)],
      }
      results[query] = actual
      if (UPDATE) return

      const expected = goldenData![query]
      expect(expected, `golden has no entry for ${JSON.stringify(query)}`).toBeDefined()
      expect(actual.system).toBe(expected.system)
      expect(actual.groupOrder).toEqual(expected.groupOrder)
      expect(normalizeTies(actual.favorites, expected.ties)).toEqual(
        normalizeTies(expected.favorites, expected.ties),
      )
      expect(normalizeTies(actual.all, expected.ties)).toEqual(
        normalizeTies(expected.all, expected.ties),
      )
      const sortRuns = (r: string[][]) => r.map((t) => [...t].sort()).sort()
      expect(sortRuns(actual.ties)).toEqual(sortRuns(expected.ties))
    },
  )

  // cmdk 1.1.1 tries to move the best-scoring group first, but it looks groups
  // up by id in `data-value`, which holds the heading text, so it never does.
  // This shows the pinned groupOrder is not vacuous: Favorites ranks lower here
  // and still comes first.
  it('keeps Favorites before All Models even when Favorites scores lower', async () => {
    // Queries where a favourite matches but scores below the best other row,
    // found by score alone, then checked in the DOM.
    const best = (ids: string[], score: (id: string) => number) => Math.max(0, ...ids.map(score))
    const others = dataset.map((m) => m.id).filter((id) => !FAVORITE_IDS.includes(id))
    const queries = SEARCH_ORDER_QUERIES.filter((q) => {
      const score = scoreFor(q)
      const fav = best(FAVORITE_IDS, score)
      return fav > 0 && fav < best(others, score)
    })
    expect(queries).toEqual(['llama', 'llama 7b'])
    for (const q of queries) {
      const { favorites, all, score } = await readQuery(q)
      expect(score(favorites[0]), q).toBeLessThan(score(all[0]))
      expect(
        visibleGroups().map((g) => g.name),
        q,
      ).toEqual(['favorites', 'all'])
    }
  })

  it('the no-match query matches no row', async () => {
    const query = '!^|'
    expect(SEARCH_ORDER_QUERIES).toContain(query)
    const score = scoreFor(query)
    for (const m of dataset) expect(score(m.id), m.id).toBe(0)
    expect(filter(SYSTEM_DEFAULT_VALUE, query, [])).toBe(0)
    await readQuery(query)
    expect(listbox.querySelectorAll('[role="option"]')).toHaveLength(0)
    expect(visibleGroups()).toEqual([])
    expect(screen.getByText('No model found.')).toBeInTheDocument()
  })

  // cmdk's fuzzy scorer matches a subsequence across the id and keywords, so
  // `zzzzqq` (z from "arize"/"12Hz", q from "qwen") matches two rows at a tiny
  // score. A replacement scorer must reproduce this.
  it('a far-fetched subsequence still matches: "zzzzqq" finds two rows', async () => {
    const { favorites, all, score } = await readQuery('zzzzqq')
    expect(favorites).toEqual([])
    expect([...all].sort()).toEqual(['Qwen/Qwen3-TTS-12Hz-1.7B', 'arize-ai/qwen-2-1.5b-instruct'])
    for (const id of all) {
      expect(score(id)).toBeGreaterThan(1)
      expect(score(id)).toBeLessThan(1.01)
    }
  })

  // cmdk sorts only the rows already in the DOM when the search changes. Rows
  // the previous query hid mount afterwards at their list position, unsorted.
  // Typing one character at a time only narrows the list, so this shows when a
  // query is replaced (paste, select-all and type) rather than extended.
  it('[known bug] replacing a query leaves rows the previous query hid unsorted', async () => {
    await mount()
    fireEvent.change(input, { target: { value: 'claude' } })
    fireEvent.change(input, { target: { value: 'gpt' } })
    const score = scoreFor('gpt')
    const all = groupIds('all')
    const i = all.findIndex((id, k) => k > 0 && score(id) > score(all[k - 1]))
    expect(i).toBeGreaterThan(0)
    // The first adjacent pair where a lower-scoring row comes first.
    expect([all[i - 1], all[i]]).toEqual([
      'babbage:ft-example-2023-07-15-02-28-51',
      'canopylabs/orpheus-v1-english',
    ])
  })
})

// The vendored scorer and `rankRows` against the same golden file, with no React.
describe('vendored ranking (0.5.0 golden)', () => {
  const dataset = loadDataset()
  const filter = createModelFilter(buildSearchIndex(dataset))
  const valueOf = (m: AnyModel) => m.id.trim()

  /** The ids the scorer is compared on: every dataset id, the two `zzzzqq` rows included. */
  const SCORER_IDS = dataset.map((m) => m.id)

  it('commandScore matches cmdk defaultFilter', () => {
    const byId = new Map(dataset.map((m) => [m.id, m]))
    for (const id of ['arize-ai/qwen-2-1.5b-instruct', 'Qwen/Qwen3-TTS-12Hz-1.7B']) {
      expect(byId.has(id), id).toBe(true)
    }
    let compared = 0
    for (const query of SEARCH_ORDER_QUERIES) {
      for (const id of [...SCORER_IDS, SYSTEM_DEFAULT_VALUE]) {
        const m = byId.get(id)
        const keywords = m ? keywordsOf(m) : []
        // Bare id, as cmdk scores a row without keywords.
        expect(commandScore(id, query), `${query} on ${id}`).toBe(defaultFilter(id, query))
        // With the row's keywords, as `model-item.tsx` passes them.
        expect(commandScore(id, query, keywords), `${query} on ${id} + keywords`).toBe(
          defaultFilter(id, query, keywords),
        )
        compared += 2
      }
    }
    expect(compared).toBe(SEARCH_ORDER_QUERIES.length * (SCORER_IDS.length + 1) * 2)
  })

  it('rankRows reproduces the golden order', async () => {
    const fs = await loadFs()
    const goldenPath = expect
      .getState()
      .testPath!.replace(/src\/components\/search-order\.test\.tsx$/, GOLDEN_FILE)
    const golden = JSON.parse(fs.readFileSync(goldenPath, 'utf8')) as Golden

    // The selector's list: sorted by name with past-deprecation models last, then
    // split into favourites and the rest.
    const byName = [...dataset].sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id))
    const past = (m: AnyModel) => !!m.deprecation && isDeprecated(m.deprecation.date, Date.now())
    const sorted = [...byName.filter((m) => !past(m)), ...byName.filter(past)]
    const isFavorite = (m: AnyModel) => FAVORITE_IDS.includes(m.id)
    const favoriteRows = sorted.filter(isFavorite)
    const otherRows = sorted.filter((m) => !isFavorite(m))
    const systemRow = [{ id: SYSTEM_DEFAULT_VALUE }]
    const rank = (rows: AnyModel[], query: string) =>
      rankRows(rows, query, filter, valueOf, keywordsOf).map(valueOf)
    const sortRuns = (r: string[][]) => r.map((t) => [...t].sort()).sort()

    expect(Object.keys(golden)).toEqual([...SEARCH_ORDER_QUERIES])
    for (const query of SEARCH_ORDER_QUERIES) {
      const expected = golden[query]
      const score = (id: string) => {
        const m = dataset.find((d) => d.id === id)
        return filter(id.trim(), query, m ? keywordsOf(m) : [])
      }
      const favorites = topWithTies(rank(favoriteRows, query), score)
      const all = topWithTies(rank(otherRows, query), score)

      const system =
        rankRows(
          systemRow,
          query,
          filter,
          (r) => r.id,
          () => [],
        ).length > 0
      expect(system, `system row for ${JSON.stringify(query)}`).toBe(expected.system)

      expect(normalizeTies(favorites, expected.ties), `favorites ${JSON.stringify(query)}`).toEqual(
        normalizeTies(expected.favorites, expected.ties),
      )
      expect(normalizeTies(all, expected.ties), `all ${JSON.stringify(query)}`).toEqual(
        normalizeTies(expected.all, expected.ties),
      )
      expect(sortRuns([...tieRuns(favorites, score), ...tieRuns(all, score)])).toEqual(
        sortRuns(expected.ties),
      )
    }
  })
})
