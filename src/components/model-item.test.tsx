import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ModelItem, areModelItemPropsEqual } from './model-item'
import { normalizeImageModel } from '../utils/normalizers'
import type {
  TextModel,
  ImageModel,
  VideoModel,
  InpaintModel,
  TtsModel,
  AsrModel,
  UpscaleModel,
  RerankModel,
} from '../types'

// --- Test Fixtures ---

const baseFields = {
  provider: 'test-provider',
  created: 1700000000,
  description: 'Test model',
  is_favorite: false,
} as const

const textModel: TextModel = {
  ...baseFields,
  id: 'text-model',
  name: 'Text Model',
  type: 'text',
  context_length: 128000,
  pricing: { prompt: 0.00003, completion: 0.00006 },
}

const imageModel: ImageModel = {
  ...baseFields,
  id: 'image-model',
  name: 'Image Model',
  type: 'image',
  pricing: { generation: 0.04 },
}

const videoModel: VideoModel = {
  ...baseFields,
  id: 'video-model',
  name: 'Video Model',
  type: 'video',
  constraints: {
    durations: ['5', '10', '30'],
    audio: true,
  },
}

const inpaintModel: InpaintModel = {
  ...baseFields,
  id: 'inpaint-model',
  name: 'Inpaint Model',
  type: 'inpaint',
  pricing: { generation: 0.08 },
}

const ttsModel: TtsModel = {
  ...baseFields,
  id: 'tts-model',
  name: 'TTS Model',
  type: 'tts',
  pricing: { input: 0.00001 },
  voices: ['alloy', 'echo', 'fable'],
}

const asrModel: AsrModel = {
  ...baseFields,
  id: 'asr-model',
  name: 'ASR Model',
  type: 'asr',
  pricing: { per_audio_second: 0.006 },
}

const upscaleModel: UpscaleModel = {
  ...baseFields,
  id: 'upscale-model',
  name: 'Upscale Model',
  type: 'upscale',
  pricing: { generation: 0.18 },
}

// --- Helpers ---

const defaultProps = {
  optionId: 'list-o1',
  posinset: 1,
  setsize: 1,
  isActive: false,
  isSelected: false,
  deprecatedPast: false,
  onSelect: vi.fn(),
  onActivate: vi.fn(),
  onToggleFavorite: vi.fn(),
}

/** Renders ModelItem (a `role="option"` row) inside a listbox. */
function renderModelItem(props: Parameters<typeof ModelItem>[0]) {
  return render(
    <div role="listbox">
      <ModelItem {...props} />
    </div>,
  )
}

// --- Tests ---

describe('ModelItem', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  // ─── renderInlineMeta ────────────────────────────────────────────────

  describe('renderInlineMeta', () => {
    it('renders provider for every model type', () => {
      renderModelItem({ ...defaultProps, model: imageModel })
      expect(screen.getByText('test-provider')).toBeInTheDocument()
    })

    it('a row with an empty provider and a context length starts with the context', () => {
      const { container } = renderModelItem({
        ...defaultProps,
        model: { ...textModel, provider: '' },
      })
      const meta = container.querySelector('.oms-item-meta')!
      expect(meta.firstElementChild).not.toHaveClass('oms-item-meta-separator')
      expect(meta.firstElementChild).toHaveTextContent('128k')
      expect(meta.querySelectorAll('.oms-item-meta-separator')).toHaveLength(0)
    })

    it('a row with an empty provider and no other details has no meta line', () => {
      const { container } = renderModelItem({
        ...defaultProps,
        model: { ...imageModel, provider: '', pricing: {} },
      })
      expect(container.querySelector('.oms-item-meta')).toBeNull()
    })

    it('rerank row shows the same context length and provider as the equivalent text model', () => {
      const rerankModel: RerankModel = { ...textModel, id: 'rerank-model', type: 'rerank' }
      const { container: textContainer } = renderModelItem({ ...defaultProps, model: textModel })
      const textMeta = textContainer.querySelector('.oms-item-meta')?.textContent
      cleanup()
      const { container } = renderModelItem({ ...defaultProps, model: rerankModel })
      const meta = container.querySelector('.oms-item-meta')?.textContent
      expect(meta).toBeTruthy()
      expect(meta).toBe(textMeta)
      expect(meta).toContain('128k')
    })

    it('a row with string image prices renders', () => {
      const model = normalizeImageModel({
        id: 'acme-image',
        type: 'image',
        model_spec: {
          pricing: {
            generation: { usd: '0.04' },
            upscale: { '2x': { usd: '0.02' } },
            resolutions: { '1K': { usd: '0.18' } },
          },
        },
      })
      expect(() => renderModelItem({ ...defaultProps, model })).not.toThrow()
      expect(screen.getByText('$0.04')).toBeInTheDocument()
    })

    it('renders pricing for image models', () => {
      renderModelItem({ ...defaultProps, model: imageModel })
      // formatFlatPrice(0.04) → "$0.04"
      expect(screen.getByText('$0.04')).toBeInTheDocument()
    })

    it('renders duration and audio badge for video models', () => {
      renderModelItem({ ...defaultProps, model: videoModel })
      // formatDuration(['5','10','30']) → "5s – 30s"
      expect(screen.getByText('5s – 30s')).toBeInTheDocument()
    })

    it('renders pricing for inpaint models', () => {
      renderModelItem({ ...defaultProps, model: inpaintModel })
      // formatFlatPrice(0.08) → "$0.08"
      expect(screen.getByText('$0.08')).toBeInTheDocument()
    })

    it('renders voice count for tts models', () => {
      renderModelItem({ ...defaultProps, model: ttsModel })
      expect(screen.getByText('3 voices')).toBeInTheDocument()
    })

    it('renders per-second audio pricing for asr models', () => {
      renderModelItem({ ...defaultProps, model: asrModel })
      // formatAudioPrice(0.006) → "$0.0060 / sec"
      expect(screen.getByText('$0.0060 / sec')).toBeInTheDocument()
    })

    it('renders pricing for upscale models', () => {
      renderModelItem({ ...defaultProps, model: upscaleModel })
      // formatFlatPrice(0.18) → "$0.18"
      expect(screen.getByText('$0.18')).toBeInTheDocument()
    })

    it('renders context length for text models', () => {
      renderModelItem({ ...defaultProps, model: textModel })
      // formatContextLength(128000) → "128k"
      expect(screen.getByText('128k')).toBeInTheDocument()
    })

    it('renders context length for image and tts models that have one', () => {
      renderModelItem({ ...defaultProps, model: { ...imageModel, context_length: 32768 } })
      expect(screen.getByText('33k')).toBeInTheDocument()
      cleanup()
      renderModelItem({ ...defaultProps, model: { ...ttsModel, context_length: 4000 } })
      expect(screen.getByText('4k')).toBeInTheDocument()
    })

    it('renders type badge for non-text models', () => {
      renderModelItem({ ...defaultProps, model: imageModel })
      expect(screen.getByText('image')).toBeInTheDocument()
    })

    it('does NOT render type badge for text models', () => {
      renderModelItem({ ...defaultProps, model: textModel })
      expect(screen.queryByText('text')).not.toBeInTheDocument()
    })

    it('renders no pricing when image model has no generation price', () => {
      const noPriceImage: ImageModel = {
        ...imageModel,
        pricing: {},
      }
      renderModelItem({ ...defaultProps, model: noPriceImage })
      expect(screen.getByText('test-provider')).toBeInTheDocument()
      expect(screen.queryByText('$')).not.toBeInTheDocument()
    })

    it('renders no duration when video model has no constraints', () => {
      const noConstraintVideo: VideoModel = {
        ...videoModel,
        constraints: undefined,
      }
      renderModelItem({ ...defaultProps, model: noConstraintVideo })
      expect(screen.getByText('test-provider')).toBeInTheDocument()
    })

    it('renders no voices when tts model has empty voices array', () => {
      const noVoicesTts: TtsModel = {
        ...ttsModel,
        voices: [],
      }
      renderModelItem({ ...defaultProps, model: noVoicesTts })
      expect(screen.getByText('test-provider')).toBeInTheDocument()
      expect(screen.queryByText(/voices/)).not.toBeInTheDocument()
    })
  })

  // ─── text alternatives ───────────────────────────────────────────────

  describe('text alternatives', () => {
    const capableModel: TextModel = {
      ...textModel,
      capabilities: { supportsVision: true, supportsReasoning: true, optimizedForCode: true },
    }

    it('capability pills carry visually hidden names', () => {
      renderModelItem({ ...defaultProps, model: capableModel })
      for (const name of ['Vision', 'Reasoning', 'Code']) {
        expect(screen.getByText(name)).toHaveClass('oms-sr-only')
      }
    })

    it('the video audio pill carries a visually hidden name', () => {
      renderModelItem({ ...defaultProps, model: videoModel })
      expect(screen.getByText('Audio')).toHaveClass('oms-sr-only')
    })

    it("the option's accessible name includes its capabilities", () => {
      renderModelItem({ ...defaultProps, model: capableModel })
      expect(screen.getByRole('option', { name: /Vision/ })).toBeInTheDocument()
    })

    it('a past deprecation badge reads "Deprecated"; a future one reads "Deprecating 2101-01-01"', () => {
      renderModelItem({
        ...defaultProps,
        deprecatedPast: true,
        model: { ...textModel, deprecation: { date: '2020-01-01' } },
      })
      expect(screen.getByText('Deprecated')).toHaveClass('oms-sr-only')
      cleanup()
      renderModelItem({
        ...defaultProps,
        model: { ...textModel, deprecation: { date: '2101-01-01' } },
      })
      expect(screen.getByText('Deprecating 2101-01-01')).toHaveClass('oms-sr-only')
    })
  })

  // ─── Spoken separators ───────────────────────────────────────────────

  describe('spoken separators', () => {
    /**
     * The text a screen reader reads under `root`, in order: the parts (text
     * outside `.oms-sep`, adjacent text nodes of one element counting as one
     * part) and the separator text after each. aria-hidden text is skipped.
     * jsdom has no layout, so this reads the DOM; the browsers' names are
     * pinned by perf:correctness.
     */
    function spokenParts(root: Element) {
      const parts: { text: string; sep: string; parent: Element }[] = []
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement!
        const text = n.textContent ?? ''
        const last = parts[parts.length - 1]
        if (el.closest('[aria-hidden="true"]')) continue
        if (el.closest('.oms-sep')) {
          if (last) last.sep += text
        } else if (text.trim()) {
          if (last && last.parent === el && !last.sep) last.text += text
          else parts.push({ text, sep: '', parent: el })
        }
      }
      return parts
    }

    /**
     * Every two adjacent parts have separator text between them (a grid label's
     * colon separates it from its value), and none reads " ,".
     */
    function expectSeparated(root: Element, { trailing = false } = {}) {
      const parts = spokenParts(root)
      expect(parts.length).toBeGreaterThan(0)
      const unseparated = parts.slice(0, -1).filter((p) => !p.sep && !p.text.endsWith(':'))
      expect(unseparated.map((p) => p.text)).toEqual([])
      if (!trailing) expect(parts[parts.length - 1]!.sep).toBe('')
      const spoken = parts.map((p) => p.text + p.sep).join('')
      expect(spoken).not.toContain(' ,')
      return parts.map((p) => p.text.trim())
    }

    const label = () => document.getElementById(`${defaultProps.optionId}-l`)!

    it('rich and current: name, current, provider, context and each pill are separated', () => {
      renderModelItem({
        ...defaultProps,
        isSelected: true,
        model: {
          ...textModel,
          name: 'Rich Model',
          provider: 'anthropic',
          context_length: 200000,
          capabilities: { supportsVision: true, optimizedForCode: true },
        },
      })
      expect(expectSeparated(label())).toEqual([
        'Rich Model',
        'current',
        'anthropic',
        '200k',
        'Vision',
        'Code',
      ])
      expect(screen.getByRole('option')).not.toHaveAccessibleName(/ ,/)
    })

    it('type-badged: the type badge is separated from the name and the meta', () => {
      renderModelItem({
        ...defaultProps,
        model: { ...imageModel, name: 'Flux Pro', provider: 'bfl' },
      })
      expect(expectSeparated(label())).toEqual(['Flux Pro', 'image', 'bfl', '$0.04'])
    })

    it('deprecated: the state word is separated from the name and the provider', () => {
      renderModelItem({
        ...defaultProps,
        deprecatedPast: true,
        model: {
          ...textModel,
          name: 'Deprecated Model',
          provider: 'acme',
          context_length: 32000,
          deprecation: { date: '2020-01-01' },
        },
      })
      expect(expectSeparated(label())).toEqual(['Deprecated Model', 'Deprecated', 'acme', '32k'])
    })

    it('bare: the name alone, with no separator', () => {
      renderModelItem({
        ...defaultProps,
        model: { ...textModel, name: 'Bare Model', provider: '', context_length: undefined },
      })
      expect(expectSeparated(label())).toEqual(['Bare Model'])
      expect(screen.getByRole('option')).toHaveAccessibleName('Bare Model')
    })

    it('the keyboard tooltip separates each label, value and section, without the name', async () => {
      vi.useFakeTimers()
      try {
        const specimens: Parameters<typeof ModelItem>[0]['model'][] = [
          {
            ...textModel,
            name: 'Rich Model',
            description: 'A rich model.',
            privacy: 'private',
            betaModel: true,
            deprecation: { date: '2020-01-01' },
            capabilities: {
              supportsVision: true,
              supportsReasoning: true,
              optimizedForCode: true,
              supportsFunctionCalling: true,
            },
            pricing: { prompt: 0.0000025, completion: 0.00001, cache_input: 0.000001 },
          },
          {
            ...imageModel,
            offline: true,
            supportsWebSearch: true,
            pricing: { generation: 0.04, upscale_2x: 0.02 },
            constraints: { steps: { max: 50, default: 25 }, aspectRatios: ['1:1', '16:9'] },
          },
          {
            ...videoModel,
            constraints: { durations: ['5', '10'], resolutions: ['720p'], audio: true },
            model_sets: ['fast', 'pro'],
          },
          { ...ttsModel, context_length: 4000 },
        ]
        for (const model of specimens) {
          renderModelItem({ ...defaultProps, isActive: true, keyboardOpen: 1, model })
          await act(async () => {
            vi.advanceTimersByTime(600)
          })
          const tooltip = screen.getByRole('tooltip')
          expect(screen.getByRole('option')).toHaveAttribute('aria-describedby', tooltip.id)
          const parts = expectSeparated(tooltip, { trailing: true })
          expect(parts).not.toContain(model.name)
          expect(screen.getByRole('option')).not.toHaveAccessibleDescription(/ ,|^\s*$/)
          cleanup()
        }
      } finally {
        vi.useRealTimers()
      }
    })
  })

  // ─── Deprecation clock ───────────────────────────────────────────────

  describe('deprecation clock', () => {
    it("row and tooltip follow the selector's clock", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      try {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
        // The date is in the future of the real clock; the flag says it is past.
        renderModelItem({
          ...defaultProps,
          deprecatedPast: true,
          model: { ...textModel, deprecation: { date: '2101-01-01' } },
        })
        const option = screen.getByRole('option')
        expect(option).toHaveClass('oms-deprecated')
        expect(option).not.toHaveClass('oms-deprecating')
        expect(screen.getByText('Deprecated')).toHaveClass('oms-sr-only')

        await user.hover(screen.getByText('Text Model'))
        vi.advanceTimersByTime(300)
        const tooltip = await screen.findByRole('tooltip')
        expect(tooltip).toHaveTextContent('Deprecated 2101-01-01')
        expect(tooltip).not.toHaveTextContent('Deprecating')
      } finally {
        vi.useRealTimers()
      }
    })

    it('a row flagged not past shows "Deprecating" even when the date is in the past', () => {
      renderModelItem({
        ...defaultProps,
        deprecatedPast: false,
        model: { ...textModel, deprecation: { date: '2020-01-01' } },
      })
      expect(screen.getByRole('option')).toHaveClass('oms-deprecating')
      expect(screen.getByText('Deprecating 2020-01-01')).toHaveClass('oms-sr-only')
    })

    it('the screen-reader text shows only the date of an ISO timestamp', () => {
      renderModelItem({
        ...defaultProps,
        model: { ...textModel, deprecation: { date: '2101-01-01T00:00:00.000Z' } },
      })
      expect(screen.getByText('Deprecating 2101-01-01')).toHaveClass('oms-sr-only')
    })

    it('ignores the flag on a row without a deprecation date', () => {
      renderModelItem({ ...defaultProps, deprecatedPast: true, model: textModel })
      const option = screen.getByRole('option')
      expect(option).not.toHaveClass('oms-deprecated')
      expect(option).not.toHaveClass('oms-deprecating')
    })
  })

  // ─── areModelItemPropsEqual ──────────────────────────────────────────

  describe('areModelItemPropsEqual', () => {
    const onSelect = vi.fn()
    const onActivate = vi.fn()
    const onToggleFavorite = vi.fn()

    const baseProps = {
      model: textModel,
      optionId: 'list-o1',
      posinset: 1,
      setsize: 1,
      isActive: false,
      isSelected: false,
      deprecatedPast: false,
      onSelect,
      onActivate,
      onToggleFavorite,
    }

    it('returns true when all props are identical', () => {
      expect(areModelItemPropsEqual(baseProps, baseProps)).toBe(true)
    })

    it('returns true when model is same reference (fast path)', () => {
      const prev = { ...baseProps }
      const next = { ...baseProps } // same model reference
      expect(areModelItemPropsEqual(prev, next)).toBe(true)
    })

    it('returns false when isSelected differs', () => {
      const next = { ...baseProps, isSelected: true }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(false)
    })

    it('returns false when deprecatedPast differs, even for the same model object', () => {
      const next = { ...baseProps, deprecatedPast: true }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(false)
    })

    it('returns false when aria-posinset or aria-setsize differs', () => {
      expect(areModelItemPropsEqual(baseProps, { ...baseProps, posinset: 2 })).toBe(false)
      expect(areModelItemPropsEqual(baseProps, { ...baseProps, setsize: 2 })).toBe(false)
    })

    it('returns false when onSelect differs', () => {
      const next = { ...baseProps, onSelect: vi.fn() }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(false)
    })

    it('returns false when isActive, optionId or onActivate differs', () => {
      expect(areModelItemPropsEqual(baseProps, { ...baseProps, isActive: true })).toBe(false)
      expect(areModelItemPropsEqual(baseProps, { ...baseProps, optionId: 'list-o2' })).toBe(false)
      expect(areModelItemPropsEqual(baseProps, { ...baseProps, onActivate: vi.fn() })).toBe(false)
    })

    const propsWith = (extra: Record<string, unknown>) => ({
      ...baseProps,
      model: { ...textModel, ...extra } as unknown as TextModel,
    })

    it('a new Map field compares unequal', () => {
      expect(
        areModelItemPropsEqual(
          propsWith({ extra: new Map([['a', 1]]) }),
          propsWith({ extra: new Map([['a', 1]]) }),
        ),
      ).toBe(false)
    })

    it('a new Set field compares unequal', () => {
      expect(
        areModelItemPropsEqual(
          propsWith({ extra: new Set([1]) }),
          propsWith({ extra: new Set([1]) }),
        ),
      ).toBe(false)
    })

    it('a new class instance compares unequal', () => {
      class Box {
        v = 1
      }
      expect(
        areModelItemPropsEqual(propsWith({ extra: new Box() }), propsWith({ extra: new Box() })),
      ).toBe(false)
    })

    it('a null-prototype object compares by value', () => {
      const make = (v: number) => Object.assign(Object.create(null), { a: v })
      expect(
        areModelItemPropsEqual(propsWith({ extra: make(1) }), propsWith({ extra: make(1) })),
      ).toBe(true)
      expect(
        areModelItemPropsEqual(propsWith({ extra: make(1) }), propsWith({ extra: make(2) })),
      ).toBe(false)
    })

    it('a deep-equal plain object still compares equal', () => {
      expect(
        areModelItemPropsEqual(
          propsWith({ extra: { a: [1, { b: 2 }] } }),
          propsWith({ extra: { a: [1, { b: 2 }] } }),
        ),
      ).toBe(true)
    })

    it.each([
      ['capabilities', { supportsVision: false }, { supportsVision: true }],
      ['constraints', { temperature: { default: 1 } }, { temperature: { default: 2 } }],
      ['voices', ['a'], ['a', 'b']],
      ['privacy', 'private', 'anonymized'],
      ['betaModel', false, true],
      ['offline', false, true],
    ])('re-renders when a displayed field other than price changes: %s', (field, a, b) => {
      expect(areModelItemPropsEqual(propsWith({ [field]: a }), propsWith({ [field]: b }))).toBe(
        false,
      )
    })

    it('an identical spread copy is equal', () => {
      const extra = { capabilities: { supportsVision: true }, voices: ['a'], offline: false }
      expect(areModelItemPropsEqual(propsWith(extra), propsWith(extra))).toBe(true)
    })

    it('a model with a cyclic or function-valued extra field does not throw', () => {
      const cyclic: Record<string, unknown> = { a: 1 }
      cyclic.self = cyclic
      const extra = { raw: cyclic, hook: () => 1, missing: undefined }
      const a = propsWith(extra)
      const b = { ...a, model: { ...a.model } }
      expect(() => areModelItemPropsEqual(a, b)).not.toThrow()
      expect(areModelItemPropsEqual(a, b)).toBe(true)
    })

    it('models with the same number of keys but different keys are not equal', () => {
      const a = propsWith({ k: undefined })
      const b = {
        ...baseProps,
        model: { ...baseProps.model, id: undefined, j: 5 } as unknown as TextModel,
      }
      const x = { ...a, model: { x: 1, k: undefined } as unknown as TextModel }
      const y = { ...a, model: { x: 1, j: 5 } as unknown as TextModel }
      expect(areModelItemPropsEqual(x, y)).toBe(false)
      expect(areModelItemPropsEqual(a, b)).toBe(false)
    })

    it('a deep copy with new nested references is equal', () => {
      const a = propsWith({ capabilities: { supportsVision: true }, voices: ['a'] })
      const b = { ...a, model: structuredClone(a.model) }
      expect(areModelItemPropsEqual(a, b)).toBe(true)
    })

    it('two separate cyclic objects compare unequal without throwing', () => {
      const make = () => {
        const c: Record<string, unknown> = { a: 1 }
        c.self = c
        return c
      }
      const a = propsWith({ raw: make() })
      const b = propsWith({ raw: make() })
      expect(() => areModelItemPropsEqual(a, b)).not.toThrow()
      expect(areModelItemPropsEqual(a, b)).toBe(false)
    })

    it('renders an option with its id, state and styling hooks', () => {
      renderModelItem({ ...defaultProps, model: textModel, isActive: true })
      const option = screen.getByRole('option')
      expect(option).toHaveAttribute('id', 'list-o1')
      expect(option).toHaveAttribute('aria-selected', 'true')
      expect(option).toHaveAttribute('data-oms-item', '')
      expect(option).toHaveAttribute('data-oms-value', 'text-model')
      expect(option).toHaveAttribute('data-selected', 'true')
    })

    it('pointer move activates the row and a click selects it', async () => {
      const onActivate = vi.fn()
      const onSelect = vi.fn()
      const user = userEvent.setup()
      renderModelItem({ ...defaultProps, model: textModel, onActivate, onSelect })
      await user.click(screen.getByRole('option'))
      expect(onActivate).toHaveBeenCalledWith('text-model')
      expect(onSelect).toHaveBeenCalledWith('text-model')
    })

    it('returns false when onToggleFavorite differs', () => {
      const next = { ...baseProps, onToggleFavorite: vi.fn() }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(false)
    })

    it('returns false when model reference changes and is_favorite differs', () => {
      const next = {
        ...baseProps,
        model: { ...textModel, is_favorite: true },
      }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(false)
    })

    it('returns false when model reference changes and context_length differs', () => {
      const next = { ...baseProps, model: { ...textModel, context_length: 64000 } }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(false)
      const image = { ...baseProps, model: { ...imageModel, context_length: 1000 } }
      const imageNext = { ...baseProps, model: { ...imageModel, context_length: 2000 } }
      expect(areModelItemPropsEqual(image, imageNext)).toBe(false)
    })

    it('rerendering with only context_length changed updates the row', () => {
      const { rerender } = renderModelItem({ ...defaultProps, model: textModel })
      expect(screen.getByText('128k')).toBeInTheDocument()
      rerender(
        <div role="listbox">
          <ModelItem {...defaultProps} model={{ ...textModel, context_length: 64000 }} />
        </div>,
      )
      expect(screen.getByText('64k')).toBeInTheDocument()
    })

    it('areModelItemPropsEqual is false when pricing changes', () => {
      const prev = { ...baseProps, model: { ...textModel, pricing: { ...textModel.pricing } } }
      const next = {
        ...baseProps,
        model: { ...textModel, pricing: { ...textModel.pricing, prompt: 0.00009 } },
      }
      expect(areModelItemPropsEqual(prev, next)).toBe(false)
      // Equal pricing in a new object still skips the render.
      const same = { ...baseProps, model: { ...textModel, pricing: { ...textModel.pricing } } }
      expect(areModelItemPropsEqual(prev, same)).toBe(true)
    })

    it('returns true for a new model object without pricing (video)', () => {
      const prev = { ...baseProps, model: { ...videoModel } }
      const next = { ...baseProps, model: { ...videoModel } }
      expect(areModelItemPropsEqual(prev, next)).toBe(true)
    })

    it('returns false when pricing goes from undefined to defined', () => {
      const { pricing: _pricing, ...unpriced } = textModel
      const prev = { ...baseProps, model: unpriced as TextModel }
      const next = { ...baseProps, model: { ...textModel } }
      expect(areModelItemPropsEqual(prev, next)).toBe(false)
      expect(areModelItemPropsEqual(next, prev)).toBe(false)
    })

    it('returns false when model reference changes and id differs', () => {
      const next = {
        ...baseProps,
        model: { ...textModel, id: 'different-id' },
      }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(false)
    })

    it('returns false when model reference changes and name differs', () => {
      const next = {
        ...baseProps,
        model: { ...textModel, name: 'Different Name' },
      }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(false)
    })

    it('returns false when model reference changes and provider differs', () => {
      const next = {
        ...baseProps,
        model: { ...textModel, provider: 'other-provider' },
      }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(false)
    })

    it('returns false when model reference changes and type differs', () => {
      const next = {
        ...baseProps,
        model: { ...imageModel, context_length: 0 } as unknown as typeof textModel,
      }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(false)
    })

    it('returns false when model reference changes and description differs', () => {
      const next = {
        ...baseProps,
        model: { ...textModel, description: 'changed desc' },
      }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(false)
    })

    it('returns false when model reference changes and deprecation date differs', () => {
      const next = {
        ...baseProps,
        model: { ...textModel, deprecation: { date: '2025-01-01' } },
      }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(false)
    })

    it('returns true when model reference changes but all compared fields match', () => {
      // Spread creates a new reference, but all field values are identical
      const next = {
        ...baseProps,
        model: { ...textModel },
      }
      expect(areModelItemPropsEqual(baseProps, next)).toBe(true)
    })
  })

  // ─── Star button keyboard interaction ────────────────────────────────

  describe('star button keyboard interaction', () => {
    it('the unfavourited star has no inline opacity', () => {
      renderModelItem({ ...defaultProps, model: { ...textModel, is_favorite: false } })
      const icon = screen.getByLabelText(`Add ${textModel.name} to favorites`).querySelector('svg')
      expect(icon).not.toBeNull()
      expect(icon).toHaveClass('oms-muted')
      expect(icon!.style.opacity).toBe('')
      expect(icon!.getAttribute('style') ?? '').not.toContain('opacity')
    })

    it('calls onToggleFavorite on click', async () => {
      const onToggleFavorite = vi.fn()
      const user = userEvent.setup()
      renderModelItem({
        ...defaultProps,
        model: textModel,
        onToggleFavorite,
      })

      const starBtn = screen.getByLabelText(`Add ${textModel.name} to favorites`)
      await user.click(starBtn)
      expect(onToggleFavorite).toHaveBeenCalledWith('text-model')
    })

    it('stops propagation on Enter keydown on star button', async () => {
      const onToggleFavorite = vi.fn()
      const user = userEvent.setup()
      renderModelItem({
        ...defaultProps,
        model: textModel,
        onToggleFavorite,
      })

      const starBtn = screen.getByLabelText(`Add ${textModel.name} to favorites`)
      // Focus the button and press Enter
      starBtn.focus()
      await user.keyboard('{Enter}')
      // The keydown handler calls stopPropagation, which keeps the key from
      // the list's handler. We verify the button received
      // the key event without error and didn't bubble to select the item.
      expect(defaultProps.onSelect).not.toHaveBeenCalled()
    })

    it('stops propagation on Space keydown on star button', async () => {
      const onToggleFavorite = vi.fn()
      const user = userEvent.setup()
      renderModelItem({
        ...defaultProps,
        model: textModel,
        onToggleFavorite,
      })

      const starBtn = screen.getByLabelText(`Add ${textModel.name} to favorites`)
      starBtn.focus()
      await user.keyboard(' ')
      // Space on a button triggers click in browsers, so onToggleFavorite
      // should fire, but the row's onSelect should NOT fire because
      // stopPropagation was called on keydown.
      expect(defaultProps.onSelect).not.toHaveBeenCalled()
    })

    it('names the model in the star label: "Remove <name> from favorites" when favorited', () => {
      const favModel = { ...textModel, is_favorite: true }
      renderModelItem({ ...defaultProps, model: favModel })
      expect(screen.getByRole('button')).toHaveAccessibleName(
        `Remove ${textModel.name} from favorites`,
      )
    })

    it('names the model in the star label: "Add <name> to favorites" when not favorited', () => {
      renderModelItem({ ...defaultProps, model: { ...textModel, is_favorite: false } })
      expect(screen.getByRole('button')).toHaveAccessibleName(`Add ${textModel.name} to favorites`)
    })
  })
})
