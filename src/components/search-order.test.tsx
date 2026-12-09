/**
 * Characterization: the order cmdk gives search results in 0.5.0, pinned in
 * `test-fixtures/search-order-0.5.0.json` so the list rework (own listbox,
 * windowing, no cmdk) can prove it ranks the same way.
 *
 * The selector is loaded with every model in `test-fixtures/dataset/*.json`,
 * opened once, and each query in `SEARCH_ORDER_QUERIES` is set with a single
 * `fireEvent.change`. Per query the golden file records:
 * - `system`: whether the system-default row matches;
 * - `favorites` / `all`: the first 20 option ids of each group in DOM order,
 *   extended to the end of a tie group that straddles position 20;
 * - `groupOrder`: the visible groups in DOM order;
 * - `ties`: runs of ids with equal `createModelFilter` scores.
 *
 * Order across tie groups is compared exactly and order within a tie group as
 * a set: cmdk stable-sorts whatever DOM order the previous query left, so its
 * tie order depends on history. Each query is set from an empty search.
 *
 * Regenerate (only after a deliberate change, and review the diff):
 *   UPDATE_GOLDEN=1 npx vitest run --project component src/components/search-order.test.tsx
 * The file is written only when every query ran, so a `-t` run cannot clobber it.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ModelSelector, SYSTEM_DEFAULT_VALUE } from './model-selector'
import { buildSearchIndex, createModelFilter } from './model-search'
import { SEARCH_ORDER_QUERIES } from './search-order.queries'
import { defaultModelNormalizer } from '../utils/normalizers'
import type { AnyModel } from '../types'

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

describe('search order (0.5.0 golden)', () => {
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
  // Queries where Favorites shows but scores lower than All Models at its best.
  const favoritesRankLower: string[] = []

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
    const user = userEvent.setup()
    render(<ModelSelector models={dataset} onChange={() => {}} />)
    await user.click(screen.getByRole('combobox'))
    listbox = await screen.findByRole('listbox')
    input = screen.getByRole('combobox', { name: 'Search models' })
    await waitFor(() =>
      expect(listbox.querySelectorAll('[role="option"]').length).toBe(dataset.length + 1),
    )
  }, 60_000)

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

  it('loads every dataset model with unique ids and both favourites', () => {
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

  it.each(SEARCH_ORDER_QUERIES.map((q) => [JSON.stringify(q), q]))(
    'query %s',
    (_label, query) => {
      // Each query starts from an empty search, as when a user types or pastes
      // it into a fresh popover (see the `[known bug]` test below for why).
      fireEvent.change(input, { target: { value: '' } })
      fireEvent.change(input, { target: { value: query } })
      const score = scoreFor(query)

      const favorites = groupIds('favorites')
      const all = groupIds('all')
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
      if (favorites.length > 0 && all.length > 0 && score(favorites[0]) < score(all[0])) {
        favoritesRankLower.push(query)
      }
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
    30_000,
  )

  // cmdk 1.1.1 tries to move the best-scoring group first, but it looks groups
  // up by id in `data-value`, which holds the heading text, so it never does.
  // This shows the pinned groupOrder is not vacuous: Favorites ranks lower here
  // and still comes first.
  it('keeps Favorites before All Models even when Favorites scores lower', () => {
    expect(favoritesRankLower.length).toBeGreaterThan(0)
    for (const q of favoritesRankLower) {
      expect(results[q].groupOrder.slice(-2), q).toEqual(['favorites', 'all'])
    }
  })

  // cmdk sorts only the rows already in the DOM when the search changes. Rows
  // the previous query hid mount afterwards at their list position, unsorted.
  // Typing one character at a time only narrows the list, so this shows when a
  // query is replaced (paste, select-all and type) rather than extended.
  it('[known bug] replacing a query leaves rows the previous query hid unsorted', () => {
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.change(input, { target: { value: 'claude' } })
    fireEvent.change(input, { target: { value: 'gpt' } })
    const score = scoreFor('gpt')
    const all = groupIds('all')
    const outOfOrder = all.some((id, i) => i > 0 && score(id) > score(all[i - 1]))
    expect(outOfOrder).toBe(true)
  })
})
