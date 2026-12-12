import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, fireEvent, screen, waitFor } from 'storybook/test'
import { ModelSelector, SYSTEM_DEFAULT_VALUE } from './model-selector'
import type { TextModel } from '../types'

/**
 * Browser tests for the windowed list: above 100 matching rows only the rows
 * near view render. The checks re-query elements each time, because rows
 * mount and unmount as the window moves.
 */

const MODEL_COUNT = 3000
const WIDTH = 320
const WIDE = 480
const TOLERANCE = 0.5

const pad = (n: number) => String(n).padStart(4, '0')

/** 3000 text rows; every 7th has a long name that wraps at 320px but not at 480px. */
const MODELS: TextModel[] = Array.from({ length: MODEL_COUNT }, (_, i) => ({
  id: `win-${pad(i + 1)}`,
  name:
    i % 7 === 3
      ? `Window Model ${pad(i + 1)} with a much longer display name`
      : `Window Model ${pad(i + 1)}`,
  provider: 'acme',
  created: 1700000000 - i,
  type: 'text',
  context_length: 128000,
  is_favorite: false,
  pricing: {},
}))
const LAST_VALUE = MODELS[MODEL_COUNT - 1]!.id

const nextFrames = async (count = 3) => {
  for (let i = 0; i < count; i++) await new Promise((resolve) => requestAnimationFrame(resolve))
}

const getListbox = () => screen.getByRole('listbox')
const getInput = () => screen.getByRole('combobox', { name: 'Search models' })
const options = () => [...getListbox().querySelectorAll<HTMLElement>('[role="option"]')]
const activeOption = () => {
  const active = getListbox().querySelectorAll<HTMLElement>('[role="option"][aria-selected="true"]')
  if (active.length !== 1) throw new Error(`expected one active option, found ${active.length}`)
  return active[0]!
}

/** Whether `el` lies fully inside the listbox's scrollport, within TOLERANCE. */
const fullyVisible = (el: HTMLElement) => {
  const listbox = getListbox()
  const r = el.getBoundingClientRect()
  const top = listbox.getBoundingClientRect().top + listbox.clientTop
  return r.top >= top - TOLERANCE && r.bottom <= top + listbox.clientHeight + TOLERANCE
}
const describe = (el: HTMLElement) => {
  const r = el.getBoundingClientRect()
  return `${el.dataset.omsValue} [${r.top.toFixed(1)}, ${r.bottom.toFixed(1)}] scrollTop ${getListbox().scrollTop}`
}

async function press(key: string) {
  fireEvent.keyDown(getInput(), { key })
  await nextFrames()
}

async function openList(canvas: { getByRole: (role: string) => HTMLElement }) {
  fireEvent.click(canvas.getByRole('combobox'))
  const listbox = await screen.findByRole('listbox')
  await waitFor(() => expect(listbox.querySelectorAll('[role="option"]').length).toBeGreaterThan(0))
  await nextFrames()
}

/** End leaves the last row fully in view, Home the first. */
async function checkEndAndHome() {
  await press('End')
  await expect(activeOption().dataset.omsValue).toBe(LAST_VALUE)
  await expect(fullyVisible(activeOption()), describe(activeOption())).toBe(true)
  await press('Home')
  await expect(activeOption().dataset.omsValue).toBe(SYSTEM_DEFAULT_VALUE)
  await expect(fullyVisible(activeOption()), describe(activeOption())).toBe(true)
}

function Selector({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial)
  return (
    <ModelSelector
      models={MODELS}
      value={value}
      onChange={setValue}
      storageKey="oms-story-window"
    />
  )
}

const meta: Meta<typeof ModelSelector> = {
  title: 'Components/ModelSelector/Windowed list',
  component: ModelSelector,
  parameters: { layout: 'centered' },
  decorators: [
    (Story) => (
      <div data-testid="frame" style={{ width: WIDTH, padding: 24 }}>
        <Story />
      </div>
    ),
  ],
}
export default meta

type Story = StoryObj<typeof ModelSelector>

/** 3000 rows: a window renders; keys, wheel, the list's one Tab stop and tooltips keep working. */
export const Windowed3000: Story = {
  name: 'Windowed list: 3000 rows',
  render: () => <Selector />,
  play: async ({ canvas, userEvent }) => {
    await openList(canvas)
    const listbox = getListbox()
    await expect(listbox.getAttribute('data-oms-count')).toBe(String(MODEL_COUNT))
    await expect(options().length).toBeLessThan(400)

    await checkEndAndHome()

    // A wheel scroll far away keeps the active row (the system row) mounted
    // and named by the input.
    listbox.dispatchEvent(new WheelEvent('wheel', { deltaY: 5000, bubbles: true }))
    listbox.scrollTop += 5000
    await nextFrames()
    await expect(listbox.scrollTop).toBeGreaterThan(4000)
    await expect(activeOption().dataset.omsValue).toBe(SYSTEM_DEFAULT_VALUE)
    const id = getInput().getAttribute('aria-activedescendant')!
    await expect(document.getElementById(id)).toBe(activeOption())
    await expect(options().some((o) => o.dataset.omsValue === MODELS[0]!.id)).toBe(false)

    // One Tab stop in the list (MIGRATION.md#tab-stop): Tab from the input
    // lands on the active row's star, the only tabbable one.
    await press('Home')
    for (let i = 0; i < 60; i++) await press('ArrowDown')
    getInput().focus()
    const star = () => document.activeElement?.closest('.oms-star-btn') ?? null
    for (let i = 0; i < 10 && !star(); i++) await userEvent.tab()
    await expect(star()).not.toBeNull()
    const rowOf = () => document.activeElement!.closest<HTMLElement>('[role="option"]')!
    await expect(rowOf().dataset.omsValue).toBe(MODELS[59]!.id)
    await expect(listbox.querySelectorAll('.oms-star-btn[tabindex="0"]')).toHaveLength(1)
    await nextFrames()
    await expect(fullyVisible(star() as HTMLElement)).toBe(true)

    // Wheel-scroll far from the active row, then Tab from the input again: focus
    // lands on the same star, and its row is back in view.
    getInput().focus()
    listbox.dispatchEvent(new WheelEvent('wheel', { deltaY: 5000, bubbles: true }))
    listbox.scrollTop += 5000
    await nextFrames()
    await expect(fullyVisible(activeOption())).toBe(false)
    for (let i = 0; i < 10 && !star(); i++) await userEvent.tab()
    await expect(star()).not.toBeNull()
    await expect(rowOf().dataset.omsValue).toBe(MODELS[59]!.id)
    await nextFrames()
    await expect(fullyVisible(rowOf()), describe(rowOf())).toBe(true)

    // Wheel-scroll far away while the star has focus: its row stays mounted and
    // focus stays on the star (never falls to the body).
    const focused = star()
    listbox.dispatchEvent(new WheelEvent('wheel', { deltaY: 5000, bubbles: true }))
    listbox.scrollTop += 5000
    await nextFrames()
    await expect(listbox.scrollTop).toBeGreaterThan(4000)
    await expect(document.activeElement).toBe(focused)
    await expect(rowOf().dataset.omsValue).toBe(MODELS[59]!.id)
    await expect(listbox.contains(rowOf())).toBe(true)
    await expect(options().some((o) => o.dataset.omsValue === MODELS[0]!.id)).toBe(false)

    // A hovered row's tooltip closes when its row leaves the window.
    getInput().focus()
    await press('Home')
    const hovered = options().find((o) => o.dataset.omsValue === MODELS[2]!.id)!
    // React derives pointerenter from pointerover.
    fireEvent.pointerOver(hovered.querySelector('.oms-tooltip-trigger')!)
    await waitFor(() => expect(screen.getByRole('tooltip')).toBeVisible())
    listbox.scrollTop += 5000
    await nextFrames()
    await expect(options().some((o) => o.dataset.omsValue === MODELS[2]!.id)).toBe(false)
    await expect(screen.queryByRole('tooltip')).toBeNull()
  },
}

/** A consumer restyle that lets long names wrap, so a row's height follows the width. */
const WRAP_CSS = [
  '.oms-popover-content .oms-tooltip-trigger { max-width: none; }',
  '.oms-popover-content .oms-item-name-text { white-space: normal; }',
].join('\n')

/** A width change clears the height cache: rows that rewrap are re-measured. */
export const WidthChangeClearsCache: Story = {
  name: 'Windowed list: a width change re-measures the rows',
  render: () => <Selector />,
  play: async ({ canvas }) => {
    const style = document.createElement('style')
    style.textContent = WRAP_CSS
    document.head.append(style)
    try {
      await checkWidthChange(canvas)
    } finally {
      style.remove()
    }
  },
}

async function checkWidthChange(canvas: { getByRole: (role: string) => HTMLElement }) {
  await openList(canvas)
  await press('End')
  await expect(fullyVisible(activeOption()), describe(activeOption())).toBe(true)
  const rowHeight = (value: string) =>
    options()
      .find((o) => o.dataset.omsValue === value)
      ?.getBoundingClientRect().height
  // The last row has a long name, which wraps at 320px.
  const longValue = LAST_VALUE
  const narrowHeight = rowHeight(longValue)!

  screen.getByTestId('frame').style.width = `${WIDE}px`
  await waitFor(() =>
    expect(
      Math.abs(getListbox().closest('.oms-popover-content')!.getBoundingClientRect().width - WIDE),
    ).toBeLessThan(1),
  )
  await nextFrames()
  await expect(rowHeight(longValue)!).toBeLessThan(narrowHeight)

  await checkEndAndHome()
  await press('End')
  await expect(fullyVisible(activeOption()), describe(activeOption())).toBe(true)
}

/** A value mid-list (a long, wrapping name, placed by estimated offsets). */
const MID_VALUE = MODELS[1501]!.id

/** Opening with a value activates its row and scrolls it fully into view. */
export const OpensOnValue: Story = {
  name: 'Windowed list: opening with a value shows its row',
  render: () => <Selector initial={MID_VALUE} />,
  play: async ({ canvas }) => {
    await expect(MODELS[1501]!.name).toContain('longer')
    await openList(canvas)
    await nextFrames(5)
    const listbox = getListbox()
    await expect(listbox.getAttribute('data-oms-count')).toBe(String(MODEL_COUNT))
    await expect(options().length).toBeLessThan(400)
    await expect(activeOption().dataset.omsValue).toBe(MID_VALUE)
    await expect(fullyVisible(activeOption()), describe(activeOption())).toBe(true)
    const id = getInput().getAttribute('aria-activedescendant')!
    await expect(document.getElementById(id)).toBe(activeOption())
    // The next row is one ArrowDown away, and in view too.
    await press('ArrowDown')
    await expect(activeOption().dataset.omsValue).toBe(MODELS[1502]!.id)
    await expect(fullyVisible(activeOption()), describe(activeOption())).toBe(true)

    // After the user scrolls, a width change leaves the scroll alone: only a
    // scroll the list made itself is re-applied.
    listbox.scrollTop -= 5000
    await nextFrames()
    const scrolled = listbox.scrollTop
    screen.getByTestId('frame').style.width = `${WIDE}px`
    await waitFor(() =>
      expect(
        Math.abs(listbox.closest('.oms-popover-content')!.getBoundingClientRect().width - WIDE),
      ).toBeLessThan(1),
    )
    await nextFrames(5)
    await expect(listbox.scrollTop).toBe(scrolled)
  },
}
