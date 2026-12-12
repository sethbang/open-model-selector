import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type CSSProperties } from 'react'
import { expect, fireEvent, screen, waitFor } from 'storybook/test'
import { ModelSelector, SYSTEM_DEFAULT_VALUE } from './model-selector'
import type { TextModel } from '../types'

/**
 * Browser characterization of the 0.5.0 list (cmdk): keyboard moves keep the
 * active row fully in view, with the default and a consumer's restyled rows,
 * and hovering a row activates it without scrolling. Pinned before the list
 * rework (own listbox, windowing) so it can prove parity.
 *
 * The checks never hold element references or index the option list: they
 * re-query the active option each time, so they survive a windowed DOM.
 */

const MODEL_COUNT = 300
const POPOVER_WIDTH = 320

const pad = (n: number) => String(n).padStart(3, '0')

/** 300 two-line text rows (name, then provider and context length). */
const MODELS: TextModel[] = Array.from({ length: MODEL_COUNT }, (_, i) => ({
  id: `kb-model-${pad(i + 1)}`,
  name: `Keyboard Model ${pad(i + 1)}`,
  provider: 'acme',
  created: 1700000000 + i,
  type: 'text',
  context_length: 128000,
  is_favorite: false,
  pricing: {},
}))

const FIRST_VALUE = SYSTEM_DEFAULT_VALUE
const LAST_VALUE = MODELS[MODELS.length - 1]!.id

/**
 * The consumer restyle from the plan, as written. In 0.5.0 these bare
 * attribute selectors lose to the library's `.oms-popover-content [cmdk-item]`
 * (8px 12px), so they have no effect (pinned in the story).
 */
const BARE_RESTYLE_CSS = [
  '[cmdk-item] { padding: 14px 12px; }',
  '[data-oms-item] { padding: 14px 12px; }',
].join('\n')

/** The same declarations with selectors raised so they apply; the story runs with these. */
const RESTYLE_CSS = [
  '.oms-popover-content [cmdk-item][cmdk-item] { padding: 14px 12px; }',
  '.oms-popover-content [data-oms-item][data-oms-item] { padding: 14px 12px; }',
].join('\n')

const TOLERANCE = 0.5

const nextFrames = async (count = 2) => {
  for (let i = 0; i < count; i++) await new Promise((resolve) => requestAnimationFrame(resolve))
}

const getListbox = () => screen.getByRole('listbox')
const getInput = () => screen.getByRole('combobox', { name: 'Search models' })
const activeOption = () => {
  const active = getListbox().querySelectorAll<HTMLElement>('[role="option"][aria-selected="true"]')
  if (active.length !== 1) throw new Error(`expected one active option, found ${active.length}`)
  return active[0]!
}
const optionByValue = (value: string) =>
  getListbox().querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)

/** The listbox's visible rect: its scrollport (inside any border). */
const visibleRect = () => {
  const listbox = getListbox()
  const r = listbox.getBoundingClientRect()
  const top = r.top + listbox.clientTop
  return { top, bottom: top + listbox.clientHeight }
}

/** Whether `el` lies fully inside the listbox's visible rect, within TOLERANCE. */
const fullyVisible = (el: HTMLElement) => {
  const r = el.getBoundingClientRect()
  const v = visibleRect()
  return r.top >= v.top - TOLERANCE && r.bottom <= v.bottom + TOLERANCE
}

const describeActive = () => {
  const el = activeOption()
  const r = el.getBoundingClientRect()
  const v = visibleRect()
  return `${el.dataset.value} [${r.top.toFixed(1)}, ${r.bottom.toFixed(1)}] in [${v.top.toFixed(1)}, ${v.bottom.toFixed(1)}]`
}

async function press(key: string) {
  fireEvent.keyDown(getInput(), { key })
  await nextFrames(3)
}

async function openList(canvas: { getByRole: (role: string) => HTMLElement }) {
  fireEvent.click(canvas.getByRole('combobox'))
  const listbox = await screen.findByRole('listbox')
  await waitFor(() => expect(listbox.querySelectorAll('[role="option"]').length).toBeGreaterThan(0))
  await nextFrames(3)
}

/** End, Home, then ArrowDown x40: the active row stays fully in view after each. */
async function checkKeepsActiveInView() {
  await press('End')
  await expect(activeOption().dataset.value).toBe(LAST_VALUE)
  await expect(fullyVisible(activeOption()), describeActive()).toBe(true)

  await press('Home')
  await expect(activeOption().dataset.value).toBe(FIRST_VALUE)
  await expect(fullyVisible(activeOption()), describeActive()).toBe(true)

  for (let i = 1; i <= 40; i++) {
    await press('ArrowDown')
    // The system row, then models 001..040.
    await expect(activeOption().dataset.value).toBe(MODELS[i - 1]!.id)
    await expect(fullyVisible(activeOption()), `ArrowDown ${i}: ${describeActive()}`).toBe(true)
  }
  await expect(getListbox().scrollTop).toBeGreaterThan(0)
  const active = activeOption()
  await expect(getInput().getAttribute('aria-activedescendant')).toBe(active.id)
}

function Selector({ models = MODELS, initial = '' }: { models?: TextModel[]; initial?: string }) {
  const [value, setValue] = useState(initial)
  return (
    <ModelSelector
      models={models}
      value={value}
      onChange={setValue}
      storageKey="oms-story-list-keyboard"
    />
  )
}

const meta: Meta<typeof ModelSelector> = {
  title: 'Components/ModelSelector/List keyboard',
  component: ModelSelector,
  parameters: { layout: 'centered' },
  decorators: [
    (Story) => (
      <div
        style={
          {
            width: POPOVER_WIDTH,
            padding: 24,
          } as CSSProperties
        }
      >
        <Story />
      </div>
    ),
  ],
}
export default meta

type Story = StoryObj<typeof ModelSelector>

/** End, Home and ArrowDown x40 leave the active row fully inside the listbox. */
export const KeysKeepActiveInView: Story = {
  name: 'List keyboard: End, Home and ArrowDown keep the active row in view',
  render: () => <Selector />,
  play: async ({ canvas }) => {
    await openList(canvas)
    // The popover takes the trigger's width (the 320px wrapper).
    const popover = getListbox().closest<HTMLElement>('.oms-popover-content')!
    await expect(Math.abs(popover.getBoundingClientRect().width - POPOVER_WIDTH)).toBeLessThan(1)
    // As in jsdom (list-keyboard.test.tsx): the first row is active on open and
    // the input's aria-activedescendant names it.
    await expect(activeOption().dataset.value).toBe(FIRST_VALUE)
    await expect(getInput().getAttribute('aria-activedescendant')).toBe(activeOption().id)
    await checkKeepsActiveInView()
  },
}

/** The same checks with a consumer's taller rows (14px vertical padding). */
export const RestyledRowsKeepActiveInView: Story = {
  name: 'List keyboard: restyled rows keep the active row in view',
  render: () => <Selector />,
  play: async ({ canvas }) => {
    const bare = document.createElement('style')
    bare.textContent = BARE_RESTYLE_CSS
    const style = document.createElement('style')
    style.textContent = RESTYLE_CSS
    document.head.append(bare)
    try {
      await openList(canvas)
      const firstModel = optionByValue(MODELS[0]!.id)!
      // 0.5.0: the plan's bare selectors do not change the library's padding.
      await expect(getComputedStyle(firstModel).paddingTop).toBe('8px')
      await expect(getComputedStyle(firstModel).paddingBottom).toBe('8px')
      document.head.append(style)
      await nextFrames(3)
      await expect(getComputedStyle(firstModel).paddingTop).toBe('14px')
      await expect(getComputedStyle(firstModel).paddingBottom).toBe('14px')
      await checkKeepsActiveInView()
    } finally {
      bare.remove()
      style.remove()
    }
  },
}

/** Moving the pointer over a half-visible bottom row activates it and does not scroll. */
export const HoverDoesNotScroll: Story = {
  name: 'List keyboard: hover activates a half-visible row without scrolling',
  render: () => <Selector />,
  play: async ({ canvas }) => {
    await openList(canvas)
    const listbox = getListbox()

    // Find the row that crosses the bottom edge, then scroll so it is half visible.
    const crossing = () => {
      const { bottom } = visibleRect()
      return [...listbox.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => {
        const r = o.getBoundingClientRect()
        return r.top < bottom && r.bottom > bottom
      })
    }
    listbox.scrollTop = 400
    await nextFrames(3)
    const target = crossing()!
    const value = target.dataset.value!
    let r = target.getBoundingClientRect()
    listbox.scrollTop += r.top + r.height / 2 - visibleRect().bottom
    await nextFrames(3)

    const row = optionByValue(value)!
    r = row.getBoundingClientRect()
    const { bottom } = visibleRect()
    await expect(Math.abs(r.top + r.height / 2 - bottom)).toBeLessThanOrEqual(1)
    await expect(row).toHaveAttribute('aria-selected', 'false')

    const scrollTop = listbox.scrollTop
    await expect(scrollTop).toBeGreaterThan(0)
    fireEvent.pointerMove(row, { clientX: r.left + 10, clientY: r.top + 2 })
    await nextFrames(3)
    await expect(optionByValue(value)).toHaveAttribute('aria-selected', 'true')
    await expect(listbox.scrollTop).toBe(scrollTop)
  },
}

/** 60 rows: under the windowing threshold, so every row renders. */
const SHORT_MODELS = MODELS.slice(0, 60)
const SHORT_VALUE = SHORT_MODELS[55]!.id

/** Opening a short (unwindowed) list with a value scrolls its row fully into view. */
export const OpensOnValueShortList: Story = {
  name: 'List keyboard: opening a short list with a value shows its row',
  render: () => <Selector models={SHORT_MODELS} initial={SHORT_VALUE} />,
  play: async ({ canvas }) => {
    await openList(canvas)
    await nextFrames(3)
    const listbox = getListbox()
    await expect(listbox.querySelectorAll('[role="option"]').length).toBe(61)
    await expect(listbox.querySelector('[data-oms-spacer]')).toBeNull()
    await expect(activeOption().dataset.value).toBe(SHORT_VALUE)
    await expect(getInput().getAttribute('aria-activedescendant')).toBe(activeOption().id)
    await expect(fullyVisible(activeOption()), describeActive()).toBe(true)
    await expect(listbox.scrollTop).toBeGreaterThan(0)
  },
}
