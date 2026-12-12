/**
 * The windowed list under React StrictMode (double render, double effects):
 * opening a 3000-row list and pressing End must settle, not loop. Its own file
 * because it counts ModelList renders through a module mock.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { ModelSelector } from './model-selector'
import type { TextModel } from '../types'

const listRenders = vi.hoisted(() => ({ count: 0 }))
vi.mock('./model-list', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./model-list')>()
  return {
    ...actual,
    ModelList: (props: React.ComponentProps<typeof actual.ModelList>) => {
      listRenders.count++
      return actual.ModelList(props)
    },
  }
})

const MODELS: TextModel[] = Array.from({ length: 3000 }, (_, i) => ({
  id: `w${String(i + 1).padStart(4, '0')}`,
  name: `Window Model ${String(i + 1).padStart(4, '0')}`,
  provider: 'acme',
  created: 1700000000 - i,
  type: 'text',
  is_favorite: false,
  pricing: {},
}))

describe('windowed list under StrictMode', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('does not loop under StrictMode', async () => {
    // jsdom has no layout: a 320px viewport and 31px rows.
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(320)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(31)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      height: 31,
    } as DOMRect)
    const user = userEvent.setup()
    render(
      <StrictMode>
        <ModelSelector models={MODELS} onChange={vi.fn()} />
      </StrictMode>,
    )
    listRenders.count = 0
    await user.click(screen.getByRole('combobox'))
    const input = await screen.findByRole('combobox', { name: 'Search models' })
    fireEvent.keyDown(input, { key: 'End' })
    const active = screen
      .getByRole('listbox')
      .querySelector('[role="option"][aria-selected="true"]')
    expect(active?.getAttribute('data-oms-value')).toBe('w3000')
    expect(listRenders.count).toBeGreaterThan(0)
    expect(listRenders.count).toBeLessThan(20)
  }, 30_000)
})
