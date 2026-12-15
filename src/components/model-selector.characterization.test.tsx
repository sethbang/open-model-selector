/**
 * Characterization tests: pin the current behaviour of the selector so
 * later changes show up in review. Tests tagged `[known bug]` assert the
 * current (buggy) behaviour; a fix flips the assertion so the change is
 * visible in review. No network: all fetches are mocks.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ModelSelector } from './model-selector'
import { defaultModelNormalizer } from '../utils/normalizers'
import type { AnyModel, TextModel } from '../types'
import openrouter from '../../test-fixtures/dataset/openrouter.json'

// Counts renders of the tooltip each row body creates; it only renders when the
// memoised row body does, so this reads row renders without wrapping the row.
const tooltipRenders = vi.hoisted(() => ({ count: 0 }))
vi.mock('./model-tooltip', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./model-tooltip')>()
  return {
    ...actual,
    ModelTooltip: (props: React.ComponentProps<typeof actual.ModelTooltip>) => {
      tooltipRenders.count++
      return <actual.ModelTooltip {...props} />
    },
  }
})

/** A favourite row's star, by its label (it names the model). */
const REMOVE_STAR = /^Remove .+ from favorites$/

// --- Fixtures ---

function textModel(id: string, name: string, extra: Partial<TextModel> = {}): TextModel {
  return {
    id,
    name,
    provider: 'acme',
    created: 1700000000,
    type: 'text',
    is_favorite: false,
    pricing: {},
    ...extra,
  }
}

function imageModel(id: string, name: string): AnyModel {
  return {
    id,
    name,
    provider: 'acme',
    created: 1700000000,
    type: 'image',
    is_favorite: false,
    pricing: {},
  } as unknown as AnyModel
}

// Deliberately NOT in name order, so name-sorting is observable.
const FIVE_MODELS: TextModel[] = [
  textModel('m-echo', 'Echo', { created: 1700000001 }),
  textModel('m-alpha', 'Alpha', { created: 1700000005 }),
  textModel('m-delta', 'Delta', { created: 1700000002 }),
  textModel('m-bravo', 'Bravo', { created: 1700000004 }),
  textModel('m-charlie', 'Charlie', { created: 1700000003 }),
]

/** 50 real OpenRouter models (a fixed window that includes the gpt-4o family). */
const OPENROUTER_50: AnyModel[] = (openrouter.data as Record<string, unknown>[])
  .slice(200, 250)
  .map((raw) => defaultModelNormalizer(raw))

const optionValues = () =>
  screen.getAllByRole('option').map((o) => o.getAttribute('data-oms-value'))

async function open(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('combobox'))
  await screen.findByPlaceholderText('Search models...')
}

describe('ModelSelector characterization', () => {
  beforeEach(() => {
    localStorage.clear()
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  describe('keyboard', () => {
    it('keyboard: ArrowDown×3 then Enter selects the 4th row (first row is pre-highlighted)', async () => {
      const onChange = vi.fn()
      const user = userEvent.setup()
      render(<ModelSelector models={FIVE_MODELS} showSystemDefault={false} onChange={onChange} />)
      await open(user)

      const sorted = [...FIVE_MODELS].sort((a, b) => a.name.localeCompare(b.name))
      expect(optionValues()).toEqual(sorted.map((m) => m.id))

      // With no value, the first row is active on open (see `opening with value set` below).
      expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true')

      await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}')

      expect(onChange).toHaveBeenCalledTimes(1)
      // cmdk pre-highlights the FIRST item on open, so three ArrowDowns land on the
      // 4th row (index 3), not the 3rd. Pinned as-is; with a value set the list opens on its row instead.
      expect(onChange.mock.calls[0][0]).toBe(sorted[3].id)
    })
  })

  describe('search', () => {
    it('search "gpt-4o" ranks openai/gpt-4o first', async () => {
      const user = userEvent.setup()
      render(<ModelSelector models={OPENROUTER_50} showSystemDefault={false} onChange={vi.fn()} />)
      await open(user)
      await user.type(screen.getByPlaceholderText('Search models...'), 'gpt-4o')

      expect(optionValues().slice(0, 5)).toMatchInlineSnapshot(`
        [
          "openai/gpt-4o",
          "openai/gpt-4o-2024-05-13",
          "openai/gpt-4o-2024-08-06",
          "openai/gpt-4o-2024-11-20",
          "openai/gpt-4o:batch",
        ]
      `)
    })

    it('search keeps the system-default row searchable and leaves list order for a blank search', async () => {
      const user = userEvent.setup()
      render(<ModelSelector models={FIVE_MODELS} onChange={vi.fn()} />)
      await open(user)
      const before = optionValues()
      const input = screen.getByPlaceholderText('Search models...')

      await user.type(input, '   ')
      expect(optionValues()).toEqual(before)

      await user.clear(input)
      await user.type(input, 'system')
      expect(optionValues()).toContain('system_default')
    })

    it('search matches on description text', async () => {
      const user = userEvent.setup()
      render(<ModelSelector models={OPENROUTER_50} showSystemDefault={false} onChange={vi.fn()} />)
      await open(user)

      const target = OPENROUTER_50.find((m) => m.id === 'openai/gpt-4o-2024-11-20')!
      // "readability" appears only in this model's description, not in any id/name/provider.
      expect(target.description).toMatch(/readability/i)
      expect(
        OPENROUTER_50.filter((m) =>
          `${m.id} ${m.name} ${m.provider} ${m.type}`.toLowerCase().includes('readability'),
        ),
      ).toHaveLength(0)

      await user.type(screen.getByPlaceholderText('Search models...'), 'readability')

      expect(optionValues()).toContain(target.id)
    })
  })

  describe('favorites', () => {
    it('favorites: toggling off removes id from localStorage', async () => {
      localStorage.setItem('open-model-selector-favorites', JSON.stringify(['m-alpha', 'm-bravo']))
      const user = userEvent.setup()
      render(<ModelSelector models={FIVE_MODELS} onChange={vi.fn()} />)
      await open(user)

      const alphaRow = screen
        .getAllByRole('option')
        .find((o) => o.getAttribute('data-oms-value') === 'm-alpha')!
      await user.click(within(alphaRow).getByRole('button', { name: REMOVE_STAR }))

      expect(JSON.parse(localStorage.getItem('open-model-selector-favorites')!)).toEqual([
        'm-bravo',
      ])
    })

    it("favorites: changing storageKey loads the new key's list", async () => {
      localStorage.setItem('fav-a', JSON.stringify(['m-alpha']))
      localStorage.setItem('fav-b', JSON.stringify(['m-echo']))
      const user = userEvent.setup()
      const { rerender } = render(
        <ModelSelector models={FIVE_MODELS} storageKey="fav-a" onChange={vi.fn()} />,
      )
      await open(user)
      expect(screen.getAllByRole('button', { name: REMOVE_STAR })).toHaveLength(1)
      const favRow = () =>
        screen.getAllByRole('option').find((o) => within(o).queryByLabelText(REMOVE_STAR))
      expect(favRow()?.getAttribute('data-oms-value')).toBe('m-alpha')

      rerender(<ModelSelector models={FIVE_MODELS} storageKey="fav-b" onChange={vi.fn()} />)

      await waitFor(() => expect(favRow()?.getAttribute('data-oms-value')).toBe('m-echo'))
      expect(screen.getAllByRole('button', { name: REMOVE_STAR })).toHaveLength(1)
    })
  })

  describe('type routing', () => {
    it('type="image" filters a static models list to image models', async () => {
      const user = userEvent.setup()
      render(
        <ModelSelector
          type="image"
          models={[...FIVE_MODELS, imageModel('m-pic', 'Pic')]}
          showSystemDefault={false}
          onChange={vi.fn()}
        />,
      )
      await open(user)

      expect(optionValues()).toEqual(['m-pic'])
      expect(screen.queryByRole('button', { name: /^Filter:/ })).not.toBeInTheDocument()
    })

    it('custom type from normalizer: row renders with raw type badge and appears in the filter menu', async () => {
      const fetcher = vi.fn(async () => {
        return new Response(
          JSON.stringify({
            data: [
              { id: 'txt-1', kind: 'text' },
              { id: 'img-1', kind: 'image' },
              { id: 'hologram-1', kind: 'hologram' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      })
      const normalizer = (raw: Record<string, unknown>) =>
        ({
          id: raw.id as string,
          name: raw.id as string,
          provider: 'acme',
          created: 1700000000,
          type: raw.kind as string,
          pricing: {},
          is_favorite: false,
        }) as unknown as AnyModel

      const user = userEvent.setup()
      render(
        <ModelSelector
          baseUrl="https://api.example.com/v1"
          fetcher={fetcher}
          normalizer={normalizer}
          showSystemDefault={false}
          onChange={vi.fn()}
        />,
      )
      await open(user)
      await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3))

      const row = screen
        .getAllByRole('option')
        .find((o) => o.getAttribute('data-oms-value') === 'hologram-1')!
      // The badge's first text node: a spoken separator follows it.
      expect(row.querySelector('.oms-badge-type')?.firstChild?.textContent).toBe('hologram')

      await user.click(screen.getByRole('button', { name: 'Filter: All types' }))
      const menu = screen.getByRole('menu', { name: 'Filter models by type' })
      expect(
        within(menu)
          .getAllByRole('menuitemradio')
          .map((i) => i.textContent),
      ).toEqual(['All types', 'Text', 'Image', 'hologram'])
    })
  })

  describe('sort / selection', () => {
    it('onSortChange without sortOrder: clicking sort changes order and fires the callback', async () => {
      const onSortChange = vi.fn()
      const user = userEvent.setup()
      render(
        <ModelSelector
          models={[
            textModel('m-alpha', 'Alpha', { created: 1 }),
            textModel('m-bravo', 'Bravo', { created: 2 }),
          ]}
          showSystemDefault={false}
          onSortChange={onSortChange}
          onChange={vi.fn()}
        />,
      )
      await open(user)
      const before = optionValues()
      expect(before).toEqual(['m-alpha', 'm-bravo'])

      await user.click(screen.getByRole('button', { name: 'Sort: name (A–Z)' }))

      expect(onSortChange).toHaveBeenCalledWith('created')
      expect(optionValues()).toEqual(['m-bravo', 'm-alpha'])
      expect(screen.getByRole('button', { name: 'Sort: newest first' })).toBeInTheDocument()
    })

    it('opening with value set makes that option active (aria-selected)', async () => {
      const user = userEvent.setup()
      render(
        <ModelSelector
          models={FIVE_MODELS}
          value="m-delta"
          showSystemDefault={false}
          onChange={vi.fn()}
        />,
      )
      await open(user)

      const byValue = (v: string) =>
        screen.getAllByRole('option').find((o) => o.getAttribute('data-oms-value') === v)!
      // Fixed in 0.6.0: the list opens on the current value, not the first row
      // (0.5.0 and cmdk highlighted the first row).
      expect(byValue('m-delta')).toHaveAttribute('aria-selected', 'true')
      expect(byValue('m-alpha')).toHaveAttribute('aria-selected', 'false')
    })
  })

  describe('loading', () => {
    it('loading state: shows role="status" spinner while fetch is pending', async () => {
      const fetcher = vi.fn(() => new Promise<Response>(() => {}))
      const user = userEvent.setup()
      render(
        <ModelSelector baseUrl="https://api.example.com/v1" fetcher={fetcher} onChange={vi.fn()} />,
      )
      await open(user)

      const loading = screen
        .getAllByRole('status')
        .find((el) => el.classList.contains('oms-loading-state'))!
      expect(loading).toBeDefined()
      expect(loading).toHaveAttribute('aria-live', 'polite')
      expect(loading.textContent?.trim()).toBe('Loading...')
      expect(loading.querySelector('svg.oms-spin')).not.toBeNull()
      expect(fetcher).toHaveBeenCalledTimes(1)
    })
  })

  describe('row renders', () => {
    it('re-rendering the parent with new inline onChange/onToggleFavorite does not re-render rows', async () => {
      const user = userEvent.setup()
      const { rerender } = render(
        <ModelSelector
          models={FIVE_MODELS}
          onChange={() => {}}
          onToggleFavorite={() => {}}
          sortOrder="name"
          onSortChange={() => {}}
          onTypeFilterChange={() => {}}
        />,
      )
      await open(user)
      expect(screen.getAllByRole('option').length).toBeGreaterThan(FIVE_MODELS.length - 1)

      tooltipRenders.count = 0
      rerender(
        <ModelSelector
          models={FIVE_MODELS}
          onChange={() => {}}
          onToggleFavorite={() => {}}
          sortOrder="name"
          onSortChange={() => {}}
          onTypeFilterChange={() => {}}
        />,
      )
      expect(tooltipRenders.count).toBe(0)
    })

    it('calls the latest consumer callbacks after a re-render', async () => {
      const first = vi.fn()
      const second = vi.fn()
      const user = userEvent.setup()
      const { rerender } = render(<ModelSelector models={FIVE_MODELS} onChange={first} />)
      rerender(<ModelSelector models={FIVE_MODELS} onChange={second} />)
      await open(user)
      await user.click(screen.getByText('Alpha'))
      expect(first).not.toHaveBeenCalled()
      expect(second).toHaveBeenCalledWith('m-alpha', expect.objectContaining({ id: 'm-alpha' }))
    })
  })
})
