import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, cleanup, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ModelTooltip } from './model-tooltip'
import { PortalContainerContext } from './portal-context'
import { defaultModelNormalizer } from '../utils/normalizers'
import type {
  TextModel,
  ImageModel,
  VideoModel,
  InpaintModel,
  EmbeddingModel,
  TtsModel,
  AsrModel,
  UpscaleModel,
  RerankModel,
} from '../types'

// --- Test Fixtures ---

const baseFields = {
  id: 'test-model',
  name: 'Test Model',
  provider: 'test-provider',
  created: 1700000000,
  is_favorite: false,
} as const

const textModel: TextModel = {
  ...baseFields,
  type: 'text',
  description: 'A powerful language model',
  context_length: 128000,
  pricing: { prompt: 0.00003, completion: 0.00006 },
  capabilities: {
    supportsVision: true,
    supportsReasoning: true,
    optimizedForCode: true,
    supportsFunctionCalling: true,
  },
}

const textModelMinimal: TextModel = {
  ...baseFields,
  id: 'minimal-text',
  name: 'Minimal Text Model',
  type: 'text',
  context_length: 0,
  pricing: {},
}

const textModelWithCache: TextModel = {
  ...baseFields,
  id: 'cache-text',
  name: 'Cache Text Model',
  type: 'text',
  context_length: 8192,
  pricing: {
    prompt: 0.00003,
    completion: 0.00006,
    cache_input: 0.000015,
    cache_write: 0.00002,
  },
}

const imageModelWithResolutions: ImageModel = {
  ...baseFields,
  id: 'image-res',
  name: 'Image Res Model',
  type: 'image',
  pricing: {
    resolutions: { '1K': 0.18, '2K': 0.24 },
    upscale_2x: 0.05,
    upscale_4x: 0.1,
  },
  constraints: {
    steps: { default: 30, max: 50 },
    aspectRatios: ['16:9', '1:1', '9:16'],
    resolutions: ['720p', '1080p'],
  },
  supportsWebSearch: true,
}

const imageModelFlat: ImageModel = {
  ...baseFields,
  id: 'image-flat',
  name: 'Image Flat Model',
  type: 'image',
  pricing: { generation: 0.04 },
}

const videoModel: VideoModel = {
  ...baseFields,
  id: 'video-gen',
  name: 'Video Gen Model',
  type: 'video',
  constraints: {
    durations: ['5', '10', '30'],
    resolutions: ['720p', '1080p', '4K'],
    aspect_ratios: ['16:9', '9:16'],
    audio: true,
  },
  model_sets: ['standard', 'turbo'],
}

const videoModelMinimal: VideoModel = {
  ...baseFields,
  id: 'video-min',
  name: 'Video Minimal',
  type: 'video',
}

const inpaintModel: InpaintModel = {
  ...baseFields,
  id: 'inpaint-model',
  name: 'Inpaint Model',
  type: 'inpaint',
  pricing: { generation: 0.08 },
  constraints: {
    aspectRatios: ['1:1', '4:3'],
    combineImages: true,
  },
}

const embeddingModel: EmbeddingModel = {
  ...baseFields,
  id: 'embed-model',
  name: 'Embedding Model',
  type: 'embedding',
  pricing: { input: 0.0000001, output: 0.0000001 },
}

const embeddingModelEmpty: EmbeddingModel = {
  ...baseFields,
  id: 'embed-empty',
  name: 'Embedding Empty',
  type: 'embedding',
  pricing: {},
}

const ttsModel: TtsModel = {
  ...baseFields,
  id: 'tts-model',
  name: 'TTS Model',
  type: 'tts',
  pricing: { input: 0.000015 },
  voices: ['alloy', 'echo', 'fable'],
}

const ttsModelNoVoices: TtsModel = {
  ...baseFields,
  id: 'tts-no-voices',
  name: 'TTS No Voices',
  type: 'tts',
  pricing: { input: 0.000015 },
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
  pricing: { generation: 0.04 },
}

// --- Helpers ---

/**
 * Show the tooltip by hovering the trigger and advancing timers.
 * Must be called inside a `vi.useFakeTimers()` context.
 */
async function showTooltip(user: ReturnType<typeof userEvent.setup>) {
  const trigger = screen.getByTestId('tooltip-trigger').closest('.oms-tooltip-trigger')!
  await user.hover(trigger)
  // Advance past the 200 ms open delay
  act(() => {
    vi.advanceTimersByTime(250)
  })
}

// --- Tests ---

describe('ModelTooltip', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  // ----------------------------------------------------------------
  // Basic rendering & hover lifecycle
  // ----------------------------------------------------------------

  describe('Trigger & visibility', () => {
    it('renders children inside a trigger wrapper', () => {
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">Hover me</span>
        </ModelTooltip>,
      )
      expect(screen.getByTestId('tooltip-trigger')).toBeInTheDocument()
      expect(screen.getByText('Hover me')).toBeVisible()
    })

    it('does not show tooltip content initially', () => {
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )
      expect(screen.queryByText(textModel.name)).not.toBeInTheDocument()
    })

    it('rerank tooltip shows the same price and context length as the equivalent text model', async () => {
      const rerankModel: RerankModel = { ...textModel, type: 'rerank' }
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const { baseElement } = render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )
      await showTooltip(user)
      const textContent = baseElement.querySelector('[role="tooltip"]')?.textContent
      cleanup()
      const second = render(
        <ModelTooltip model={rerankModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )
      await showTooltip(user)
      const rerankContent = second.baseElement.querySelector('[role="tooltip"]')?.textContent
      expect(textContent).toContain('Context')
      expect(textContent).toContain('/ 1M')
      expect(rerankContent).toBe(textContent)
    })

    it('shows tooltip content after pointer enter + delay', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText(textModel.name)).toBeVisible()
    })

    it('hides tooltip content after pointer leave + delay', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)
      expect(screen.getByText(textModel.name)).toBeVisible()

      const trigger = screen.getByTestId('tooltip-trigger').closest('.oms-tooltip-trigger')!
      await user.unhover(trigger)
      act(() => {
        vi.advanceTimersByTime(150)
      })

      expect(screen.queryByText(textModel.name)).not.toBeInTheDocument()
    })
  })

  // ----------------------------------------------------------------
  // Deprecation warnings
  // ----------------------------------------------------------------

  describe('Deprecation warnings', () => {
    it('shows "Deprecated" for a past deprecation date', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const deprecated: TextModel = {
        ...textModel,
        deprecation: { date: '2020-01-01' },
      }
      render(
        <ModelTooltip model={deprecated} deprecatedPast>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText(/Deprecated/)).toBeVisible()
      expect(screen.getByText(/2020-01-01/)).toBeVisible()
    })

    it('shows only the date of an ISO timestamp, and leaves the model untouched', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const deprecating: TextModel = {
        ...textModel,
        deprecation: { date: '2026-12-23T00:00:00.000Z' },
      }
      render(
        <ModelTooltip model={deprecating} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      // The spoken separator follows the date (jsdom loads no CSS to hide the last one).
      expect(screen.getByText(/Deprecating/)).toHaveTextContent(/^\s*Deprecating 2026-12-23,\s*$/)
      expect(screen.queryByText(/T00:00/)).toBeNull()
      expect(deprecating.deprecation?.date).toBe('2026-12-23T00:00:00.000Z')
    })

    it('shows "Deprecating" for a future deprecation date', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const deprecating: TextModel = {
        ...textModel,
        deprecation: { date: '2099-12-31' },
      }
      render(
        <ModelTooltip model={deprecating} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText(/Deprecating/)).toBeVisible()
      expect(screen.getByText(/2099-12-31/)).toBeVisible()
    })

    it('follows the deprecatedPast flag, not the real clock', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const model: TextModel = { ...textModel, deprecation: { date: '2101-01-01' } }
      render(
        <ModelTooltip model={model} deprecatedPast>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText(/Deprecated/)).toBeVisible()
      expect(screen.queryByText(/Deprecating/)).not.toBeInTheDocument()
    })

    it('omits deprecation badge when model has no deprecation field', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.queryByText(/Deprecated|Deprecating/)).not.toBeInTheDocument()
    })
  })

  // ----------------------------------------------------------------
  // Shared badges (privacy, beta, offline)
  // ----------------------------------------------------------------

  describe('Shared badges', () => {
    it('shows Private badge when privacy is "private"', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const model: TextModel = { ...textModel, privacy: 'private' }
      render(
        <ModelTooltip model={model} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)
      expect(screen.getByText('Private')).toBeVisible()
    })

    it('shows Anonymized badge when privacy is "anonymized"', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const model: TextModel = { ...textModel, privacy: 'anonymized' }
      render(
        <ModelTooltip model={model} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)
      expect(screen.getByText('Anonymized')).toBeVisible()
    })

    it('shows Beta badge when betaModel is true', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const model: TextModel = { ...textModel, betaModel: true }
      render(
        <ModelTooltip model={model} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)
      expect(screen.getByText('Beta')).toBeVisible()
    })

    it('shows Offline indicator when offline is true', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const model: TextModel = { ...textModel, offline: true }
      render(
        <ModelTooltip model={model} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)
      expect(screen.getByText('Offline')).toBeVisible()
    })

    it('shows multiple badges simultaneously', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const model: TextModel = { ...textModel, privacy: 'private', betaModel: true, offline: true }
      render(
        <ModelTooltip model={model} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)
      expect(screen.getByText('Private')).toBeVisible()
      expect(screen.getByText('Beta')).toBeVisible()
      expect(screen.getByText('Offline')).toBeVisible()
    })

    it('shows no badge pills when model has no special flags', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModelMinimal} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)
      expect(screen.queryByText('Private')).not.toBeInTheDocument()
      expect(screen.queryByText('Anonymized')).not.toBeInTheDocument()
      expect(screen.queryByText('Beta')).not.toBeInTheDocument()
      expect(screen.queryByText('Offline')).not.toBeInTheDocument()
    })
  })

  // ----------------------------------------------------------------
  // Text model content
  // ----------------------------------------------------------------

  describe('Text model content', () => {
    it('renders description, capabilities, context length, provider, and pricing', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      // Title
      expect(screen.getByText('Test Model')).toBeVisible()
      // Description
      expect(screen.getByText('A powerful language model')).toBeVisible()
      // Capabilities
      expect(screen.getByText('Vision')).toBeVisible()
      expect(screen.getByText('Reasoning')).toBeVisible()
      expect(screen.getByText('Code')).toBeVisible()
      expect(screen.getByText('Functions')).toBeVisible()
      // Context length: 128000 → "128k Context"
      expect(screen.getByText(/128k/)).toBeVisible()
      expect(screen.getByText(/Context/)).toBeVisible()
      // Provider badge
      expect(screen.getByText('test-provider')).toBeVisible()
      // Pricing: prompt=0.00003 → "$30.00 / 1M", completion=0.00006 → "$60.00 / 1M"
      expect(screen.getByText('$30.00 / 1M')).toBeVisible()
      expect(screen.getByText('$60.00 / 1M')).toBeVisible()
    })

    it('renders cache pricing when available', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModelWithCache} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText('Cache input:')).toBeVisible()
      expect(screen.getByText('Cache write:')).toBeVisible()
      // cache_input=0.000015 → "$15.00 / 1M"
      expect(screen.getByText('$15.00 / 1M')).toBeVisible()
      // cache_write=0.00002 → "$20.00 / 1M"
      expect(screen.getByText('$20.00 / 1M')).toBeVisible()
    })

    it('a Vercel row no longer shows a cache price next to an unknown input price', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const zero = defaultModelNormalizer({
        id: 'acme/zero-cache-1',
        name: 'Zero Cache Model',
        type: 'language',
        pricing: { input: '0', output: '0', input_cache_read: '0.00000003' },
      })
      const { unmount } = render(
        <ModelTooltip model={zero} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )
      await showTooltip(user)
      expect(screen.getByText('Zero Cache Model')).toBeVisible()
      expect(screen.queryByText('Cache input:')).toBeNull()
      expect(screen.queryByText('Free / 1M')).toBeNull()
      expect(screen.getAllByText('— / 1M')).toHaveLength(2)
      unmount()

      const priced = defaultModelNormalizer({
        id: 'acme/priced-cache-1',
        name: 'Priced Cache Model',
        type: 'language',
        pricing: { input: '0.00000012', output: '0.00000024', input_cache_read: '0.00000003' },
      })
      render(
        <ModelTooltip model={priced} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )
      await showTooltip(user)
      expect(screen.getByText('$0.12 / 1M')).toBeVisible()
      expect(screen.getByText('$0.24 / 1M')).toBeVisible()
      expect(screen.getByText('Cache input:')).toBeVisible()
      expect(screen.getByText('$0.03 / 1M')).toBeVisible()
    })

    it('omits description when not provided', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModelMinimal} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      // Title should still render
      expect(screen.getByText('Minimal Text Model')).toBeVisible()
      // No description paragraph
      const muted = document.querySelectorAll('.oms-text-xs.oms-muted')
      expect(muted.length).toBe(0)
    })

    it('omits capability pills when capabilities are absent', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModelMinimal} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.queryByText('Vision')).not.toBeInTheDocument()
      expect(screen.queryByText('Reasoning')).not.toBeInTheDocument()
      expect(screen.queryByText('Code')).not.toBeInTheDocument()
      expect(screen.queryByText('Functions')).not.toBeInTheDocument()
    })

    it.each([
      textModel,
      textModelMinimal,
      imageModelFlat,
      videoModel,
      inpaintModel,
      embeddingModel,
      ttsModel,
      asrModel,
      upscaleModel,
    ])('a $type model with an empty provider shows no provider badge', async (model) => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={{ ...model, provider: '' }} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(document.querySelector('.oms-hover-content')).not.toBeNull()
      expect(document.querySelectorAll('.oms-badge-outline')).toHaveLength(0)
    })

    it('a text model with an empty provider and no context has no empty badge row', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={{ ...textModelMinimal, provider: '' }} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      for (const row of document.querySelectorAll('.oms-hover-content .oms-flex-wrap')) {
        expect(row.childElementCount).toBeGreaterThan(0)
      }
    })

    it('omits context length badge when context_length is 0', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModelMinimal} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.queryByText(/Context/)).not.toBeInTheDocument()
    })

    it('renders pricing labels with dash values when pricing fields are undefined', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModelMinimal} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      // pricing: {} is truthy, so the section renders with "—" for undefined fields
      expect(screen.getByText('Input:')).toBeVisible()
      expect(screen.getByText('Output:')).toBeVisible()
      expect(screen.getAllByText('— / 1M').length).toBe(2)
    })
  })

  // ----------------------------------------------------------------
  // Image model content
  // ----------------------------------------------------------------

  describe('Image model content', () => {
    it('renders resolution-based pricing, constraints, and web search', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={imageModelWithResolutions} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      // Provider
      expect(screen.getByText('test-provider')).toBeVisible()
      // Resolution pricing
      expect(screen.getByText('1K:')).toBeVisible()
      expect(screen.getByText('$0.18')).toBeVisible()
      expect(screen.getByText('2K:')).toBeVisible()
      expect(screen.getByText('$0.24')).toBeVisible()
      // Upscale pricing
      expect(screen.getByText('Upscale 2x:')).toBeVisible()
      expect(screen.getByText('$0.05')).toBeVisible()
      expect(screen.getByText('Upscale 4x:')).toBeVisible()
      expect(screen.getByText('$0.10')).toBeVisible()
      // Constraints
      expect(screen.getByText('Steps:')).toBeVisible()
      expect(screen.getByText(/1–50.*default 30/)).toBeVisible()
      expect(screen.getByText('Aspects:')).toBeVisible()
      expect(screen.getByText('16:9, 1:1, 9:16')).toBeVisible()
      expect(screen.getByText('Resolutions:')).toBeVisible()
      expect(screen.getByText('720p, 1080p')).toBeVisible()
      // Web search pill
      expect(screen.getByText('Web Search')).toBeVisible()
    })

    it('renders flat generation pricing when no resolutions', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={imageModelFlat} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText('Generation:')).toBeVisible()
      expect(screen.getByText('$0.04')).toBeVisible()
      // No web search
      expect(screen.queryByText('Web Search')).not.toBeInTheDocument()
    })
    it('shows per-token prices and the context length when an image model has them', async () => {
      const tokenImage: ImageModel = {
        ...baseFields,
        id: 'acme/foo-image',
        name: 'Token Image Model',
        type: 'image',
        context_length: 32768,
        pricing: {
          prompt: 0.000002,
          completion: 0.00001,
          cache_input: 0.0000002,
          cache_write: 0.0000004,
        },
      }
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={tokenImage} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText('33k Context')).toBeVisible()
      expect(screen.getByText('Input:')).toBeVisible()
      expect(screen.getByText('$2.00 / 1M')).toBeVisible()
      expect(screen.getByText('Output:')).toBeVisible()
      expect(screen.getByText('$10.00 / 1M')).toBeVisible()
      expect(screen.getByText('Cache input:')).toBeVisible()
      expect(screen.getByText('$0.20 / 1M')).toBeVisible()
      expect(screen.getByText('Cache write:')).toBeVisible()
      expect(screen.getByText('$0.40 / 1M')).toBeVisible()
    })

    it('shows no per-token price lines or context pill when an image model has none', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={imageModelFlat} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.queryByText('Input:')).not.toBeInTheDocument()
      expect(screen.queryByText('Output:')).not.toBeInTheDocument()
      expect(screen.queryByText('Cache input:')).not.toBeInTheDocument()
      expect(screen.queryByText(/Context/)).not.toBeInTheDocument()
    })

    it('hides the Generation row when there is no flat per-image price', async () => {
      const tokenOnly: ImageModel = {
        ...baseFields,
        id: 'acme/token-only-image',
        name: 'Token Only Image',
        type: 'image',
        pricing: { prompt: 0.000002, completion: 0.00001 },
      }
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={tokenOnly} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.queryByText('Generation:')).not.toBeInTheDocument()
      expect(screen.queryByText('—')).not.toBeInTheDocument()
      expect(screen.getByText('Input:')).toBeVisible()
      // No empty price grid is left behind.
      for (const grid of screen.getByRole('tooltip').querySelectorAll('.oms-tooltip-grid')) {
        expect(grid.childElementCount).toBeGreaterThan(0)
      }
    })
  })

  // ----------------------------------------------------------------
  // Video model content
  // ----------------------------------------------------------------

  describe('Video model content', () => {
    it('renders constraints, audio pill, and model sets', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={videoModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      // Provider
      expect(screen.getByText('test-provider')).toBeVisible()
      // Duration constraints: ["5","10","30"] → "5s – 30s"
      expect(screen.getByText('Duration:')).toBeVisible()
      expect(screen.getByText('5s – 30s')).toBeVisible()
      // Resolutions
      expect(screen.getByText('Resolutions:')).toBeVisible()
      expect(screen.getByText('720p, 1080p, 4K')).toBeVisible()
      // Aspect ratios
      expect(screen.getByText('Aspects:')).toBeVisible()
      expect(screen.getByText('16:9, 9:16')).toBeVisible()
      // Audio pill
      expect(screen.getByText('Audio')).toBeVisible()
      // Model sets
      expect(screen.getByText('standard')).toBeVisible()
      expect(screen.getByText('turbo')).toBeVisible()
    })

    it('renders minimal video model with only provider', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={videoModelMinimal} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText('Video Minimal')).toBeVisible()
      expect(screen.getByText('test-provider')).toBeVisible()
      expect(screen.queryByText('Duration:')).not.toBeInTheDocument()
      expect(screen.queryByText('Audio')).not.toBeInTheDocument()
    })
  })

  // ----------------------------------------------------------------
  // Inpaint model content
  // ----------------------------------------------------------------

  describe('Inpaint model content', () => {
    it('renders price and constraints', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={inpaintModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText('test-provider')).toBeVisible()
      expect(screen.getByText('Price:')).toBeVisible()
      expect(screen.getByText('$0.08')).toBeVisible()
      expect(screen.getByText('Aspects:')).toBeVisible()
      expect(screen.getByText('1:1, 4:3')).toBeVisible()
      expect(screen.getByText('Combine:')).toBeVisible()
      expect(screen.getByText('Yes')).toBeVisible()
    })
  })

  // ----------------------------------------------------------------
  // Embedding model content
  // ----------------------------------------------------------------

  describe('Embedding model content', () => {
    it('renders input and output pricing', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={embeddingModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText('test-provider')).toBeVisible()
      expect(screen.getByText('Input:')).toBeVisible()
      expect(screen.getByText('Output:')).toBeVisible()
    })

    it('omits pricing section when pricing is empty', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={embeddingModelEmpty} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText('test-provider')).toBeVisible()
      expect(screen.queryByText('Input:')).not.toBeInTheDocument()
      expect(screen.queryByText('Output:')).not.toBeInTheDocument()
    })
  })

  // ----------------------------------------------------------------
  // TTS model content
  // ----------------------------------------------------------------

  describe('TTS model content', () => {
    it('shows the cache price and context length when a TTS model has them', async () => {
      const tokenTts: TtsModel = {
        ...baseFields,
        id: 'acme/speech-v1',
        name: 'Speech Model',
        type: 'tts',
        context_length: 4000,
        pricing: { cache_input: 0.000011 },
      }
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={tokenTts} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText('4k Context')).toBeVisible()
      expect(screen.getByText('Cache input:')).toBeVisible()
      expect(screen.getByText('$11.00 / 1M')).toBeVisible()
      expect(screen.queryByText('Price:')).not.toBeInTheDocument()
    })

    it('renders pricing and voice count', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={ttsModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText('test-provider')).toBeVisible()
      expect(screen.getByText('Price:')).toBeVisible()
      // 3 voices
      expect(screen.getByText('3 voices available')).toBeVisible()
    })

    it('shows singular "voice" for exactly 1 voice', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const singleVoice: TtsModel = { ...ttsModel, voices: ['alloy'] }
      render(
        <ModelTooltip model={singleVoice} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)
      expect(screen.getByText('1 voice available')).toBeVisible()
    })

    it('omits voice section when voices are absent', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={ttsModelNoVoices} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.queryByText(/voices? available/)).not.toBeInTheDocument()
    })
  })

  // ----------------------------------------------------------------
  // ASR model content
  // ----------------------------------------------------------------

  describe('ASR model content', () => {
    it('renders per-audio-second pricing', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={asrModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText('test-provider')).toBeVisible()
      expect(screen.getByText('Price:')).toBeVisible()
      // 0.006 → "$0.0060 / sec"
      expect(screen.getByText('$0.0060 / sec')).toBeVisible()
    })

    it('omits pricing when per_audio_second is undefined', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const noPricing: AsrModel = { ...asrModel, pricing: {} }
      render(
        <ModelTooltip model={noPricing} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText('test-provider')).toBeVisible()
      expect(screen.queryByText('Price:')).not.toBeInTheDocument()
    })
  })

  // ----------------------------------------------------------------
  // Upscale model content
  // ----------------------------------------------------------------

  describe('Upscale model content', () => {
    it('renders generation price', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={upscaleModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      expect(screen.getByText('test-provider')).toBeVisible()
      expect(screen.getByText('Price:')).toBeVisible()
      expect(screen.getByText('$0.04')).toBeVisible()
    })
  })

  // ----------------------------------------------------------------
  // Tooltip content portal
  // ----------------------------------------------------------------

  describe('Portal rendering', () => {
    it('renders tooltip content into document.body via portal', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      // The tooltip content should be a direct child of body (portal)
      const tooltipContent = document.querySelector('.oms-hover-content')
      expect(tooltipContent).toBeTruthy()
      expect(tooltipContent!.parentElement).toBe(document.body)
    })
  })

  // ----------------------------------------------------------------
  // Accessibility (C-1)
  // ----------------------------------------------------------------

  describe('Accessibility', () => {
    it('tooltip content has role="tooltip" and a matching id', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)

      const tooltipContent = document.querySelector('.oms-hover-content')
      expect(tooltipContent).toBeTruthy()
      expect(tooltipContent!.getAttribute('role')).toBe('tooltip')
      expect(tooltipContent!.id).toBeTruthy()
    })

    it('trigger has aria-describedby referencing the tooltip id when visible', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      const trigger = screen.getByTestId('tooltip-trigger').closest('.oms-tooltip-trigger')!

      // Before showing: no aria-describedby
      expect(trigger.getAttribute('aria-describedby')).toBeNull()

      await showTooltip(user)

      // After showing: aria-describedby matches tooltip id
      const tooltipContent = document.querySelector('.oms-hover-content')
      expect(tooltipContent).toBeTruthy()
      expect(trigger.getAttribute('aria-describedby')).toBe(tooltipContent!.id)
    })

    it('trigger has no aria-describedby when tooltip is hidden', () => {
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      const trigger = screen.getByTestId('tooltip-trigger').closest('.oms-tooltip-trigger')!
      expect(trigger.getAttribute('aria-describedby')).toBeNull()
    })

    it('hides tooltip when an ancestor scrolls (W-8)', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )

      await showTooltip(user)
      expect(screen.getByText(textModel.name)).toBeVisible()

      // Simulate a scroll event (capture phase) from a scrollable container
      act(() => {
        const scrollEvent = new Event('scroll', { bubbles: false })
        document.dispatchEvent(scrollEvent)
      })

      expect(screen.queryByText(textModel.name)).not.toBeInTheDocument()
    })
  })

  // ----------------------------------------------------------------
  // Keyboard show (0.7.0)
  // ----------------------------------------------------------------

  describe('keyboardOpen', () => {
    beforeEach(() => {
      // No real-time drift: the 500 ms edge is checked to the millisecond.
      vi.useFakeTimers()
    })
    const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
    const tips = () => document.querySelectorAll('[role="tooltip"]')
    /** The tooltip inside an option, as ModelItem renders it. */
    const inOption = (keyboardOpen: number, model = textModel) => (
      <div role="option" aria-selected data-testid={model.id}>
        <ModelTooltip model={model} deprecatedPast={false} keyboardOpen={keyboardOpen}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>
      </div>
    )

    it('shows after 500 ms, describes its option while shown, and hides at once when it turns 0', () => {
      const { rerender } = render(inOption(1))
      const option = screen.getByRole('option')
      wait(499)
      expect(tips()).toHaveLength(0)
      expect(option).not.toHaveAttribute('aria-describedby')
      wait(1)
      const tip = screen.getByRole('tooltip')
      expect(tip).toHaveTextContent(textModel.name)
      expect(option).toHaveAttribute('aria-describedby', tip.id)
      rerender(inOption(0))
      expect(tips()).toHaveLength(0)
      expect(option).not.toHaveAttribute('aria-describedby')
    })

    it('focus inside the trigger shows nothing: the keyboard path is keyboardOpen', () => {
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <button data-testid="tooltip-trigger">focusable trigger</button>
        </ModelTooltip>,
      )
      act(() => screen.getByTestId('tooltip-trigger').focus())
      wait(1000)
      expect(tips()).toHaveLength(0)
    })

    it('a new value hides it at once and restarts the delay', () => {
      const { rerender } = render(inOption(1))
      wait(500)
      expect(tips()).toHaveLength(1)
      rerender(inOption(2))
      expect(tips()).toHaveLength(0)
      wait(300)
      rerender(inOption(3))
      wait(499)
      expect(tips()).toHaveLength(0)
      wait(1)
      expect(tips()).toHaveLength(1)
    })

    it('a pointer show keeps the option undescribed, and outlives the keyboard on its own row', () => {
      const { rerender } = render(inOption(0))
      const trigger = screen.getByTestId('tooltip-trigger').closest('.oms-tooltip-trigger')!
      fireEvent.pointerOver(trigger)
      wait(200)
      expect(tips()).toHaveLength(1)
      expect(screen.getByRole('option')).not.toHaveAttribute('aria-describedby')
      rerender(inOption(4))
      wait(500)
      rerender(inOption(0))
      // The pointer is still on the row: hover keeps it.
      expect(tips()).toHaveLength(1)
      expect(screen.getByRole('option')).not.toHaveAttribute('aria-describedby')
    })

    it('one tooltip at a time: a keyboard show hides a hover-opened tooltip elsewhere', () => {
      const other = { ...textModel, id: 'other', name: 'Other Model' }
      const both = (keyboardOpen: number) => (
        <>
          {inOption(0, other)}
          {inOption(keyboardOpen)}
        </>
      )
      const { rerender } = render(both(0))
      fireEvent.pointerOver(within(screen.getByTestId('other')).getByTestId('tooltip-trigger'))
      wait(200)
      expect(screen.getByRole('tooltip')).toHaveTextContent('Other Model')
      rerender(both(1))
      wait(500)
      expect(tips()).toHaveLength(1)
      expect(screen.getByRole('tooltip')).toHaveTextContent(textModel.name)
    })
  })

  // ----------------------------------------------------------------
  // Portal target and positioning
  // ----------------------------------------------------------------

  describe('Portal target', () => {
    it('portals to body without a container in context', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )
      await showTooltip(user)
      expect(screen.getByRole('tooltip').parentElement).toBe(document.body)
    })

    it('portals into the container from context', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const container = document.createElement('div')
      document.body.appendChild(container)
      try {
        render(
          <PortalContainerContext.Provider value={container}>
            <ModelTooltip model={textModel} deprecatedPast={false}>
              <span data-testid="tooltip-trigger">trigger</span>
            </ModelTooltip>
          </PortalContainerContext.Provider>,
        )
        await showTooltip(user)
        expect(screen.getByRole('tooltip').parentElement).toBe(container)
      } finally {
        cleanup()
        container.remove()
      }
    })
  })

  describe('Positioning inside an offset containing block', () => {
    // A transformed ancestor makes `position: fixed` relative to that ancestor
    // instead of the viewport. Model it as a fixed offset between the CSS
    // left/top written on the tooltip and its viewport rect.
    const OFFSET_X = 30
    const OFFSET_Y = 40
    const WIDTH = 320
    const HEIGHT = 100

    function stubRects(trigger: { left: number; right: number; top: number }) {
      return vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        if (this.getAttribute('role') === 'tooltip') {
          const left = (parseFloat(this.style.left) || 0) + OFFSET_X
          const top = (parseFloat(this.style.top) || 0) + OFFSET_Y
          return DOMRect.fromRect({ x: left, y: top, width: WIDTH, height: HEIGHT })
        }
        if (this.classList.contains('oms-tooltip-trigger')) {
          return DOMRect.fromRect({
            x: trigger.left,
            y: trigger.top,
            width: trigger.right - trigger.left,
            height: 30,
          })
        }
        return DOMRect.fromRect({ x: 0, y: 0, width: 0, height: 0 })
      })
    }

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('places the tooltip right of the trigger, corrected for the offset', async () => {
      stubRects({ left: 100, right: 200, top: 50 })
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )
      await showTooltip(user)
      const tooltip = screen.getByRole('tooltip')
      expect(tooltip.style.position).toBe('fixed')
      expect(tooltip.style.left).toBe(`${200 + 5 - OFFSET_X}px`)
      expect(tooltip.style.top).toBe(`${50 - OFFSET_Y}px`)
    })

    it('flips left and shifts up in viewport coordinates, corrected for the offset', async () => {
      const top = window.innerHeight - 50
      stubRects({ left: window.innerWidth - 200, right: window.innerWidth - 100, top })
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <ModelTooltip model={textModel} deprecatedPast={false}>
          <span data-testid="tooltip-trigger">trigger</span>
        </ModelTooltip>,
      )
      await showTooltip(user)
      const tooltip = screen.getByRole('tooltip')
      expect(tooltip.style.left).toBe(`${window.innerWidth - 200 - WIDTH - 5 - OFFSET_X}px`)
      expect(tooltip.style.top).toBe(`${window.innerHeight - HEIGHT - 8 - OFFSET_Y}px`)
    })
  })

  describe('Positioning inside a clipping portal container', () => {
    // A fixed tooltip is clipped only by an overflow-clipping element that is
    // its containing block (here a `transform`) or an ancestor of it. Rects are
    // stubbed; the tooltip's CSS left/top equal its viewport rect.
    const WIDTH = 320
    const HEIGHT = 100
    const CLIP = { x: 100, y: 100, width: 500, height: 300 }

    afterEach(() => {
      vi.restoreAllMocks()
    })

    /** Renders a tooltip portalled into a new container appended to `host` (or into
     *  body when `host` is null), opens it over a trigger at `trigger`, and returns it.
     *  The caller attaches `host` to the document and marks the clipping candidate
     *  `data-testid="clip"`, which gets the CLIP rect. */
    async function openIn(
      host: HTMLElement | null,
      trigger: { left: number; right: number; top: number },
    ) {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        if (this.getAttribute('role') === 'tooltip') {
          const left = parseFloat(this.style.left) || 0
          const top = parseFloat(this.style.top) || 0
          return DOMRect.fromRect({ x: left, y: top, width: WIDTH, height: HEIGHT })
        }
        if (this.classList.contains('oms-tooltip-trigger')) {
          return DOMRect.fromRect({
            x: trigger.left,
            y: trigger.top,
            width: trigger.right - trigger.left,
            height: 30,
          })
        }
        if (this.dataset.testid === 'clip') return DOMRect.fromRect(CLIP)
        return DOMRect.fromRect({ x: 0, y: 0, width: 0, height: 0 })
      })
      let container: HTMLElement | null = null
      if (host) {
        container = document.createElement('div')
        host.appendChild(container)
      }
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(
        <PortalContainerContext.Provider value={container}>
          <ModelTooltip model={textModel} deprecatedPast={false}>
            <span data-testid="tooltip-trigger">trigger</span>
          </ModelTooltip>
        </PortalContainerContext.Provider>,
      )
      await showTooltip(user)
      return screen.getByRole('tooltip')
    }

    const attached: HTMLElement[] = []

    /** A div with `style`; `parent` or, without one, the document body holds it. */
    function div(style: Partial<CSSStyleDeclaration>, parent?: HTMLElement) {
      const el = document.createElement('div')
      Object.assign(el.style, style)
      if (parent) parent.appendChild(el)
      else attached.push(document.body.appendChild(el))
      return el
    }

    /** `el`, marked as the element that gets the CLIP rect. */
    function clip(el: HTMLElement) {
      el.dataset.testid = 'clip'
      return el
    }

    afterEach(() => {
      cleanup()
      attached.splice(0).forEach((el) => el.remove())
    })

    it('flips and shifts within a clipping wrapper that is the containing block', async () => {
      const tooltip = await openIn(clip(div({ overflow: 'hidden', transform: 'translateZ(0)' })), {
        left: 450,
        right: 550,
        top: 350,
      })
      // Right of the trigger (555 + 320) passes the wrapper's right edge (600): flip left.
      expect(tooltip.style.left).toBe(`${450 - WIDTH - 5}px`)
      // Below the wrapper's bottom edge (400): shift up, 8px clear of it.
      expect(tooltip.style.top).toBe(`${CLIP.y + CLIP.height - HEIGHT - 8}px`)
    })

    it('uses a clipping ancestor of the containing block', async () => {
      const outer = clip(div({ overflow: 'hidden' }))
      const inner = div({ transform: 'translateZ(0)' }, outer)
      const tooltip = await openIn(inner, { left: 450, right: 550, top: 350 })
      expect(tooltip.style.left).toBe(`${450 - WIDTH - 5}px`)
      expect(tooltip.style.top).toBe(`${CLIP.y + CLIP.height - HEIGHT - 8}px`)
    })

    it('ignores a plain overflow:auto wrapper: with no containing block, the viewport', async () => {
      const tooltip = await openIn(clip(div({ overflow: 'auto' })), {
        left: 450,
        right: 550,
        top: 350,
      })
      // 555 + 320 fits the viewport, and 350 + 100 fits its height: placed as with no container.
      expect(tooltip.style.left).toBe('555px')
      expect(tooltip.style.top).toBe('350px')
    })

    it('ignores an overflow wrapper inside the containing block', async () => {
      const outer = div({ transform: 'translateZ(0)' })
      // `inner` gets the CLIP rect but does not clip a fixed descendant of `outer`.
      const inner = clip(div({ overflow: 'hidden' }, outer))
      const tooltip = await openIn(inner, { left: 450, right: 550, top: 350 })
      expect(tooltip.style.left).toBe('555px')
      expect(tooltip.style.top).toBe('350px')
    })

    it('keeps a flipped tooltip left of its row when it passes the clipping edge', async () => {
      // Flipped x (300 - 325 = -25) is left of the wrapper (100): not pinned over the row.
      const tooltip = await openIn(clip(div({ overflow: 'hidden', transform: 'translateZ(0)' })), {
        left: 300,
        right: 550,
        top: 150,
      })
      expect(tooltip.style.left).toBe(`${300 - WIDTH - 5}px`)
    })

    describe('containing blocks from individual transform properties', () => {
      /** Makes getComputedStyle report `props` for `el`: jsdom drops most of them from `style`. */
      function computed(el: HTMLElement, props: Record<string, string>) {
        const real = window.getComputedStyle.bind(window)
        vi.spyOn(window, 'getComputedStyle').mockImplementation((node, pseudo) => {
          const style = real(node, pseudo)
          if (node !== el) return style
          return new Proxy(style, {
            get(target, key) {
              if (typeof key === 'string' && key in props) return props[key]
              const value: unknown = Reflect.get(target, key, target)
              return typeof value === 'function' ? value.bind(target) : value
            },
          })
        })
        return el
      }

      const clipped = [
        ['translate', { translate: '-50% 0px' }],
        ['rotate', { rotate: '10deg' }],
        ['scale', { scale: '0.95' }],
        ['backdrop-filter', { backdropFilter: 'blur(4px)' }],
        ['will-change: translate', { willChange: 'translate' }],
        ['will-change: rotate', { willChange: 'rotate' }],
        ['will-change: scale', { willChange: 'scale' }],
        ['will-change: backdrop-filter', { willChange: 'backdrop-filter' }],
      ] as const

      it.each(clipped)('clips a tooltip inside a wrapper with %s', async (_name, props) => {
        const wrapper = computed(clip(div({ overflow: 'hidden' })), props)
        const tooltip = await openIn(wrapper, { left: 450, right: 550, top: 350 })
        expect(tooltip.style.left).toBe(`${450 - WIDTH - 5}px`)
        expect(tooltip.style.top).toBe(`${CLIP.y + CLIP.height - HEIGHT - 8}px`)
      })

      it.each([
        ['translate: none', { translate: 'none' }],
        ['unset values', { translate: '', rotate: '', scale: '', backdropFilter: '' }],
        ['will-change: opacity', { willChange: 'opacity' }],
      ] as const)('does not clip with %s', async (_name, props) => {
        const wrapper = computed(clip(div({ overflow: 'hidden' })), props)
        const tooltip = await openIn(wrapper, { left: 450, right: 550, top: 350 })
        expect(tooltip.style.left).toBe('555px')
        expect(tooltip.style.top).toBe('350px')
      })
    })

    it('keeps a flipped tooltip left of its row when it passes the viewport edge', async () => {
      // No container: right of the trigger (905 + 320) passes the viewport, flipped x is -225.
      const tooltip = await openIn(null, { left: 100, right: 900, top: 150 })
      expect(tooltip.style.left).toBe(`${100 - WIDTH - 5}px`)
      expect(tooltip.style.top).toBe('150px')
    })
  })
})
