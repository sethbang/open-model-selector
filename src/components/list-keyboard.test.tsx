/**
 * Characterization: keyboard, pointer and ARIA behaviour of the 0.5.0 list
 * (cmdk), pinned before the list rework so the new listbox can prove parity.
 * Tests tagged `[known bug]` assert the current (buggy) behaviour; a fix flips
 * the assertion so the change is visible in review.
 *
 * Assertions go through roles, names, `aria-*` and `data-oms-value` only, never
 * through styling-hook attributes other than that one.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, act, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { ModelSelector, SYSTEM_DEFAULT_VALUE } from './model-selector'
import type { AnyModel, TextModel } from '../types'

// --- Fixture: 12 models, two favourites, two image models (so the type filter shows) ---

const NAMES = [
  'Alpha',
  'Bravo',
  'Charlie',
  'Delta',
  'Echo',
  'Foxtrot',
  'Golf',
  'Hotel',
  'India',
  'Juliet',
  'Kilo',
  'Lima',
]
const IMAGE_IDS = new Set(['m2', 'm9'])
const FAVORITE_IDS = ['m3', 'm10']

function makeModel(i: number): AnyModel {
  const id = `m${i + 1}`
  const base = {
    id,
    name: NAMES[i],
    provider: 'acme',
    // Older first, so "newest first" reverses the name order.
    created: 1700000000 + i * 10,
    is_favorite: false,
    pricing: {},
  }
  return IMAGE_IDS.has(id)
    ? ({ ...base, type: 'image' } as unknown as AnyModel)
    : ({ ...base, type: 'text' } as TextModel)
}

const MODELS: AnyModel[] = NAMES.map((_, i) => makeModel(i))

// Rows with an empty search, in DOM order.
const ROWS_EMPTY = [
  SYSTEM_DEFAULT_VALUE,
  // Favorites
  'm3',
  'm10',
  // All Models
  'm1',
  'm2',
  'm4',
  'm5',
  'm6',
  'm7',
  'm8',
  'm9',
  'm11',
  'm12',
]
// Rows for the search `m1`: the system row and most models drop out.
const ROWS_M1 = ['m10', 'm1', 'm11', 'm12']

// --- Helpers ---

const getInput = () => screen.getByRole('combobox', { name: 'Search models' })

/** A row's star, by its label (it names the model). */
const ADD_STAR = /^Add .+ to favorites$/
const REMOVE_STAR = /^Remove .+ from favorites$/
const getListbox = () => screen.getByRole('listbox')
const options = () => [...getListbox().querySelectorAll<HTMLElement>('[role="option"]')]
const rowValues = () => options().map((o) => o.getAttribute('data-oms-value')!)
const row = (value: string) => options().find((o) => o.getAttribute('data-oms-value') === value)!

/** The rows grouped as the DOM groups them, in order. */
const groupsOfRows = (): string[][] =>
  [...getListbox().querySelectorAll('[role="group"]')]
    .filter((g) => !g.closest('[hidden]'))
    .map((g) =>
      [...g.querySelectorAll('[role="option"]')].map((o) => o.getAttribute('data-oms-value')!),
    )
    .filter((g) => g.length > 0)

/** Every option marked `aria-selected=true`, by value. */
const selectedValues = () =>
  options()
    .filter((o) => o.getAttribute('aria-selected') === 'true')
    .map((o) => o.getAttribute('data-oms-value'))

/** The option `aria-activedescendant` names, or null if it names nothing. */
const activeDescendant = () => {
  const id = getInput().getAttribute('aria-activedescendant')
  return id ? document.getElementById(id) : null
}

/**
 * What the input's `aria-activedescendant` names: the option's value, `null`
 * when the attribute is unset, or `'<missing>'` when it names no element.
 */
const describedValue = (): string | null => {
  const id = getInput().getAttribute('aria-activedescendant')
  if (!id) return null
  return document.getElementById(id)?.getAttribute('data-oms-value') ?? '<missing>'
}

/** One row marked `aria-selected=true`, every other row `false`. */
function expectSelected(value: string) {
  expect(selectedValues()).toEqual([value])
  for (const o of options()) {
    expect(o).toHaveAttribute(
      'aria-selected',
      o.getAttribute('data-oms-value') === value ? 'true' : 'false',
    )
  }
}

/** One active row: marked selected, the others not, and named by the input. */
function expectActive(value: string) {
  expectSelected(value)
  const active = row(value)
  expect(active.id).not.toBe('')
  expect(getInput()).toHaveAttribute('aria-activedescendant', active.id)
  expect(activeDescendant()).toBe(active)
}

const activeValue = () => {
  const s = selectedValues()
  expect(s).toHaveLength(1)
  return s[0]!
}

async function openSelector(props: Partial<React.ComponentProps<typeof ModelSelector>> = {}) {
  const onChange = vi.fn()
  const user = userEvent.setup()
  const utils = render(<ModelSelector models={MODELS} onChange={onChange} {...props} />)
  await user.click(screen.getByRole('combobox'))
  await screen.findByRole('listbox')
  return { user, onChange, ...utils }
}

const setSearch = (value: string) => fireEvent.change(getInput(), { target: { value } })

/**
 * Moves the active row to `index` with End, Home, then ArrowDown. End first,
 * because only a change of active row sets `aria-activedescendant` (see the
 * `[known bug]` tests).
 */
function activateIndex(index: number) {
  fireEvent.keyDown(getInput(), { key: 'End' })
  fireEvent.keyDown(getInput(), { key: 'Home' })
  for (let i = 0; i < index; i++) fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
  expect(activeValue()).toBe(rowValues()[index])
}

type Mods = { ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean }

interface KeyCase {
  label: string
  key: string
  mods?: Mods
  /** Expected index from `i` given the rows and their groups. */
  target: (i: number, rows: string[], groups: string[][]) => number
}

const down = (i: number, rows: string[]) => Math.min(i + 1, rows.length - 1)
const up = (i: number) => Math.max(i - 1, 0)
const groupIndexOf = (value: string, groups: string[][]) =>
  groups.findIndex((g) => g.includes(value))

const KEY_CASES: KeyCase[] = [
  { label: 'ArrowDown', key: 'ArrowDown', target: down },
  { label: 'ArrowUp', key: 'ArrowUp', target: up },
  { label: 'Home', key: 'Home', target: () => 0 },
  { label: 'End', key: 'End', target: (_i, rows) => rows.length - 1 },
  { label: 'Ctrl+N', key: 'n', mods: { ctrlKey: true }, target: down },
  { label: 'Ctrl+J', key: 'j', mods: { ctrlKey: true }, target: down },
  { label: 'Ctrl+P', key: 'p', mods: { ctrlKey: true }, target: up },
  { label: 'Ctrl+K', key: 'k', mods: { ctrlKey: true }, target: up },
  {
    // First row of the next group; from the last group, one row down.
    label: 'Alt+ArrowDown',
    key: 'ArrowDown',
    mods: { altKey: true },
    target: (i, rows, groups) => {
      const next = groups[groupIndexOf(rows[i], groups) + 1]
      return next ? rows.indexOf(next[0]) : down(i, rows)
    },
  },
  {
    // First row of the PREVIOUS group (not the start of the current one);
    // from the first group, one row up.
    label: 'Alt+ArrowUp',
    key: 'ArrowUp',
    mods: { altKey: true },
    target: (i, rows, groups) => {
      const prev = groups[groupIndexOf(rows[i], groups) - 1]
      return prev ? rows.indexOf(prev[0]) : up(i)
    },
  },
  {
    label: 'Meta+ArrowDown',
    key: 'ArrowDown',
    mods: { metaKey: true },
    target: (_i, r) => r.length - 1,
  },
  { label: 'Meta+ArrowUp', key: 'ArrowUp', mods: { metaKey: true }, target: () => 0 },
]

/** Top, middle and bottom row of every group, as indices into `rows`. */
function startPositions(rows: string[], groups: string[][]): number[] {
  const set = new Set<number>()
  for (const g of groups) {
    set.add(rows.indexOf(g[0]))
    set.add(rows.indexOf(g[Math.floor((g.length - 1) / 2)]))
    set.add(rows.indexOf(g[g.length - 1]))
  }
  return [...set].sort((a, b) => a - b)
}

describe('list keyboard, pointer and ARIA (0.5.0)', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('open-model-selector-favorites', JSON.stringify(FAVORITE_IDS))
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  describe.each([
    ['empty search', '', ROWS_EMPTY],
    ['search "m1"', 'm1', ROWS_M1],
  ])('%s', (_label, search, expectedRows) => {
    it('activates the first row and aria-activedescendant names it', async () => {
      await openSelector()
      if (search) setSearch(search)
      expect(rowValues()).toEqual(expectedRows)
      // With no search the first row is the system-default row.
      expectSelected(expectedRows[0])
      // Opening (and a search that re-activates the first row) names it.
      expect(describedValue()).toBe(expectedRows[0])
      fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
      fireEvent.keyDown(getInput(), { key: 'ArrowUp' })
      expectActive(expectedRows[0])
    })

    it.each(KEY_CASES.map((c) => [c.label, c] as const))(
      '%s from the top, middle and bottom of every group (no wrap)',
      async (_name, keyCase) => {
        await openSelector()
        if (search) setSearch(search)
        const rows = rowValues()
        const groups = groupsOfRows()
        expect(groups.flat()).toEqual(rows)
        for (const start of startPositions(rows, groups)) {
          activateIndex(start)
          fireEvent.keyDown(getInput(), { key: keyCase.key, ...keyCase.mods })
          const expected = rows[keyCase.target(start, rows, groups)]
          expect(activeValue(), `${keyCase.label} from ${rows[start]}`).toBe(expected)
          expectActive(expected)
        }
      },
    )

    it('Enter selects the active row and closes', async () => {
      const { onChange } = await openSelector()
      if (search) setSearch(search)
      activateIndex(2)
      const value = rowValues()[2]
      fireEvent.keyDown(getInput(), { key: 'Enter' })
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange.mock.calls[0][0]).toBe(value)
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })

    it('does nothing for Enter or arrows while composing (isComposing or keyCode 229)', async () => {
      const { onChange } = await openSelector()
      if (search) setSearch(search)
      activateIndex(1)
      const before = activeValue()

      // The synthetic events really carry the IME markers.
      const seen: { isComposing: boolean; keyCode: number }[] = []
      getInput().addEventListener('keydown', (e) =>
        seen.push({ isComposing: e.isComposing, keyCode: e.keyCode }),
      )

      for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter']) {
        fireEvent.keyDown(getInput(), { key, isComposing: true })
        fireEvent.keyDown(getInput(), { key, keyCode: 229 })
      }
      expect(seen.filter((s) => s.isComposing)).toHaveLength(5)
      expect(seen.filter((s) => s.keyCode === 229)).toHaveLength(5)
      expect(activeValue()).toBe(before)
      expect(onChange).not.toHaveBeenCalled()
      expect(getListbox()).toBeInTheDocument()
    })

    it('keys on the sort button and the filter chip do not move or select a row', async () => {
      const { user, onChange } = await openSelector()
      if (search) setSearch(search)
      activateIndex(1)
      const before = activeValue()

      for (const [name, last] of [
        [/^Sort:/, '{Enter}'],
        [/^Filter:/, '{Escape}'],
      ] as const) {
        const button = screen.getByRole('button', { name })
        button.focus()
        // Home and End on the closed chip, then the keys that open and move the menu.
        await user.keyboard('{Home}{End}{ArrowDown}{ArrowUp}{Home}{End}')
        expect(activeValue()).toBe(before)
        // Enter clicks the sort button (the sort toggles). On the filter chip the
        // keys open and move through the type menu, and Escape closes only the
        // menu (MIGRATION.md#filter-menu). Neither selects or moves the row.
        await user.keyboard(last)
        expect(activeValue()).toBe(before)
        expect(onChange).not.toHaveBeenCalled()
        expect(getListbox()).toBeInTheDocument()
      }
      expectActive(before)
    })

    it('pointer: moving over a row activates it, a click selects it', async () => {
      const { user, onChange } = await openSelector()
      if (search) setSearch(search)
      const target = rowValues()[rowValues().length - 1]
      fireEvent.pointerMove(row(target))
      expectActive(target)
      await user.click(row(target))
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange.mock.calls[0][0]).toBe(target)
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })

    it('pointer: a click on the star toggles the favourite without onChange', async () => {
      const { user, onChange } = await openSelector()
      if (search) setSearch(search)
      const target = rowValues()[rowValues().length - 1]
      await user.click(within(row(target)).getByRole('button', { name: ADD_STAR }))
      expect(onChange).not.toHaveBeenCalled()
      expect(getListbox()).toBeInTheDocument()
      expect(JSON.parse(localStorage.getItem('open-model-selector-favorites')!)).toContain(target)
      expect(within(row(target)).getByRole('button', { name: REMOVE_STAR })).toBeTruthy()
    })
  })

  describe('active row after a list change (no search)', () => {
    // The 4th model row (after the system row) is m2 (Bravo, an image model).
    const ACTIVE = 'm2'

    async function openWithFourthActive(
      props: Partial<React.ComponentProps<typeof ModelSelector>> = {},
    ) {
      const utils = await openSelector(props)
      activateIndex(4)
      expect(activeValue()).toBe(ACTIVE)
      return utils
    }

    it('(a) a sort toggle keeps the same row active', async () => {
      const { user } = await openWithFourthActive()
      await user.click(screen.getByRole('button', { name: 'Sort: name (A–Z)' }))
      expect(groupsOfRows()).toEqual([
        [SYSTEM_DEFAULT_VALUE],
        ['m10', 'm3'],
        ['m12', 'm11', 'm9', 'm8', 'm7', 'm6', 'm5', 'm4', 'm2', 'm1'],
      ])
      expectActive(ACTIVE)
    })

    it('(b) a star toggle on the active row keeps it active; focus moves to its star in Favorites', async () => {
      const { user } = await openWithFourthActive()
      await user.click(within(row(ACTIVE)).getByRole('button', { name: ADD_STAR }))
      // The row moved to Favorites, so it remounted under a new element.
      expect(groupsOfRows()[1]).toEqual([ACTIVE, 'm3', 'm10'])
      // The model still exists, so it stays active and aria-activedescendant names it.
      expectActive(ACTIVE)
      expect(document.activeElement).toBe(
        within(row(ACTIVE)).getByRole('button', { name: REMOVE_STAR }),
      )
    })

    it('(c) a type filter that removes the active row activates the first row', async () => {
      const { user, onChange } = await openWithFourthActive()
      await user.click(screen.getByRole('button', { name: 'Filter: All types' }))
      await user.click(screen.getByRole('menuitemradio', { name: 'Text' }))
      // The filter removes both image models, m2 (active) and m9.
      expect(rowValues()).not.toContain(ACTIVE)
      expect(rowValues()).not.toContain('m9')
      // The first row becomes active and aria-activedescendant names it.
      expectActive(SYSTEM_DEFAULT_VALUE)
      expect(screen.getByRole('button', { name: 'Filter: Text' })).toHaveFocus()
      // Enter where focus is (the filter chip) selects no row.
      fireEvent.keyDown(document.activeElement!, { key: 'Enter' })
      expect(onChange).not.toHaveBeenCalled()
      // Keys move on from there.
      fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
      expectActive('m3')
    })

    it('(d) new models without the active row activate the first row; aria-activedescendant names it', async () => {
      const { rerender, onChange } = await openWithFourthActive()
      rerender(<ModelSelector models={MODELS.filter((m) => m.id !== ACTIVE)} onChange={onChange} />)
      expect(rowValues()).not.toContain(ACTIVE)
      expectSelected(SYSTEM_DEFAULT_VALUE)
      expect(describedValue()).toBe(SYSTEM_DEFAULT_VALUE)
    })

    it('(e) new models that keep the active row keep it active', async () => {
      const { rerender, onChange } = await openWithFourthActive()
      // New objects for every model plus one more that sorts first.
      const next = [
        ...MODELS.map((m) => ({ ...m })),
        { ...makeModel(0), id: 'm0', name: 'Aardvark' } as AnyModel,
      ]
      rerender(<ModelSelector models={next} onChange={onChange} />)
      expect(groupsOfRows()[2]).toEqual([
        'm0',
        'm1',
        'm2',
        'm4',
        'm5',
        'm6',
        'm7',
        'm8',
        'm9',
        'm11',
        'm12',
      ])
      expectActive(ACTIVE)
    })
  })

  describe('keys while focus is on a row star button', () => {
    // Alpha (m1) is the 3rd row (index 3); its star gets focus while it is active.
    async function focusStar() {
      const utils = await openSelector()
      activateIndex(3)
      const star = within(row('m1')).getByRole('button', { name: ADD_STAR })
      star.focus()
      expect(star).toHaveFocus()
      return { ...utils, star }
    }
    /** The star of `value`'s row, after hovering the row (which makes it active). */
    async function focusStarOf(value: string) {
      fireEvent.pointerMove(row(value))
      return within(row(value)).getByRole('button', { name: /favorites$/ })
    }

    // 0.7.0 (MIGRATION.md#tab-stop): a navigation key on a star returns focus
    // to the search input, so aria-activedescendant is live on a focused element.
    it('ArrowDown on a focused star returns focus to the input and moves the active row', async () => {
      const { user } = await focusStar()
      await user.keyboard('{ArrowDown}')
      expectActive('m2')
      expect(getInput()).toHaveFocus()
    })

    it('Home, End and Ctrl+N on a focused star return focus to the input and move the active row', async () => {
      const { user } = await focusStar()
      await user.keyboard('{End}')
      expectActive('m12')
      expect(getInput()).toHaveFocus()
      within(row('m12')).getByRole('button', { name: ADD_STAR }).focus()
      await user.keyboard('{Home}')
      expectActive(SYSTEM_DEFAULT_VALUE)
      expect(getInput()).toHaveFocus()
      ;(await focusStarOf('m3')).focus()
      await user.keyboard('{Control>}n{/Control}')
      expectActive('m10')
      expect(getInput()).toHaveFocus()
    })

    it('Escape on a focused star closes the popover and focus ends on the trigger', async () => {
      const { user } = await focusStar()
      const focusSpy = vi.spyOn(getInput(), 'focus')
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('listbox')).toBeNull()
      expect(screen.getByRole('combobox')).toHaveFocus()
      // Escape is not a list key: it never sends focus to the search input first.
      expect(focusSpy).not.toHaveBeenCalled()
    })

    it('other keys on a focused star leave focus on it', async () => {
      const { user, star } = await focusStar()
      await user.keyboard('{Shift}x')
      expectActive('m1')
      expect(star).toHaveFocus()
    })

    it('Enter toggles the star only; the row stays active and focus moves to its star in Favorites', async () => {
      const { user, onChange } = await focusStar()
      await user.keyboard('{Enter}')
      expect(onChange).not.toHaveBeenCalled()
      expect(getListbox()).toBeInTheDocument()
      // m1 moved to Favorites: its row remounted, and focus follows to its new star.
      expect(groupsOfRows()[1]).toEqual(['m1', 'm3', 'm10'])
      expect(document.activeElement).toBe(
        within(row('m1')).getByRole('button', { name: REMOVE_STAR }),
      )
      // As in case (b): the row stays active and is named.
      expectActive('m1')
    })
  })

  describe('one Tab stop in the list (0.7.0)', () => {
    const stars = () => [...getListbox().querySelectorAll<HTMLElement>('.oms-star-btn')]
    const tabbableStars = () => stars().filter((s) => s.tabIndex === 0)
    const starOf = (value: string) => within(row(value)).getByRole('button', { name: /favorites$/ })

    it("only the active row's star is tabbable", async () => {
      await openSelector()
      fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
      fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
      expectActive('m10')
      expect(stars().length).toBeGreaterThan(1)
      expect(tabbableStars()).toEqual([starOf('m10')])
      for (const s of stars()) if (s !== starOf('m10')) expect(s).toHaveAttribute('tabindex', '-1')
      // Hovering another row moves the stop with the active row.
      fireEvent.pointerMove(row('m5'))
      expect(tabbableStars()).toEqual([starOf('m5')])
    })

    it("Tab from the search input focuses the active row's star", async () => {
      const { user } = await openSelector()
      activateIndex(6)
      expect(activeValue()).toBe('m5')
      expect(getInput()).toHaveFocus()
      await user.tab()
      expect(screen.getByRole('button', { name: /^Sort:/ })).toHaveFocus()
      await user.tab()
      expect(screen.getByRole('button', { name: 'Filter: All types' })).toHaveFocus()
      await user.tab()
      expect(starOf('m5')).toHaveFocus()
      // One stop: the next Tab leaves the list.
      await user.tab()
      expect(getListbox()).not.toContainElement(document.activeElement as HTMLElement)
      // Shift+Tab comes back to the same star.
      await user.tab({ shift: true })
      expect(starOf('m5')).toHaveFocus()
      expectActive('m5')
    })

    it('with the system row active, Tab skips the list', async () => {
      const { user } = await openSelector()
      expectActive(SYSTEM_DEFAULT_VALUE)
      expect(tabbableStars()).toEqual([])
      await user.tab()
      await user.tab()
      expect(screen.getByRole('button', { name: 'Filter: All types' })).toHaveFocus()
      await user.tab()
      expect(getListbox()).not.toContainElement(document.activeElement as HTMLElement)
    })

    it('favouriting from the focused star keeps the single tab stop on that star', async () => {
      const { user, onChange } = await openSelector()
      activateIndex(3)
      expect(activeValue()).toBe('m1')
      await user.tab()
      await user.tab()
      await user.tab()
      expect(starOf('m1')).toHaveFocus()
      await user.keyboard('{Enter}')
      expect(onChange).not.toHaveBeenCalled()
      // m1 moved to Favorites and remounted; focus followed to its new star.
      expect(groupsOfRows()[1]).toEqual(['m1', 'm3', 'm10'])
      expectActive('m1')
      expect(document.activeElement).toBe(
        within(row('m1')).getByRole('button', { name: REMOVE_STAR }),
      )
      expect(tabbableStars()).toEqual([document.activeElement])
      // Out and back in lands on the same star.
      await user.tab({ shift: true })
      expect(screen.getByRole('button', { name: 'Filter: All types' })).toHaveFocus()
      await user.tab()
      expect(starOf('m1')).toHaveFocus()
    })
  })

  describe('opening with a value (0.6.0)', () => {
    it('opens on the value row; ArrowDown moves on from it', async () => {
      await openSelector({ value: 'm5' })
      expectActive('m5')
      fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
      expectActive('m6')
    })

    it('opens on a favourite value in Favorites, and on the system row for the system value', async () => {
      localStorage.setItem('open-model-selector-favorites', JSON.stringify(FAVORITE_IDS))
      await openSelector({ value: 'm10' })
      expectActive('m10')
      expect(screen.getByRole('group', { name: 'Favorites' })).toContainElement(row('m10'))
      cleanup()
      await openSelector({ value: SYSTEM_DEFAULT_VALUE })
      expectActive(SYSTEM_DEFAULT_VALUE)
    })

    it('opens on the first row with no value, or a value not in the list', async () => {
      await openSelector()
      expectActive(SYSTEM_DEFAULT_VALUE)
      cleanup()
      await openSelector({ value: 'not-a-model' })
      expectActive(SYSTEM_DEFAULT_VALUE)
      cleanup()
      // Typing still activates the top result, and clearing the first row.
      await openSelector({ value: 'm5', showSystemDefault: false })
      expectActive('m5')
      setSearch('Golf')
      expectActive('m7')
      setSearch('')
      expect(rowValues()[0]).toBe('m3')
      expectActive('m3')
    })

    it('opening with a value works without Element.scrollIntoView (plain jsdom)', async () => {
      const saved = Element.prototype.scrollIntoView
      // @ts-expect-error -- removed: jsdom has none, the component setup polyfills it
      delete Element.prototype.scrollIntoView
      try {
        await openSelector({ value: 'm5' })
        expectActive('m5')
        fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
        expectActive('m6')
      } finally {
        Element.prototype.scrollIntoView = saved
      }
    })

    it('Enter right after opening selects the value again', async () => {
      const { onChange } = await openSelector({ value: 'm5' })
      fireEvent.keyDown(getInput(), { key: 'Enter' })
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange.mock.calls[0][0]).toBe('m5')
    })
  })

  describe('rows are tracked by row key (0.6.1)', () => {
    const CLASH = { ...makeModel(0), id: SYSTEM_DEFAULT_VALUE, name: 'Aardvark' } as AnyModel
    const clashModels = [MODELS[1], CLASH, MODELS[2]]

    it('a model whose id is system_default does not trap ArrowDown', async () => {
      const { onChange } = await openSelector({ models: clashModels })
      const ids = options().map((o) => o.id)
      expect(ids).toHaveLength(4)
      expect(ids[0]).toMatch(/-o0$/)
      expect(getInput()).toHaveAttribute('aria-activedescendant', ids[0])
      const visited = [ids[0]]
      for (let i = 1; i < 4; i++) {
        fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
        visited.push(getInput().getAttribute('aria-activedescendant')!)
      }
      expect(visited).toEqual(ids)
      expect(new Set(visited).size).toBe(4)
      // Enter on the clash row still reports the model.
      const clashIndex = options().findIndex((o) => o.textContent?.includes('Aardvark'))
      fireEvent.keyDown(getInput(), { key: 'Home' })
      for (let i = 0; i < clashIndex; i++) fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
      fireEvent.keyDown(getInput(), { key: 'Enter' })
      expect(onChange).toHaveBeenCalledWith(SYSTEM_DEFAULT_VALUE, CLASH)
    })

    it('with showSystemDefault false, a system_default model is an ordinary row and opens active', async () => {
      await openSelector({
        models: clashModels,
        value: SYSTEM_DEFAULT_VALUE,
        showSystemDefault: false,
      })
      const aardvark = options().find((o) => o.textContent?.includes('Aardvark'))!
      expect(getInput()).toHaveAttribute('aria-activedescendant', aardvark.id)
      expect(aardvark).toHaveAttribute('aria-selected', 'true')
      fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
      const next = options()[options().indexOf(aardvark) + 1]
      expect(getInput()).toHaveAttribute('aria-activedescendant', next.id)
    })

    it('pointer move over the clash model row activates that model, not the system row', async () => {
      await openSelector({ models: clashModels })
      const clash = options().find((o) => o.textContent?.includes('Aardvark'))!
      fireEvent.pointerMove(clash)
      expect(getInput()).toHaveAttribute('aria-activedescendant', clash.id)
      expect(options()[0]).toHaveAttribute('aria-selected', 'false')
    })

    it('pointer move over the system row activates -o0', async () => {
      await openSelector({ models: clashModels })
      fireEvent.pointerMove(options()[2])
      fireEvent.pointerMove(options()[0])
      expect(getInput().getAttribute('aria-activedescendant')).toMatch(/-o0$/)
      expect(options()[0]).toHaveAttribute('aria-selected', 'true')
    })

    it('a refetch that reorders the models keeps the same model active', async () => {
      const { rerender, onChange } = await openSelector()
      activateIndex(4)
      const before = activeValue()
      rerender(<ModelSelector models={[...MODELS].reverse()} onChange={onChange} />)
      expectActive(before)
    })
  })

  describe('the current value in the list (0.6.0)', () => {
    it('the value row says ", current" in its name; aria-selected stays on the active row', async () => {
      await openSelector({ value: 'm5' })
      expect(row('m5')).toHaveAccessibleName(expect.stringMatching(/^Echo, current\b/))
      // Only that row: the others keep their plain names.
      expect(options().filter((o) => o.textContent!.includes(', current'))).toEqual([row('m5')])
      expect(row('m5')).toHaveAccessibleName(expect.stringMatching(/^Echo, current, acme$/))
      expect(row('m4')).toHaveAccessibleName(expect.not.stringContaining('current'))
      // The marker is visually hidden.
      expect(within(row('m5')).getByText('current')).toHaveClass('oms-sr-only')
      // Moving away: the value row is no longer active but still current.
      fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
      expect(row('m5')).toHaveAttribute('aria-selected', 'false')
      expect(row('m5')).toHaveAccessibleName(expect.stringMatching(/^Echo, current\b/))
    })

    it('a model option is named by its left part, never by its star', async () => {
      await openSelector({ value: 'm5' })
      for (const o of options()) {
        if (o.getAttribute('data-oms-value') === SYSTEM_DEFAULT_VALUE) {
          expect(o).not.toHaveAttribute('aria-labelledby')
          continue
        }
        const label = document.getElementById(o.getAttribute('aria-labelledby')!)!
        expect(o).toContainElement(label)
        expect(label).toHaveClass('oms-item-left')
        expect(label.querySelector('.oms-star-btn')).toBeNull()
        expect(o).toHaveAccessibleName(expect.not.stringContaining('favorites'))
      }
      const ids = options().map((o) => o.getAttribute('aria-labelledby'))
      expect(new Set(ids).size).toBe(ids.length)
    })

    it('the system row says ", current" when the value is the system default', async () => {
      await openSelector({ value: SYSTEM_DEFAULT_VALUE })
      // jsdom's name; browsers insert a space before the comma (the sr-only span
      // is absolutely positioned, so it counts as a block): "Use System Default , current".
      expect(row(SYSTEM_DEFAULT_VALUE)).toHaveAccessibleName('Use System Default, current')
      cleanup()
      await openSelector({ value: 'm5' })
      expect(row(SYSTEM_DEFAULT_VALUE)).toHaveAccessibleName('Use System Default')
    })
  })

  describe('ARIA', () => {
    it('clearing a search activates the first row; aria-activedescendant names it', async () => {
      await openSelector()
      setSearch('m1')
      fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
      expectActive('m1')
      setSearch('')
      expect(rowValues()).toEqual(ROWS_EMPTY)
      expectSelected(SYSTEM_DEFAULT_VALUE)
      expect(describedValue()).toBe(SYSTEM_DEFAULT_VALUE)
    })

    it('the search input is a focused, expanded combobox that names the active option on open and as it moves', async () => {
      await openSelector()
      const input = getInput()
      expect(input).toHaveAttribute('aria-expanded', 'true')
      expect(input).toHaveAttribute('placeholder', 'Search models...')
      expect(input).toHaveFocus()
      expect(input.getAttribute('aria-controls')).toBe(getListbox().id)
      expectSelected(SYSTEM_DEFAULT_VALUE)
      // Named on open: see the first-row test above.
      expect(describedValue()).toBe(SYSTEM_DEFAULT_VALUE)
      fireEvent.keyDown(input, { key: 'ArrowDown' })
      expectActive('m3')
    })

    it('option ids are unique and valid for hostile model ids', async () => {
      const hostile = ['a b', 'a"b', '#x', '模型', 'Abc', 'abc'].map(
        (id, i) => ({ ...makeModel(i), id, name: `Hostile ${i}` }) as AnyModel,
      )
      await openSelector({ models: hostile })
      const rows = options().filter(
        (o) => o.getAttribute('data-oms-value') !== SYSTEM_DEFAULT_VALUE,
      )
      expect(rows.map((o) => o.getAttribute('data-oms-value')).sort()).toEqual(
        hostile.map((m) => m.id).sort(),
      )
      const ids = options().map((o) => o.id)
      expect(new Set(ids).size).toBe(ids.length)
      for (const o of options()) {
        expect(o.id).toMatch(/^[A-Za-z0-9_:-]+$/)
        expect(document.getElementById(o.id)).toBe(o)
      }
    })

    it('names the groups Favorites and All Models and the system row Use System Default', async () => {
      await openSelector()
      expect(screen.getByRole('group', { name: 'Favorites' })).toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'All Models' })).toBeInTheDocument()
      expect(screen.getByRole('option', { name: /Use System Default/ })).toBe(
        row(SYSTEM_DEFAULT_VALUE),
      )
    })

    it.each([
      ['zzzz', /^No models found$/, 0],
      ['lima', /^1 model found$/, 1],
      // `m` also matches the system-default row's value.
      ['m', /^13 models found$/, 13],
    ])('announces %j as %s after 300 ms', async (query, text, count) => {
      await openSelector()
      vi.useFakeTimers()
      const status = screen
        .getAllByRole('status')
        .find((el) => el.getAttribute('aria-atomic') === 'true')!
      setSearch(query)
      expect(options()).toHaveLength(count)
      act(() => vi.advanceTimersByTime(299))
      expect(status.textContent).toBe('')
      act(() => vi.advanceTimersByTime(1))
      expect(status).toHaveTextContent(text)
      if (count === 0) expect(screen.getByText('No model found.')).toBeInTheDocument()
    })

    it('announces a whitespace-only search, and nothing once the search is empty', async () => {
      await openSelector()
      vi.useFakeTimers()
      setSearch('   ')
      act(() => vi.advanceTimersByTime(300))
      // A whitespace-only search is not blank to cmdk, so it announces.
      const status = screen
        .getAllByRole('status')
        .find((el) => el.getAttribute('aria-atomic') === 'true')!
      expect(status).toHaveTextContent(/^13 models found$/)
      setSearch('')
      act(() => vi.advanceTimersByTime(300))
      expect(status.textContent).toBe('')
    })
  })
})

// --- Windowing (0.6.0): above 100 matching rows only the rows near view render ---

const pad4 = (n: number) => String(n).padStart(4, '0')

/** `count` text models, `w0001`..., named so name order is id order. */
const manyModels = (count: number): AnyModel[] =>
  Array.from(
    { length: count },
    (_, i) =>
      ({
        id: `w${pad4(i + 1)}`,
        name: `Window Model ${pad4(i + 1)}`,
        provider: 'acme',
        created: 1700000000 - i,
        type: 'text',
        is_favorite: false,
        pricing: {},
      }) as TextModel,
  )

/** jsdom has no layout: give the list a 320px viewport and every row 31px. */
function mockLayout(rowHeight: (el: HTMLElement) => number = () => 31) {
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(320)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return rowHeight(this)
  })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return { height: rowHeight(this as HTMLElement) } as DOMRect
  })
}

describe('windowed list (0.6.0)', () => {
  beforeEach(() => {
    localStorage.clear()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('renders every row at or below 100 matches', async () => {
    await openSelector({ models: manyModels(100), showSystemDefault: false })
    expect(options()).toHaveLength(100)
    cleanup()
    // 101 rows, but the list measures 0 high in jsdom: every row still renders.
    await openSelector({ models: manyModels(101), showSystemDefault: false })
    expect(options()).toHaveLength(101)
    cleanup()
    // With a real viewport, 101 rows are windowed.
    mockLayout()
    await openSelector({ models: manyModels(101), showSystemDefault: false })
    expect(options().length).toBeLessThan(101)
    expect(options().length).toBeGreaterThan(0)
  })

  it('keeps aria-activedescendant valid when the active row is removed', async () => {
    mockLayout()
    const models = manyModels(3000)
    const { rerender, onChange } = await openSelector({ models })
    for (let i = 0; i < 500; i++) fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    // Row 500 (the system row is row 0) is active, mounted and named.
    const removed = activeValue()
    expect(removed).toBe('w0500')
    expectActive(removed)
    // The window followed the keys: the top rows are no longer mounted.
    expect(rowValues()).not.toContain('w0001')
    rerender(<ModelSelector models={models.filter((m) => m.id !== removed)} onChange={onChange} />)
    expect(rowValues()).not.toContain(removed)
    // As in L1 case (d): the first row becomes active, and it is mounted and named.
    expectSelected(SYSTEM_DEFAULT_VALUE)
    expect(describedValue()).toBe(SYSTEM_DEFAULT_VALUE)
  }, 30_000)

  it('clearing a search re-activates the first row and scrolls to top', async () => {
    mockLayout()
    await openSelector({ models: manyModels(3000) })
    for (let i = 0; i < 200; i++) fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    expect(activeValue()).toBe('w0200')
    const listbox = getListbox()
    expect(listbox.scrollTop).toBeGreaterThan(0)
    // The search shrinks the list below the active index.
    setSearch('Window Model 000')
    expect(options().length).toBeLessThan(200)
    fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    listbox.scrollTop = 1234
    fireEvent.scroll(listbox)
    setSearch('')
    expectSelected(SYSTEM_DEFAULT_VALUE)
    expect(describedValue()).toBe(SYSTEM_DEFAULT_VALUE)
    expect(listbox.scrollTop).toBe(0)
  }, 30_000)

  it('sets aria-setsize and aria-posinset per group', async () => {
    localStorage.setItem('open-model-selector-favorites', JSON.stringify(FAVORITE_IDS))
    await openSelector()
    const sizes = () =>
      options().map((o) => [
        o.getAttribute('data-oms-value'),
        o.getAttribute('aria-posinset'),
        o.getAttribute('aria-setsize'),
      ])
    const expected = (values: string[], groups: number[]) => {
      const out: (string | null)[][] = []
      let k = 0
      for (const size of groups) {
        for (let p = 1; p <= size; p++) out.push([values[k++], String(p), String(size)])
      }
      return out
    }
    expect(sizes()).toEqual(expected(ROWS_EMPTY, [1, 2, 10]))
    setSearch('m1')
    expect(sizes()).toEqual(expected(ROWS_M1, [1, 3]))
    cleanup()
    // Windowed: counted over the group's matching rows, not the mounted ones.
    mockLayout()
    await openSelector({ models: manyModels(3000) })
    fireEvent.keyDown(getInput(), { key: 'End' })
    const rendered = options()
    expect(rendered.length).toBeLessThan(100)
    for (const o of rendered) {
      const value = o.getAttribute('data-oms-value')!
      if (value === SYSTEM_DEFAULT_VALUE) {
        expect(o).toHaveAttribute('aria-posinset', '1')
        expect(o).toHaveAttribute('aria-setsize', '1')
      } else {
        expect(o).toHaveAttribute('aria-posinset', String(Number(value.slice(1))))
        expect(o).toHaveAttribute('aria-setsize', '3000')
      }
    }
  }, 30_000)

  it('opening with a value deep in the list activates, mounts and scrolls to its row', async () => {
    mockLayout()
    await openSelector({ models: manyModels(3000), value: 'w2500' })
    // Windowed: a few rows and spacers, not 3000 rows.
    expect(options().length).toBeLessThan(100)
    expect(getListbox().querySelector('[data-oms-spacer]')).not.toBeNull()
    expect(rowValues()).not.toContain('w0001')
    // The value row is active, mounted and named by the input.
    expectActive('w2500')
    // The scroll request was honoured: the window moved to the row.
    expect(getListbox().scrollTop).toBeGreaterThan(2400 * 31)
    expect(rowValues()).toContain('w2499')
    expect(rowValues()).toContain('w2501')
    fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    expectActive('w2501')
  }, 30_000)

  it('opening with no value activates the first row at the top', async () => {
    mockLayout()
    await openSelector({ models: manyModels(3000) })
    expect(options().length).toBeLessThan(100)
    expectActive(SYSTEM_DEFAULT_VALUE)
    expect(getListbox().scrollTop).toBe(0)
  }, 30_000)

  it('settles when a model id equals the system row value', async () => {
    // The system row and a model with id `system_default` have different heights.
    mockLayout((el) => (el.id.endsWith('-o0') ? 31 : 47))
    const models = manyModels(300)
    models[0] = { ...models[0], id: SYSTEM_DEFAULT_VALUE } as AnyModel
    await openSelector({ models })
    const values = rowValues()
    expect(values.filter((v) => v === SYSTEM_DEFAULT_VALUE)).toHaveLength(2)
    fireEvent.keyDown(getInput(), { key: 'End' })
    expect(activeValue()).toBe('w0300')
  }, 30_000)

  it('a star toggle whose host removes the model does not crash', async () => {
    function Host() {
      const [models, setModels] = useState(MODELS)
      return (
        <ModelSelector
          models={models}
          onChange={vi.fn()}
          onToggleFavorite={(id) => setModels((ms) => ms.filter((m) => m.id !== id))}
        />
      )
    }
    const user = userEvent.setup()
    render(<Host />)
    await user.click(screen.getByRole('combobox'))
    within(row('m1')).getByRole('button', { name: ADD_STAR }).focus()
    await user.keyboard('{Enter}')
    expect(rowValues()).not.toContain('m1')
    expect(getListbox()).toBeInTheDocument()
  })

  it('a starred row that moves outside the window keeps focus on its star', async () => {
    mockLayout()
    const { user } = await openSelector({ models: manyModels(3000) })
    for (let i = 0; i < 500; i++) fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    // Not the active row: only its focus keeps it mounted once it moves.
    const star = within(row('w0501')).getByRole('button', { name: ADD_STAR })
    star.focus()
    await user.keyboard('{Enter}')
    // w0501 moved to Favorites, far above the window, and its star has focus there.
    const favorites = screen.getByRole('group', { name: 'Favorites' })
    expect(
      [...favorites.querySelectorAll('[role="option"]')].map((o) =>
        o.getAttribute('data-oms-value'),
      ),
    ).toEqual(['w0501'])
    expect(rowValues()).not.toContain('w0002')
    expect(document.activeElement).toBe(
      within(row('w0501')).getByRole('button', { name: REMOVE_STAR }),
    )
    expectActive('w0500')
  }, 30_000)

  it("3000 models: search, then Tab, focuses the far active row's star in view", async () => {
    mockLayout()
    const { user } = await openSelector({ models: manyModels(3000) })
    setSearch('Window Model')
    fireEvent.keyDown(getInput(), { key: 'End' })
    expectActive('w3000')
    // Scroll back to the top (scrollTop, as a wheel would): the active row is far below the window.
    const listbox = getListbox()
    listbox.scrollTop = 0
    fireEvent.scroll(listbox)
    expect(rowValues()).toContain('w0001')
    await user.tab()
    expect(screen.getByRole('button', { name: /^Sort:/ })).toHaveFocus()
    await user.tab()
    // The active row is pinned, so its star is mounted and takes the one stop.
    const star = within(row('w3000')).getByRole('button', { name: ADD_STAR })
    expect(star).toHaveFocus()
    expect(getListbox().querySelectorAll('.oms-star-btn[tabindex="0"]')).toHaveLength(1)
    expectActive('w3000')
    // Its row is scrolled into view (31px rows in a 320px viewport): the list
    // scrolls the focused star's row itself, and the window followed.
    const top = 2999 * 31
    expect(listbox.scrollTop).toBeGreaterThanOrEqual(top + 31 - 320)
    expect(listbox.scrollTop).toBeLessThanOrEqual(top)
    expect(rowValues()).not.toContain('w0001')
  }, 30_000)

  it('a pointer press released outside the list does not stop the next keyboard focus from scrolling', async () => {
    mockLayout()
    await openSelector({ models: manyModels(3000) })
    fireEvent.keyDown(getInput(), { key: 'End' })
    expectActive('w3000')
    const listbox = getListbox()
    listbox.scrollTop = 0
    fireEvent.scroll(listbox)
    // A press in the list (a scrollbar drag) whose release never reaches it.
    fireEvent.mouseDown(listbox)
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    // Keyboard focus on the active row's star scrolls its row into view.
    act(() => within(row('w3000')).getByRole('button', { name: ADD_STAR }).focus())
    expect(listbox.scrollTop).toBeGreaterThanOrEqual(2999 * 31 + 31 - 320)
  }, 30_000)

  it('focus from a tap, whose mousedown follows pointerup, does not scroll the list', async () => {
    mockLayout()
    await openSelector({ models: manyModels(3000) })
    fireEvent.keyDown(getInput(), { key: 'End' })
    const listbox = getListbox()
    listbox.scrollTop = 0
    fireEvent.scroll(listbox)
    const star = within(row('w3000')).getByRole('button', { name: ADD_STAR })
    // The touch order: pointerdown, pointerup, mousedown, focus.
    fireEvent.pointerDown(star)
    fireEvent.pointerUp(star)
    fireEvent.mouseDown(star)
    act(() => star.focus())
    expect(listbox.scrollTop).toBe(0)
  }, 30_000)

  it('windows without ResizeObserver', async () => {
    const saved = globalThis.ResizeObserver
    // @ts-expect-error -- removed to test the fallback
    delete globalThis.ResizeObserver
    try {
      mockLayout()
      await openSelector({ models: manyModels(3000) })
      expect(options().length).toBeLessThan(100)
      fireEvent.keyDown(getInput(), { key: 'End' })
      expectActive('w3000')
      // The window moved to the end: the rows before the last one are mounted too.
      for (const id of ['w2996', 'w2997', 'w2998', 'w2999']) expect(rowValues()).toContain(id)
      expect(rowValues()).not.toContain('w0001')
    } finally {
      globalThis.ResizeObserver = saved
    }
  }, 30_000)
})

describe('opening before the models arrive (0.7.0)', () => {
  beforeEach(() => {
    localStorage.clear()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('opened before models arrive, the chosen model becomes active and scrolled when they arrive', async () => {
    mockLayout()
    const { rerender, onChange } = await openSelector({ models: [], value: 'w2500' })
    expectActive(SYSTEM_DEFAULT_VALUE)
    rerender(<ModelSelector models={manyModels(3000)} value="w2500" onChange={onChange} />)
    expectActive('w2500')
    // Scrolled to it: the window moved there, so the top rows are not mounted.
    expect(getListbox().scrollTop).toBeGreaterThan(2400 * 31)
    expect(rowValues()).not.toContain('w0001')
    fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    expectActive('w2501')
  }, 30_000)

  it('a user move before arrival wins', async () => {
    const { rerender, onChange } = await openSelector({ models: [], value: 'm5' })
    // The only row is the system row: ArrowDown keeps it, but it is the user's move.
    fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    rerender(<ModelSelector models={MODELS} value="m5" onChange={onChange} />)
    expect(activeValue()).not.toBe('m5')
    expectActive(SYSTEM_DEFAULT_VALUE)
  })

  it('a user move on an empty list before arrival wins', async () => {
    const { rerender, onChange } = await openSelector({
      models: [],
      value: 'm5',
      showSystemDefault: false,
    })
    // No rows at all: the key moves nothing, but it is still the user's move.
    fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    rerender(
      <ModelSelector models={MODELS} value="m5" showSystemDefault={false} onChange={onChange} />,
    )
    expect(activeValue()).not.toBe('m5')
    expectActive(rowValues()[0])
  })

  it('a search before arrival wins', async () => {
    const { rerender, onChange } = await openSelector({ models: [], value: 'm5' })
    setSearch('x')
    setSearch('')
    rerender(<ModelSelector models={MODELS} value="m5" onChange={onChange} />)
    expectActive(SYSTEM_DEFAULT_VALUE)
  })

  it('managed mode: opened while the fetch is pending, the value row becomes active and scrolled', async () => {
    mockLayout()
    let respond!: () => void
    const pending = new Promise<void>((r) => (respond = r))
    const fetcher = vi.fn(async () => {
      await pending
      return new Response(JSON.stringify({ data: manyModels(3000) }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })
    const user = userEvent.setup()
    render(
      <ModelSelector
        baseUrl="https://api.example.com/v1"
        fetcher={fetcher}
        value="w2500"
        onChange={vi.fn()}
      />,
    )
    await user.click(screen.getByRole('combobox'))
    await screen.findByRole('listbox')
    // Opened before the models arrive: no model rows yet.
    expect(rowValues()).not.toContain('w2500')
    await act(async () => {
      respond()
      await pending
    })
    await waitFor(() => expectActive('w2500'))
    expect(getListbox().scrollTop).toBeGreaterThan(2400 * 31)
    expect(rowValues()).not.toContain('w0001')
    fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    expectActive('w2501')
  }, 30_000)

  it('hover before arrival on the already-active system row is not a move; hover on another row after is', async () => {
    const { rerender, onChange } = await openSelector({ models: [], value: 'm5' })
    // The system row is already active, so hovering it changes nothing.
    fireEvent.pointerMove(row(SYSTEM_DEFAULT_VALUE))
    rerender(<ModelSelector models={MODELS} value="m5" onChange={onChange} />)
    expectActive('m5')
    // Hovering a different row is a move: a new value no longer takes the highlight.
    fireEvent.pointerMove(row('m2'))
    expectActive('m2')
    rerender(<ModelSelector models={MODELS} value="m8" onChange={onChange} />)
    expectActive('m2')
  })

  it('the host changes value while open, with no move yet: re-targets', async () => {
    mockLayout()
    const models = manyModels(3000)
    const { rerender, onChange } = await openSelector({ models, value: 'w0005' })
    expectActive('w0005')
    rerender(<ModelSelector models={models} value="w2500" onChange={onChange} />)
    expectActive('w2500')
    expect(getListbox().scrollTop).toBeGreaterThan(2400 * 31)
  }, 30_000)

  it('the host changes value after a move: no jump', async () => {
    const { rerender, onChange } = await openSelector({ value: 'm5' })
    fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    expectActive('m6')
    rerender(<ModelSelector models={MODELS} value="m8" onChange={onChange} />)
    expectActive('m6')
  })
})

describe('the highlighted row shows its tooltip for keyboard users (0.7.0)', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('open-model-selector-favorites', JSON.stringify(FAVORITE_IDS))
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  const tooltips = () => [...document.querySelectorAll<HTMLElement>('[role="tooltip"]')]
  /** The one tooltip on screen, by the model name in its title. */
  const tooltipName = () => {
    const t = tooltips()
    expect(t).toHaveLength(1)
    return t[0].querySelector('h4')!.textContent
  }
  const nameOf = (value: string) => MODELS.find((m) => m.id === value)!.name
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
  /** Presses and releases a key on the search input. */
  const key = (k: string) => {
    const input = getInput()
    fireEvent.keyDown(input, { key: k })
    fireEvent.keyUp(input, { key: k })
  }
  /** Every option that has `aria-describedby`, by value. */
  const describedOptions = () =>
    options()
      .filter((o) => o.hasAttribute('aria-describedby'))
      .map((o) => o.getAttribute('data-oms-value'))
  /** Opens with real timers, then switches to fake ones. */
  async function open(props: Partial<React.ComponentProps<typeof ModelSelector>> = {}) {
    const utils = await openSelector(props)
    vi.useFakeTimers()
    return utils
  }

  it('arrowing to a row shows its tooltip after 500 ms, and the active option is described by it', async () => {
    await open()
    key('ArrowDown')
    key('ArrowDown')
    const active = activeValue()
    expect(active).toBe('m10')
    wait(500)
    expect(tooltipName()).toBe(nameOf(active))
    const tip = tooltips()[0]
    expect(tip.id).not.toBe('')
    expect(row(active)).toHaveAttribute('aria-describedby', tip.id)
    expect(describedOptions()).toEqual([active])
  })

  it('not before 500 ms', async () => {
    await open()
    key('ArrowDown')
    wait(499)
    expect(tooltips()).toHaveLength(0)
    expect(describedOptions()).toEqual([])
    wait(1)
    expect(tooltipName()).toBe(nameOf(activeValue()))
  })

  it('moving to another row hides it at once and restarts the delay', async () => {
    await open()
    key('ArrowDown')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m3'))
    key('ArrowDown')
    expect(activeValue()).toBe('m10')
    expect(tooltips()).toHaveLength(0)
    expect(describedOptions()).toEqual([])
    wait(499)
    expect(tooltips()).toHaveLength(0)
    wait(1)
    expect(tooltipName()).toBe(nameOf('m10'))
    expect(describedOptions()).toEqual(['m10'])
  })

  it('typing in search never shows it between keystrokes; shows for the new active row after the pause', async () => {
    await open()
    key('ArrowDown')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m3'))
    // Each keystroke keeps the same new row active, so only a restart per
    // keystroke keeps the tooltip away.
    setSearch('Ki')
    const target = activeValue()
    expect(target).not.toBe('m3')
    expect(tooltips()).toHaveLength(0)
    for (const search of ['Kil', 'Kilo']) {
      wait(400)
      expect(tooltips()).toHaveLength(0)
      setSearch(search)
      expect(activeValue()).toBe(target)
      expect(tooltips()).toHaveLength(0)
    }
    wait(499)
    expect(tooltips()).toHaveLength(0)
    wait(1)
    expect(tooltipName()).toBe(nameOf(target))
    expect(describedOptions()).toEqual([target])
  })

  it('a pointer move hides the keyboard tooltip and hover takes over', async () => {
    await open()
    key('ArrowDown')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m3'))
    const hovered = row('m5')
    fireEvent.pointerOver(hovered.querySelector('.oms-tooltip-trigger')!)
    fireEvent.pointerMove(hovered)
    expect(activeValue()).toBe('m5')
    expect(tooltips()).toHaveLength(0)
    wait(200)
    expect(tooltipName()).toBe(nameOf('m5'))
    // The pointer path is unchanged: the option is not described by it.
    expect(describedOptions()).toEqual([])
    // Later pauses on the hovered row show nothing new from the keyboard.
    wait(1000)
    expect(tooltips()).toHaveLength(1)
  })

  it('hover and keyboard do not show two tooltips', async () => {
    await open()
    // The pointer rests on a row and its hover tooltip shows.
    const hovered = row('m5')
    fireEvent.pointerOver(hovered.querySelector('.oms-tooltip-trigger')!)
    fireEvent.pointerMove(hovered)
    wait(200)
    expect(tooltipName()).toBe(nameOf('m5'))
    // Arrowing away fires no pointer event on the rested row.
    key('ArrowDown')
    key('ArrowDown')
    expect(activeValue()).toBe('m7')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m7'))
    expect(describedOptions()).toEqual(['m7'])
  })

  it('a pointer resting on the hover tooltip, then keys: one tooltip, the keyboard row', async () => {
    await open()
    const hovered = row('m5')
    const trigger = hovered.querySelector('.oms-tooltip-trigger')!
    fireEvent.pointerOver(trigger)
    fireEvent.pointerMove(hovered)
    wait(200)
    expect(tooltipName()).toBe(nameOf('m5'))
    // The pointer moves from the row onto its tooltip, which stays open.
    const tip = tooltips()[0]
    fireEvent.pointerOut(trigger, { relatedTarget: tip })
    fireEvent.pointerOver(tip, { relatedTarget: trigger })
    fireEvent.pointerMove(tip)
    wait(200)
    expect(tooltipName()).toBe(nameOf('m5'))
    key('ArrowDown')
    key('ArrowDown')
    expect(activeValue()).toBe('m7')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m7'))
    expect(describedOptions()).toEqual(['m7'])
  })

  it('a hover tooltip a key hid holds no claim: keys back to its row, then the pointer, hide it', async () => {
    await open()
    const hovered = row('m5')
    const trigger = hovered.querySelector('.oms-tooltip-trigger')!
    fireEvent.pointerOver(trigger)
    fireEvent.pointerMove(hovered)
    wait(200)
    const tip = tooltips()[0]
    fireEvent.pointerOut(trigger, { relatedTarget: tip })
    fireEvent.pointerOver(tip, { relatedTarget: trigger })
    fireEvent.pointerMove(tip)
    wait(200)
    // A key hides m5's hover tooltip; a key back shows it for the keyboard.
    key('ArrowDown')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m6'))
    key('ArrowUp')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m5'))
    // The pointer takes over away from any row: the keyboard tooltip hides.
    fireEvent.pointerMove(getInput())
    wait(100)
    expect(tooltips()).toHaveLength(0)
    // Hovering another row then shows that row's tooltip alone.
    fireEvent.pointerOver(row('m9').querySelector('.oms-tooltip-trigger')!)
    fireEvent.pointerMove(row('m9'))
    wait(200)
    expect(tooltipName()).toBe(nameOf('m9'))
  })

  it('a hover tooltip a scroll hid holds no claim either', async () => {
    await open()
    const hovered = row('m5')
    const trigger = hovered.querySelector('.oms-tooltip-trigger')!
    fireEvent.pointerOver(trigger)
    fireEvent.pointerMove(hovered)
    wait(200)
    const tip = tooltips()[0]
    fireEvent.pointerOut(trigger, { relatedTarget: tip })
    fireEvent.pointerOver(tip, { relatedTarget: trigger })
    fireEvent.pointerMove(tip)
    wait(200)
    // A scroll hides it; the tooltip under the pointer is gone, with no leave.
    fireEvent.scroll(screen.getByRole('listbox'))
    expect(tooltips()).toHaveLength(0)
    key('ArrowDown')
    key('ArrowUp')
    expect(activeValue()).toBe('m5')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m5'))
    fireEvent.pointerMove(getInput())
    wait(100)
    expect(tooltips()).toHaveLength(0)
  })

  it('a row that scrolls under a still pointer just before the keyboard tooltip does not open too', async () => {
    await open()
    key('ArrowDown')
    wait(400)
    // The pointer enters m5 with no pointer move (the row moved under it), so
    // the keyboard keeps the list; its tooltip fires during m5's hover delay.
    fireEvent.pointerOver(row('m5').querySelector('.oms-tooltip-trigger')!)
    wait(100)
    expect(tooltipName()).toBe(nameOf('m3'))
    wait(200)
    expect(tooltipName()).toBe(nameOf('m3'))
  })

  it('a row entered with no pointer move while the keyboard tooltip shows does not open a second one', async () => {
    await open()
    key('ArrowDown')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m3'))
    // A layout shift puts m9 under the still pointer: pointerover, no move.
    fireEvent.pointerOver(row('m9').querySelector('.oms-tooltip-trigger')!)
    wait(250)
    expect(tooltipName()).toBe(nameOf('m3'))
    wait(1000)
    expect(tooltipName()).toBe(nameOf('m3'))
  })

  it("a keyboard tooltip that appears under a still pointer stays the keyboard's: the next key hides it at once", async () => {
    await open()
    key('ArrowDown')
    wait(500)
    const tip = tooltips()[0]!
    expect(tooltipName()).toBe(nameOf('m3'))
    // The tooltip appears under the pointer: the browser sends pointerover.
    fireEvent.pointerOver(tip)
    key('ArrowDown')
    expect(tooltips()).toHaveLength(0)
  })

  it('random hover, keyboard, focus, sort, filter, scroll and timer sequences show at most one tooltip, the right one (seeded)', async () => {
    // mulberry32: a small seeded generator, so a failure replays exactly.
    let seed = 15838
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!
    const triggers = () => [
      ...document.querySelectorAll<HTMLElement>(
        '[role="listbox"] [role="option"] .oms-tooltip-trigger',
      ),
    ]
    const activeOption = () =>
      document.getElementById(getInput().getAttribute('aria-activedescendant') ?? '')

    // Each sequence stops at its first failure; the test reports them all.
    const failures: string[] = []
    class SequenceFailure extends Error {}
    for (let n = 0; n < 200; n++) {
      cleanup()
      vi.useRealTimers()
      await open()
      const log: string[] = []
      const fail = (msg: string) => {
        throw new SequenceFailure(`sequence ${n}: ${msg}\n  ${log.join('\n  ')}`)
      }
      try {
        // The pointer's element, and a model of who holds the list: the keyboard
        // after a key or a search change; nobody's keyboard after a pointer move
        // in the panel, or once focus leaves the search input (Tab, sort, filter).
        let at: HTMLElement | null = null
        let keyboard = false
        let now = 0
        let lastKey = -Infinity
        let lastScroll = -Infinity
        const moveTo = (el: HTMLElement | null, move: boolean) => {
          if (at?.isConnected) fireEvent.pointerOut(at, { relatedTarget: el ?? document.body })
          if (el) fireEvent.pointerOver(el, { relatedTarget: at?.isConnected ? at : null })
          at = el
          if (el && move) {
            fireEvent.pointerMove(el)
            keyboard = false
          }
        }
        /** Moves focus as Tab or a press on `el` does. */
        const focusOn = (el: HTMLElement) => {
          act(() => el.focus())
          if (el !== getInput()) keyboard = false
        }
        const chip = () => screen.getByRole('button', { name: /^Filter:/ })
        const advance = (ms: number) => {
          wait(ms)
          now += ms
        }
        const steps = 10 + Math.floor(rand() * 11)
        for (let i = 0; i < steps; i++) {
          const r = rand()
          if (r < 0.2) {
            const ts = triggers()
            if (!ts.length) continue
            const t = pick(ts)
            const move = rand() < 0.5
            log.push(
              `hover ${t.closest('[role="option"]')!.getAttribute('data-oms-value')}${move ? ' + move' : ', no move'}`,
            )
            moveTo(t, move)
          } else if (r < 0.28) {
            log.push('pointer leaves to outside')
            moveTo(null, false)
          } else if (r < 0.36) {
            const tip = tooltips()[0]
            if (!tip) continue
            const move = rand() < 0.5
            log.push(`pointer onto the tooltip${move ? ' + move' : ', no move'}`)
            moveTo(tip, move)
          } else if (r < 0.56) {
            const k = pick(['ArrowDown', 'ArrowUp'] as const)
            // On the search input, or on a focused star, which hands focus back.
            const el = document.activeElement!
            const onStar = el.classList.contains('oms-star-btn')
            log.push(`${k} on ${onStar ? 'the star' : 'the input'}`)
            if (!onStar) focusOn(getInput())
            fireEvent.keyDown(onStar ? el : getInput(), { key: k })
            expect(getInput()).toHaveFocus()
            fireEvent.keyUp(getInput(), { key: k })
            keyboard = true
            lastKey = now
          } else if (r < 0.64) {
            const v = (getInput() as HTMLInputElement).value
            const next = v.length < 2 ? v + pick(['a', 'e', 'o']) : v.slice(0, -1)
            log.push(`search "${next}"`)
            focusOn(getInput())
            setSearch(next)
            keyboard = true
            lastKey = now
          } else if (r < 0.69) {
            const sort = screen.getByRole('button', { name: /^Sort:/ })
            const el = pick([
              sort,
              chip(),
              activeOption()?.querySelector<HTMLElement>('.oms-star-btn') ?? sort,
              getInput(),
            ])
            log.push(`Tab to ${el.getAttribute('aria-label')}`)
            focusOn(el)
          } else if (r < 0.73) {
            log.push('Tab to the sort button, Space')
            focusOn(screen.getByRole('button', { name: /^Sort:/ }))
            fireEvent.click(document.activeElement!)
          } else if (r < 0.77) {
            focusOn(chip())
            fireEvent.click(chip())
            const item = pick(screen.getAllByRole('menuitemradio'))
            log.push(`Tab to the filter, pick ${item.textContent}`)
            fireEvent.click(item)
          } else if (r < 0.9) {
            const ms = pick([50, 150, 250, 600])
            log.push(`wait ${ms}`)
            advance(ms)
          } else if (r < 0.95) {
            const list = document.querySelector('[role="listbox"]')
            if (!list) continue
            log.push('scroll')
            fireEvent.scroll(list)
            lastScroll = now
          } else {
            log.push('pointer move on the input')
            moveTo(getInput(), true)
          }
          const count = tooltips().length
          if (count > 1) fail(`${count} tooltips after the last step`)
          // A keyboard tooltip (it describes an option) is the active row's, and
          // only while the keyboard holds the list.
          const described = options().filter((o) => o.hasAttribute('aria-describedby'))
          if (described.length) {
            if (!keyboard) fail('a keyboard tooltip shows, but the keyboard does not hold the list')
            if (described.length > 1 || described[0] !== activeOption()) {
              fail(`a keyboard tooltip describes ${described.map((o) => o.dataset.omsValue)}`)
            }
            const title = tooltips()[0]?.querySelector('h4')?.textContent
            if (title !== nameOf(described[0].dataset.omsValue!)) fail(`it shows "${title}"`)
          }
        }
        // The end: the pointer leaves the panel with no move, then 1 s passes.
        // The keyboard's row shows its tooltip if the keyboard holds the list
        // and no scroll hid it since it showed; otherwise none is up.
        log.push('end: pointer leaves to outside, wait 1000')
        moveTo(null, false)
        advance(1000)
        const option = activeOption()
        const expected =
          keyboard && lastScroll < lastKey + 500 && !!option?.querySelector('.oms-tooltip-trigger')
        const tips = tooltips()
        if (tips.length !== (expected ? 1 : 0)) {
          fail(`end: ${tips.length} tooltips, expected ${expected ? 1 : 0}`)
        }
        if (expected) {
          // The name's first text node: a spoken separator may follow it.
          const name = option!.querySelector('.oms-item-name-text')?.firstChild?.textContent
          if (tips[0]!.querySelector('h4')!.textContent !== name)
            fail(`end: tooltip is not the active row's`)
          if (option!.getAttribute('aria-describedby') !== tips[0]!.id)
            fail('end: active row not described')
        }
      } catch (e) {
        if (!(e instanceof SequenceFailure)) throw e
        failures.push(e.message)
      }
    }
    if (failures.length) {
      throw new Error(`${failures.length} of 200 sequences failed:\n\n${failures.join('\n\n')}`)
    }
  }, 20_000)

  it('a held key shows none before its first repeat, however late; one 500 ms after the release', async () => {
    await open()
    const down = () => fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    down()
    // The longest delay until repeat on macOS is about 2 s.
    wait(2000)
    expect(tooltips()).toHaveLength(0)
    for (let i = 0; i < 4; i++) {
      down()
      wait(33)
      expect(tooltips()).toHaveLength(0)
    }
    fireEvent.keyUp(getInput(), { key: 'ArrowDown' })
    wait(499)
    expect(tooltips()).toHaveLength(0)
    wait(1)
    expect(tooltipName()).toBe(nameOf(activeValue()))
  })

  it('a held key whose release goes elsewhere leaves no tooltip and nothing pending', async () => {
    await open()
    fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    const sort = screen.getByRole('button', { name: /^Sort:/ })
    act(() => sort.focus())
    fireEvent.keyUp(sort, { key: 'ArrowDown' })
    wait(5000)
    expect(tooltips()).toHaveLength(0)
    // The next press and pause shows one as usual.
    act(() => getInput().focus())
    key('ArrowDown')
    wait(500)
    expect(tooltipName()).toBe(nameOf(activeValue()))
  })

  it('a key with no release (an input method or assistive tool) still shows one, later', async () => {
    await open()
    fireEvent.keyDown(getInput(), { key: 'ArrowDown' })
    wait(2500)
    expect(tooltipName()).toBe(nameOf('m3'))
  })

  it('focus leaving the search input hides it and cancels a pending one', async () => {
    await open()
    const sort = screen.getByRole('button', { name: /^Sort:/ })
    key('ArrowDown')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m3'))
    act(() => sort.focus())
    expect(tooltips()).toHaveLength(0)
    expect(describedOptions()).toEqual([])
    fireEvent.click(sort)
    wait(1000)
    expect(tooltips()).toHaveLength(0)
    // Pending: focus leaves before the pause ends.
    act(() => getInput().focus())
    key('ArrowDown')
    wait(300)
    act(() => sort.focus())
    wait(1000)
    expect(tooltips()).toHaveLength(0)
    // An arrow key on a star returns focus to the input, so it shows again.
    act(() => row(activeValue()).querySelector<HTMLElement>('.oms-star-btn')!.focus())
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
    expect(getInput()).toHaveFocus()
    fireEvent.keyUp(getInput(), { key: 'ArrowUp' })
    wait(500)
    expect(tooltipName()).toBe(nameOf(activeValue()))
  })

  it('a filter that removes the active row shows no tooltip for the new one', async () => {
    // Without the system row, the first row after the filter is a model with a tooltip.
    await open({ showSystemDefault: false })
    key('Home')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m3'))
    const chip = screen.getByRole('button', { name: /^Filter:/ })
    act(() => chip.focus())
    fireEvent.click(chip)
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Image' }))
    expect(rowValues()).not.toContain('m3')
    wait(1000)
    expect(tooltips()).toHaveLength(0)
    expect(describedOptions()).toEqual([])
  })

  it('Escape closes the popover and the tooltip with it', async () => {
    await open()
    key('ArrowDown')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m3'))
    key('Escape')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(tooltips()).toHaveLength(0)
  })

  it('list scroll hides it', async () => {
    await open()
    key('ArrowDown')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m3'))
    fireEvent.scroll(getListbox())
    expect(tooltips()).toHaveLength(0)
    expect(describedOptions()).toEqual([])
  })

  it('a pointer nudge on the row it rests on keeps the hover tooltip, without the description', async () => {
    await open()
    const hovered = row('m5')
    fireEvent.pointerOver(hovered.querySelector('.oms-tooltip-trigger')!)
    fireEvent.pointerMove(hovered)
    wait(200)
    expect(tooltipName()).toBe(nameOf('m5'))
    // A search that keeps the hovered row active hands the list to the keyboard.
    setSearch('Ech')
    expect(activeValue()).toBe('m5')
    wait(500)
    expect(tooltipName()).toBe(nameOf('m5'))
    expect(describedOptions()).toEqual(['m5'])
    // The pointer takes over again; it is still on the row, so the tooltip stays.
    fireEvent.pointerMove(hovered)
    expect(tooltipName()).toBe(nameOf('m5'))
    expect(describedOptions()).toEqual([])
  })

  it('a wheel in the list cancels a pending tooltip', async () => {
    await open()
    key('ArrowDown')
    wait(300)
    fireEvent.wheel(getListbox())
    wait(1000)
    expect(tooltips()).toHaveLength(0)
    expect(describedOptions()).toEqual([])
  })

  it('opening, with or without a value, shows nothing until a key', async () => {
    await open({ value: 'm5' })
    expectActive('m5')
    wait(1000)
    expect(tooltips()).toHaveLength(0)
    expect(describedOptions()).toEqual([])
  })
})
