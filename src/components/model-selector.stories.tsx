import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type CSSProperties } from 'react'
import { expect, screen, waitFor } from 'storybook/test'
import { ModelSelector, SYSTEM_DEFAULT_VALUE } from './model-selector'
import { TextModelSelector } from './text-model-selector'
import { ImageModelSelector } from './image-model-selector'
import { VideoModelSelector } from './video-model-selector'
import type {
  TextModel,
  ImageModel,
  VideoModel,
  InpaintModel,
  EmbeddingModel,
  TtsModel,
  AsrModel,
  UpscaleModel,
  AnyModel,
} from '../types'

// ─── Mock Data ───────────────────────────────────────────────────────────────

const MOCK_MODELS: TextModel[] = [
  {
    id: 'z-ai-glm-5-3',
    name: 'GLM 5.3',
    provider: 'venice.ai',
    created: 1787011200,
    type: 'text',
    context_length: 1000000,
    is_favorite: true,
    description:
      'Large-scale reasoning model built for complex software engineering and long-horizon agent tasks.',
    pricing: { prompt: 0.00000175, completion: 0.0000055 },
    capabilities: { supportsReasoning: true, optimizedForCode: true },
  },
  {
    id: 'qwen-4-max',
    name: 'Qwen 4 Max',
    provider: 'venice.ai',
    created: 1794794400,
    type: 'text',
    context_length: 262144,
    is_favorite: false,
    description:
      'Flagship of the Qwen 4 series. Thinks by default, with adjustable reasoning effort.',
    pricing: { prompt: 0.000001875, completion: 0.000005625 },
    capabilities: { supportsReasoning: true, supportsFunctionCalling: true },
  },
  {
    id: 'deepseek-v4-pro-0813',
    name: 'DeepSeek V4 Pro 0813',
    provider: 'venice.ai',
    created: 1786665600,
    type: 'text',
    context_length: 1000000,
    is_favorite: true,
    description: 'Optimized for code generation and software engineering.',
    pricing: { prompt: 0.00000165, completion: 0.00000495 },
    capabilities: { optimizedForCode: true, supportsFunctionCalling: true },
  },
  {
    id: 'qwen-3-8-27b',
    name: 'Qwen 3.8 27B',
    provider: 'venice.ai',
    created: 1786924800,
    type: 'text',
    context_length: 262144,
    is_favorite: false,
    description:
      'Native vision-language model for coding, research and long-horizon agentic tasks.',
    pricing: { prompt: 0.00000045, completion: 0.0000032 },
    capabilities: { supportsVision: true },
  },
  {
    id: 'gemini-4-neon',
    name: 'Gemini 4 Neon',
    provider: 'venice.ai',
    created: 1795046400,
    type: 'text',
    context_length: 1000000,
    is_favorite: false,
    description:
      "Google's low-latency model for coding, multi-step reasoning and multimodal understanding.",
    pricing: { prompt: 0.00000375, completion: 0.00001875 },
  },
  {
    id: 'qwen-4-35b-a3b',
    name: 'Qwen 4 35B A3B',
    provider: 'venice.ai',
    created: 1796342400,
    type: 'text',
    context_length: 500000,
    is_favorite: false,
    description:
      'Small mixture-of-experts model with about 3B active parameters. Fast and inexpensive.',
    pricing: { prompt: 0.00000004, completion: 0.0000003 },
  },
  {
    id: 'venice-uncensored-1-2',
    name: 'Venice Uncensored 1.2',
    provider: 'venice.ai',
    created: 1775001600,
    type: 'text',
    context_length: 128000,
    is_favorite: false,
    description: 'Designed for maximum creative freedom and authentic interaction.',
    pricing: { prompt: 0.0000002, completion: 0.0000009 },
  },
  {
    id: 'claude-opus-5-5',
    name: 'Claude Opus 5.5',
    provider: 'venice.ai',
    created: 1789689600,
    type: 'text',
    context_length: 1000000,
    is_favorite: false,
    description: "Anthropic's frontier model for agentic coding and long-running knowledge work.",
    pricing: {
      prompt: 0.000004,
      completion: 0.00002,
      cache_input: 0.0000002,
      cache_write: 0.000005,
    },
    capabilities: {
      supportsReasoning: true,
      optimizedForCode: true,
      supportsFunctionCalling: true,
    },
  },
  {
    id: 'openai-gpt-62-sol',
    name: 'GPT-6.2 Sol',
    provider: 'venice.ai',
    created: 1794873600,
    type: 'text',
    context_length: 1050000,
    is_favorite: false,
    description:
      "OpenAI's efficient, versatile model for everyday work and multistep agentic tasks.",
    pricing: { prompt: 0.000002, completion: 0.00001 },
    capabilities: {
      supportsVision: true,
      supportsReasoning: true,
      supportsFunctionCalling: true,
      supportsWebSearch: true,
    },
  },
  {
    id: 'deepseek-v4-1-flash-1017',
    name: 'DeepSeek v4.1 Flash (1017)',
    provider: 'venice.ai',
    created: 1792195200,
    type: 'text',
    context_length: 1000000,
    is_favorite: false,
    description: 'Efficient model with strong reasoning and tool-use skills.',
    pricing: { prompt: 0.0000003, completion: 0.0000012 },
    capabilities: { supportsFunctionCalling: true },
  },
]

// --- Mock Image Models ---

const MOCK_IMAGE_MODELS: ImageModel[] = [
  {
    id: 'muse-image',
    name: 'Muse Image',
    provider: 'venice.ai',
    created: 1788393600,
    type: 'image',
    is_favorite: false,
    pricing: { generation: 0.02, upscale_2x: 0.02, upscale_4x: 0.08 },
    constraints: {
      aspectRatios: ['1:1', '3:2', '16:9', '9:16', '3:4'],
      defaultAspectRatio: '1:1',
    },
  },
  {
    id: 'flux-3-1-image',
    name: 'Flux 3.1',
    provider: 'venice.ai',
    created: 1796342400,
    type: 'image',
    is_favorite: false,
    pricing: { resolutions: { '1K': 0.04, '2K': 0.07, '4K': 0.33 } },
    constraints: {
      resolutions: ['1K', '2K', '4K'],
      defaultResolution: '1K',
      aspectRatios: ['1:1', '16:9', '9:16'],
      defaultAspectRatio: '1:1',
    },
  },
  {
    id: 'krea-v2-large',
    name: 'Krea v2 Large',
    provider: 'venice.ai',
    created: 1779408000,
    type: 'image',
    is_favorite: false,
    pricing: { generation: 0.07 },
    constraints: {
      aspectRatios: ['1:1', '3:2', '16:9', '2:3', '9:16'],
      defaultAspectRatio: '1:1',
    },
  },
  {
    id: 'nano-banana-2-1',
    name: 'Nano Banana 2.1',
    provider: 'venice.ai',
    created: 1791244800,
    type: 'image',
    is_favorite: false,
    pricing: { resolutions: { '1K': 0.1, '2K': 0.14, '4K': 0.19 } },
    constraints: {
      resolutions: ['1K', '2K', '4K'],
      defaultResolution: '1K',
      aspectRatios: ['1:1', '16:9', '9:16'],
      defaultAspectRatio: '1:1',
    },
    supportsWebSearch: true,
  },
]

// --- Mock Video Models ---

const MOCK_VIDEO_MODELS: VideoModel[] = [
  {
    id: 'wan-3-0-pro-text-to-video',
    name: 'Wan 3.0 Pro (Text to Video)',
    provider: 'venice.ai',
    created: 1788825600,
    type: 'video',
    is_favorite: false,
    constraints: {
      model_type: 'text-to-video',
      durations: ['2s', '5s', '10s', '15s', '20s', '25s', '30s'],
      resolutions: ['1080p', '2k', '4k'],
      audio: true,
      audio_configurable: true,
    },
    model_sets: ['high_resolution', 'audio', 'long_duration'],
  },
  {
    id: 'wan-3-0-pro-image-to-video',
    name: 'Wan 3.0 Pro (Image to Video)',
    provider: 'venice.ai',
    created: 1788825600,
    type: 'video',
    is_favorite: false,
    constraints: {
      model_type: 'image-to-video',
      durations: ['2s', '5s', '10s', '15s', '20s', '25s', '30s'],
      resolutions: ['1080p', '2k', '4k'],
      audio: true,
      audio_configurable: true,
    },
    model_sets: ['high_resolution', 'audio', 'long_duration'],
  },
  {
    id: 'kling-v4-text-to-video',
    name: 'Kling 4.0',
    provider: 'venice.ai',
    created: 1792800000,
    type: 'video',
    is_favorite: false,
    constraints: {
      model_type: 'text-to-video',
      durations: ['3s', '5s', '10s', '15s', '30s'],
      resolutions: ['720p', '1080p', '4k'],
      audio: true,
    },
    model_sets: ['cinematic', 'photorealistic'],
  },
  {
    // Fictional: no current Venice video model has a past deprecation date.
    id: 'legacy-video-model',
    name: 'Legacy Video Model (Deprecated)',
    provider: 'venice.ai',
    created: 1700300000,
    type: 'video',
    is_favorite: false,
    deprecation: { date: '2026-02-18T00:00:00.000Z' },
    constraints: {
      model_type: 'text-to-video',
      durations: ['5s', '10s'],
      resolutions: ['480p', '720p'],
      audio: false,
    },
    model_sets: ['standard'],
  },
]

// --- Mock Inpaint Models ---

const MOCK_INPAINT_MODELS: InpaintModel[] = [
  {
    id: 'flux-3-1-image-edit',
    name: 'Flux 3.1',
    provider: 'venice.ai',
    created: 1796342400,
    type: 'inpaint',
    is_favorite: false,
    pricing: { generation: 0.04 },
    constraints: {
      aspectRatios: ['auto', '1:1', '16:9', '9:16'],
      combineImages: true,
    },
  },
  {
    id: 'qwen-image-3-edit',
    name: 'Qwen Image 3',
    provider: 'venice.ai',
    created: 1785888000,
    type: 'inpaint',
    is_favorite: false,
    pricing: { generation: 0.04 },
    constraints: {
      aspectRatios: ['auto', '1:1', '3:2', '3:4'],
    },
  },
]

// --- Mock Embedding Models ---

const MOCK_EMBEDDING_MODELS: EmbeddingModel[] = [
  {
    id: 'text-embedding-3-large',
    name: 'Text Embedding 3 Large',
    provider: 'venice.ai',
    created: 1776384000,
    type: 'embedding',
    is_favorite: false,
    description: 'High-dimensional embeddings for semantic search and clustering.',
    pricing: { input: 0.0000001625, output: 0.0000001625 },
  },
  {
    id: 'text-embedding-3-small',
    name: 'Text Embedding 3 Small',
    provider: 'venice.ai',
    created: 1776384000,
    type: 'embedding',
    is_favorite: false,
    description: 'Cost-efficient embeddings for lightweight retrieval.',
    pricing: { input: 0.000000025 },
  },
]

// --- Mock TTS Models ---

const MOCK_TTS_MODELS: TtsModel[] = [
  {
    id: 'tts-gradium-v1',
    name: 'Gradium TTS',
    provider: 'venice.ai',
    created: 1780617600,
    type: 'tts',
    is_favorite: false,
    description: 'Natural, low-latency voice generation.',
    pricing: { input: 0.0000475 },
    voices: [
      'Alice',
      'Davi',
      'Elise',
      'Emma',
      'Eva',
      'Jack',
      'Kent',
      'Leo',
      'Maximilian',
      'Mia',
      'Sergio',
      'Valentina',
    ],
  },
  {
    id: 'tts-qwen3-1-7b',
    name: 'Qwen 3 TTS 1.7B',
    provider: 'venice.ai',
    created: 1773100800,
    type: 'tts',
    is_favorite: false,
    description: 'Open-weight speech model that trades some speed for higher-quality speech.',
    pricing: { input: 0.0001125 },
    voices: ['Aiden', 'Dylan', 'Eric', 'Ono_Anna', 'Ryan', 'Serena', 'Sohee', 'Uncle_Fu', 'Vivian'],
  },
]

// --- Mock ASR Models ---

const MOCK_ASR_MODELS: AsrModel[] = [
  {
    id: 'stt-xai-v1',
    name: 'xAI Speech to Text v1',
    provider: 'venice.ai',
    created: 1776470400,
    type: 'asr',
    is_favorite: false,
    description: 'Transcribes recorded audio, with a language hint and word-level timestamps.',
    pricing: { per_audio_second: 0.00003148 },
  },
]

// --- Mock Upscale Models ---

const MOCK_UPSCALE_MODELS: UpscaleModel[] = [
  {
    id: 'upscaler',
    name: 'Upscaler',
    provider: 'venice.ai',
    created: 1744453050,
    type: 'upscale',
    is_favorite: false,
    description: 'Enlarges an image 2x to 4x, up to 4096×4096 pixels.',
    pricing: { generation: 0.01 },
  },
  {
    id: 'example-upscaler-pro',
    name: 'Example Upscaler Pro',
    provider: 'venice.ai',
    created: 1700100000,
    type: 'upscale',
    is_favorite: false,
    description: 'Premium 4x upscale with detail reconstruction.',
    pricing: { generation: 0.12 },
  },
]

// --- Models with special badges (privacy, beta, offline) ---

const MOCK_MODELS_WITH_BADGES: TextModel[] = [
  {
    id: 'private-model',
    name: 'Private Reasoning Model',
    provider: 'venice.ai',
    created: 1766534400,
    type: 'text',
    context_length: 128000,
    is_favorite: false,
    description: 'End-to-end encrypted inference with zero data retention.',
    pricing: { prompt: 0.000002, completion: 0.000008 },
    privacy: 'private',
    capabilities: { supportsReasoning: true },
  },
  {
    id: 'anon-model',
    name: 'Anonymized Chat Model',
    provider: 'venice.ai',
    created: 1765584000,
    type: 'text',
    context_length: 64000,
    is_favorite: false,
    description: 'Anonymized request routing — no PII stored.',
    pricing: { prompt: 0.0000005, completion: 0.000002 },
    privacy: 'anonymized',
  },
  {
    id: 'beta-vision-model',
    name: 'Vision Beta 2.0',
    provider: 'venice.ai',
    created: 1768521600,
    type: 'text',
    context_length: 198000,
    is_favorite: true,
    description: 'Experimental multimodal model with video understanding.',
    pricing: { prompt: 0.000001, completion: 0.000004 },
    betaModel: true,
    capabilities: { supportsVision: true, supportsReasoning: true },
  },
  {
    id: 'offline-model',
    name: 'Legacy LLM (Offline)',
    provider: 'venice.ai',
    created: 1700000000,
    type: 'text',
    context_length: 32000,
    is_favorite: false,
    description: 'This model is currently unavailable.',
    pricing: { prompt: 0.0000001, completion: 0.0000005 },
    offline: true,
  },
]

// --- Models with deprecation ---

/** About six months from now, so the deprecating row never slips into the past. */
const FUTURE_DEPRECATION_DATE = new Date(Date.now() + 182 * 24 * 60 * 60 * 1000).toISOString()

const MOCK_DEPRECATED_TEXT_MODELS: TextModel[] = [
  ...MOCK_MODELS.slice(0, 3),
  {
    id: 'old-model-deprecated',
    name: 'Legacy Chat Model (Deprecated)',
    provider: 'venice.ai',
    created: 1700000000,
    type: 'text',
    context_length: 128000,
    is_favorite: false,
    description: 'This model has been deprecated and will be removed.',
    pricing: { prompt: 0.000005, completion: 0.000015 },
    deprecation: { date: '2025-12-01T00:00:00.000Z' },
  },
  {
    // Real model; Venice retires it on 2027-04-01. The date here is relative to now so
    // the row always shows as deprecating rather than deprecated.
    id: 'openai-gpt-53-codex',
    name: 'GPT-5.3 Codex',
    provider: 'venice.ai',
    created: 1771891200,
    type: 'text',
    context_length: 400000,
    is_favorite: false,
    description: 'Scheduled for deprecation — migrate to a newer model.',
    pricing: { prompt: 0.00000175, completion: 0.000014 },
    deprecation: { date: FUTURE_DEPRECATION_DATE },
  },
]

// --- Venice Live Story Base URL ---
const VENICE_BASE_URL = 'https://api.venice.ai/api/v1'

// ─── Meta ────────────────────────────────────────────────────────────────────

const meta: Meta<typeof ModelSelector> = {
  title: 'Components/ModelSelector',
  component: ModelSelector,
  parameters: {
    layout: 'centered',
  },
  decorators: [
    (Story) => (
      <div style={{ width: 320, padding: 24 }}>
        <Story />
      </div>
    ),
  ],
  tags: ['autodocs'],
}
export default meta

type Story = StoryObj<typeof ModelSelector>

// ─── Core Stories ────────────────────────────────────────────────────────────

/** Default state with static mock models and controlled selection. Shows full model details on select. */
export const Default: Story = {
  render: () => {
    const [value, setValue] = useState('')
    const [selectedModel, setSelectedModel] = useState<AnyModel | null>(null)
    return (
      <>
        <ModelSelector
          models={MOCK_MODELS}
          value={value}
          onChange={(id, model) => {
            setValue(id)
            setSelectedModel(model)
          }}
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
        {selectedModel && (
          <pre style={{ marginTop: 8, fontSize: 10, color: '#888', whiteSpace: 'pre-wrap' }}>
            {JSON.stringify(selectedModel, null, 2)}
          </pre>
        )}
      </>
    )
  },
}

/** Pre-selected model on mount. */
export const WithPreselectedModel: Story = {
  render: () => {
    const [value, setValue] = useState('z-ai-glm-5-3')
    return <ModelSelector models={MOCK_MODELS} value={value} onChange={setValue} />
  },
}

/** System Default selection. */
export const SystemDefault: Story = {
  render: () => {
    const [value, setValue] = useState<string>(SYSTEM_DEFAULT_VALUE)
    return <ModelSelector models={MOCK_MODELS} value={value} onChange={setValue} />
  },
}

/** Hide the "Use System Default" option. */
export const HideSystemDefault: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <ModelSelector
        models={MOCK_MODELS}
        value={value}
        onChange={setValue}
        showSystemDefault={false}
      />
    )
  },
}

/** Custom placeholder text. */
export const CustomPlaceholder: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <ModelSelector
        models={MOCK_MODELS}
        value={value}
        onChange={setValue}
        placeholder="Choose an AI model..."
      />
    )
  },
}

/** Controlled sort order (defaults to "created"). */
export const SortByNewest: Story = {
  render: () => {
    const [value, setValue] = useState('')
    const [sort, setSort] = useState<'name' | 'created'>('created')
    return (
      <>
        <ModelSelector
          models={MOCK_MODELS}
          value={value}
          onChange={setValue}
          sortOrder={sort}
          onSortChange={setSort}
        />
        <p style={{ marginTop: 8, fontSize: 11, color: '#888' }}>
          Sort: <code>{sort}</code>
        </p>
      </>
    )
  },
}

/** Controlled favorites with external state. */
export const ControlledFavorites: Story = {
  render: () => {
    const [value, setValue] = useState('')
    const [favorites, setFavorites] = useState<Set<string>>(
      new Set(['z-ai-glm-5-3', 'deepseek-v4-pro-0813']),
    )

    const modelsWithFavs = MOCK_MODELS.map((m) => ({
      ...m,
      is_favorite: favorites.has(m.id),
    }))

    return (
      <>
        <ModelSelector
          models={modelsWithFavs}
          value={value}
          onChange={setValue}
          onToggleFavorite={(id) =>
            setFavorites((prev) => {
              const next = new Set(prev)
              next.has(id) ? next.delete(id) : next.add(id)
              return next
            })
          }
        />
        <p style={{ marginTop: 8, fontSize: 11, color: '#888' }}>
          Favorites: <code>{[...favorites].join(', ')}</code>
        </p>
      </>
    )
  },
}

/** Empty state — no models provided. */
export const EmptyState: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return <ModelSelector models={[]} value={value} onChange={setValue} />
  },
}

/** Loading state via a base URL that will trigger the hook's loading indicator. */
export const LoadingState: Story = {
  // Hits the network; excluded from `npm test` to keep tests hermetic
  tags: ['!test'],
  render: () => {
    const [value, setValue] = useState('')
    return (
      <ModelSelector baseUrl="https://httpbin.org/delay/30" value={value} onChange={setValue} />
    )
  },
}

/** Error state via an invalid API endpoint. */
export const ErrorState: Story = {
  // Hits the network; excluded from `npm test` to keep tests hermetic
  tags: ['!test'],
  render: () => {
    const [value, setValue] = useState('')
    return (
      <ModelSelector baseUrl="https://httpbin.org/status/500" value={value} onChange={setValue} />
    )
  },
}

// ─── Layout Variants ─────────────────────────────────────────────────────────

/** Popover opens upward. */
export const PopoverTop: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <div style={{ marginTop: 300 }}>
        <ModelSelector models={MOCK_MODELS} value={value} onChange={setValue} side="top" />
      </div>
    )
  },
}

/** Wide container to test responsive behavior. */
export const WideContainer: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 600, padding: 24 }}>
        <Story />
      </div>
    ),
  ],
  render: () => {
    const [value, setValue] = useState('')
    return <ModelSelector models={MOCK_MODELS} value={value} onChange={setValue} />
  },
}

/** Dark mode preview (applies `.dark` class to parent). */
export const DarkMode: Story = {
  decorators: [
    (Story) => (
      <div
        className="dark"
        style={{
          width: 320,
          padding: 24,
          backgroundColor: 'hsl(222.2 84% 4.9%)',
          borderRadius: 8,
        }}
      >
        <Story />
      </div>
    ),
  ],
  render: () => {
    const [value, setValue] = useState('deepseek-v4-pro-0813')
    return <ModelSelector models={MOCK_MODELS} value={value} onChange={setValue} />
  },
}

/** Minimal models — only 2 options without pricing or descriptions. */
export const MinimalModels: Story = {
  render: () => {
    const [value, setValue] = useState('')
    const minimal: TextModel[] = [
      {
        id: 'model-a',
        name: 'Model A',
        provider: 'custom',
        created: 1700000000,
        type: 'text',
        context_length: 0,
        pricing: {},
        is_favorite: false,
      },
      {
        id: 'model-b',
        name: 'Model B',
        provider: 'custom',
        created: 1700000000,
        type: 'text',
        context_length: 0,
        pricing: {},
        is_favorite: false,
      },
    ]
    return <ModelSelector models={minimal} value={value} onChange={setValue} />
  },
}

// ─── Capabilities & Badges ───────────────────────────────────────────────────

/** Text models with capability badges (vision, reasoning, code, functions). */
export const WithCapabilities: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ModelSelector models={MOCK_MODELS} value={value} onChange={setValue} />
        <p style={{ marginTop: 8, fontSize: 11, color: '#888' }}>
          Hover over models to see capability badges in the tooltip.
        </p>
      </>
    )
  },
}

/** Models with privacy, beta, and offline badges. */
export const WithBadges: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ModelSelector
          models={MOCK_MODELS_WITH_BADGES}
          value={value}
          onChange={setValue}
          placeholder="Select badged model..."
        />
        <p style={{ marginTop: 8, fontSize: 11, color: '#888' }}>
          Hover for Private, Anonymized, Beta, Offline badges.
        </p>
      </>
    )
  },
}

// ─── Deprecation ─────────────────────────────────────────────────────────────

/** Text models with past and future deprecation dates. */
export const DeprecatedTextModels: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ModelSelector models={MOCK_DEPRECATED_TEXT_MODELS} value={value} onChange={setValue} />
        <p style={{ marginTop: 8, fontSize: 11, color: '#888' }}>
          Warning badges visible on deprecated/deprecating models.
        </p>
      </>
    )
  },
}

/** showDeprecated=false filters out past-deprecated models entirely. */
export const HideDeprecated: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ModelSelector
          models={MOCK_DEPRECATED_TEXT_MODELS}
          value={value}
          onChange={setValue}
          showDeprecated={false}
        />
        <p style={{ marginTop: 8, fontSize: 11, color: '#888' }}>
          Past-deprecated models are hidden. Future-deprecating models remain.
        </p>
      </>
    )
  },
}

// ─── Typed Selectors ─────────────────────────────────────────────────────────

/** TextModelSelector — pre-filtered to type="text". */
export const TextModels: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <TextModelSelector
          models={MOCK_MODELS}
          value={value}
          onChange={setValue}
          placeholder="Select text model..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}

/** ImageModelSelector with mock image models. */
export const ImageModels: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ImageModelSelector
          models={MOCK_IMAGE_MODELS}
          value={value}
          onChange={setValue}
          placeholder="Select image model..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}

/** VideoModelSelector with mock video models. */
export const VideoModels: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <VideoModelSelector
          models={MOCK_VIDEO_MODELS}
          value={value}
          onChange={setValue}
          placeholder="Select video model..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}

/** VideoModelSelector showing deprecated models. */
export const WithDeprecatedModels: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <VideoModelSelector
        models={MOCK_VIDEO_MODELS}
        value={value}
        onChange={setValue}
        placeholder="Select video model..."
        showDeprecated
      />
    )
  },
}

// ─── Additional Model Types ──────────────────────────────────────────────────

/** Inpaint models with pricing and constraint details. */
export const InpaintModels: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ModelSelector
          models={MOCK_INPAINT_MODELS}
          value={value}
          onChange={setValue}
          placeholder="Select inpaint model..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}

/** Embedding models with per-token pricing. */
export const EmbeddingModels: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ModelSelector
          models={MOCK_EMBEDDING_MODELS}
          value={value}
          onChange={setValue}
          placeholder="Select embedding model..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}

/** TTS models with voice counts. */
export const TtsModels: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ModelSelector
          models={MOCK_TTS_MODELS}
          value={value}
          onChange={setValue}
          placeholder="Select TTS model..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}

/** ASR (speech recognition) models with per-second pricing. */
export const AsrModels: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ModelSelector
          models={MOCK_ASR_MODELS}
          value={value}
          onChange={setValue}
          placeholder="Select ASR model..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}

/** Upscale models with flat pricing. */
export const UpscaleModels: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ModelSelector
          models={MOCK_UPSCALE_MODELS}
          value={value}
          onChange={setValue}
          placeholder="Select upscale model..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}

// ─── All Types Mixed ─────────────────────────────────────────────────────────

/** ModelSelector with ALL 8 model types mixed together. */
export const AllTypes: Story = {
  render: () => {
    const [value, setValue] = useState('')
    const allModels: AnyModel[] = [
      ...MOCK_MODELS,
      ...MOCK_IMAGE_MODELS,
      ...MOCK_VIDEO_MODELS,
      ...MOCK_INPAINT_MODELS,
      ...MOCK_EMBEDDING_MODELS,
      ...MOCK_TTS_MODELS,
      ...MOCK_ASR_MODELS,
      ...MOCK_UPSCALE_MODELS,
    ]
    return (
      <>
        <ModelSelector
          models={allModels}
          value={value}
          onChange={setValue}
          placeholder="Select any model..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
          <br />
          Total models: <code>{allModels.length}</code>
        </p>
      </>
    )
  },
}

/**
 * In-menu type filter chip.
 *
 * When the catalog contains 2+ distinct model types and the `type` prop is
 * unset, the popover header shows a "Filter: All" chip next to the sort
 * button. Clicking it opens a small menu of types present in the catalog.
 */
export const TypeFilter: Story = {
  render: () => {
    const [value, setValue] = useState('')
    const allModels: AnyModel[] = [
      ...MOCK_MODELS,
      ...MOCK_IMAGE_MODELS,
      ...MOCK_VIDEO_MODELS,
      ...MOCK_TTS_MODELS,
    ]
    return (
      <>
        <ModelSelector
          models={allModels}
          value={value}
          onChange={setValue}
          placeholder="Click to filter by type..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Open the popover and click the "Filter" chip to narrow by type.
        </p>
      </>
    )
  },
}

// ─── Large List ──────────────────────────────────────────────────────────────

const LARGE_LIST_SIZE = 400
const MID_ROW = LARGE_LIST_SIZE / 2
const LARGE_LIST_SOURCE: AnyModel[] = [
  ...MOCK_MODELS,
  ...MOCK_IMAGE_MODELS,
  ...MOCK_VIDEO_MODELS,
  ...MOCK_INPAINT_MODELS,
  ...MOCK_EMBEDDING_MODELS,
  ...MOCK_TTS_MODELS,
  ...MOCK_ASR_MODELS,
  ...MOCK_UPSCALE_MODELS,
  ...MOCK_MODELS_WITH_BADGES,
]
/** The mock catalog cycled to LARGE_LIST_SIZE rows, with unique ids and names. */
const LARGE_LIST_MODELS: AnyModel[] = Array.from({ length: LARGE_LIST_SIZE }, (_, i) => {
  const base = LARGE_LIST_SOURCE[i % LARGE_LIST_SOURCE.length]!
  const round = Math.floor(i / LARGE_LIST_SOURCE.length)
  return { ...base, id: `${base.id}~${round}`, name: `${base.name} #${round}`, is_favorite: false }
})

/** Off-screen rows use `content-visibility: auto`; this neutralises it for comparison. */
const CONTENT_VISIBILITY_OFF_CSS =
  '.oms-popover-content [cmdk-item] { content-visibility: visible !important; contain-intrinsic-size: none !important; }'

const nextFrames = async (count = 2) => {
  for (let i = 0; i < count; i++) await new Promise((resolve) => requestAnimationFrame(resolve))
}

/**
 * 400 rows. Also a browser test: off-screen rows skip rendering via
 * `content-visibility`, and the list must scroll, navigate and filter exactly
 * as it does with every row rendered.
 */
export const LargeList: Story = {
  render: () => {
    const [value, setValue] = useState('')
    return (
      <ModelSelector
        models={LARGE_LIST_MODELS}
        value={value}
        onChange={setValue}
        storageKey="oms-story-large-list"
      />
    )
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('combobox'))
    const listbox = await screen.findByRole('listbox')
    const input = screen.getByPlaceholderText('Search models...')
    const options = () => Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]'))
    const modelRows = () =>
      options().filter((el) => el.getAttribute('data-value') !== SYSTEM_DEFAULT_VALUE)
    const isInside = (el: HTMLElement) => {
      const row = el.getBoundingClientRect()
      const list = listbox.getBoundingClientRect()
      return row.top >= list.top - 1 && row.bottom <= list.bottom + 1
    }
    const typeAndSettle = async (query: string) => {
      await userEvent.type(input, query)
      await waitFor(() => expect(modelRows().length).toBeLessThan(LARGE_LIST_SIZE))
      await nextFrames()
      return modelRows()
    }
    const clearAndSettle = async () => {
      await userEvent.clear(input)
      await waitFor(() => expect(modelRows()).toHaveLength(LARGE_LIST_SIZE))
      await nextFrames()
    }

    await waitFor(() => expect(modelRows()).toHaveLength(LARGE_LIST_SIZE))
    await nextFrames()

    // The rule is live on model rows (otherwise the checks below prove nothing)
    // and not on the system-default row.
    await expect(getComputedStyle(modelRows()[MID_ROW]!).contentVisibility).toBe('auto')
    // em resolves against the row's 11px font-size: 2.6em + 2px = 30.6px.
    await expect(getComputedStyle(modelRows()[MID_ROW]!).fontSize).toBe('11px')
    await expect(getComputedStyle(modelRows()[MID_ROW]!).containIntrinsicBlockSize).toContain(
      '30.6px',
    )
    const systemRow = listbox.querySelector<HTMLElement>(`[data-value="${SYSTEM_DEFAULT_VALUE}"]`)!
    await expect(getComputedStyle(systemRow).contentVisibility).toBe('visible')

    // Measured on a fresh open, before any off-screen row has rendered.
    const scrollHeightWithRule = listbox.scrollHeight

    // ArrowDown x20 moves the selection and scrolls it into view at its real size.
    const selectedIndex = () => options().findIndex((el) => el.dataset.selected === 'true')
    const start = selectedIndex()
    await userEvent.keyboard('{ArrowDown>20/}')
    await waitFor(() => expect(selectedIndex()).toBe(start + 20))
    await nextFrames()
    const selected = options()[start + 20]!
    await expect(selected).toHaveAttribute('aria-selected', 'true')
    await expect(listbox.scrollTop).toBeGreaterThan(0)
    await expect(isInside(selected)).toBe(true)
    await expect(selected.getBoundingClientRect().height).toBeGreaterThan(40)

    // End jumps to the last row (never rendered until now) and Home back to the first.
    // Deprecated models sort last, so End lands among badge rows. Their
    // neighbours render a few frames after the jump; if their placeholder were
    // shorter than their real height they would grow then and push the last
    // row partly out of view, so wait well past that before checking.
    await userEvent.keyboard('{End}')
    await waitFor(() => expect(selectedIndex()).toBe(options().length - 1))
    await nextFrames(10)
    const last = options()[options().length - 1]!
    await expect(last).toHaveAttribute('aria-selected', 'true')
    await expect(last).toHaveClass('oms-deprecated')
    // A badge row's two lines: 1.3em meta + 2px gap + 17px name line (the 13px
    // badge plus its 4px margin) = 33.3px.
    await expect(getComputedStyle(last).containIntrinsicBlockSize).toContain('33.3px')
    await expect(isInside(last)).toBe(true)
    await expect(last.getBoundingClientRect().height).toBeGreaterThan(40)
    // Rendering the rows around the end did not change the list's height.
    await expect(Math.abs(listbox.scrollHeight - scrollHeightWithRule)).toBeLessThanOrEqual(1)
    await userEvent.keyboard('{Home}')
    // Home lands on the first option overall (the system-default row sits above the models).
    await waitFor(() => expect(selectedIndex()).toBe(0))
    await nextFrames()
    await expect(options()[0]).toHaveAttribute('aria-selected', 'true')
    await expect(isInside(options()[0]!)).toBe(true)

    // Typing filters and selects the first match. (The list keeps its scroll
    // offset while filtering, with or without the rule.) Scrolled back to the
    // top, the first match is in view and rendered at its real size.
    const query = 'flux'
    const matches = await typeAndSettle(query)
    await expect(matches.length).toBeGreaterThan(0)
    await expect(matches[0]).toHaveAttribute('aria-selected', 'true')
    listbox.scrollTop = 0
    await nextFrames()
    await expect(isInside(matches[0]!)).toBe(true)
    await expect(matches[0]!.getBoundingClientRect().height).toBeGreaterThan(40)
    await clearAndSettle()

    // Same list with every row rendered: scroll height within 1%, same matches.
    const style = document.createElement('style')
    style.textContent = CONTENT_VISIBILITY_OFF_CSS
    document.head.append(style)
    try {
      await nextFrames()
      await expect(getComputedStyle(modelRows()[MID_ROW]!).contentVisibility).toBe('visible')
      const scrollHeightWithout = listbox.scrollHeight
      const drift = Math.abs(scrollHeightWithRule - scrollHeightWithout) / scrollHeightWithout
      await expect(drift).toBeLessThan(0.01)
      await expect(await typeAndSettle(query)).toHaveLength(matches.length)
      await clearAndSettle()
    } finally {
      style.remove()
    }
  },
}

// ─── Portal Container ────────────────────────────────────────────────────────

const near = (actual: number, expected: number) => Math.abs(actual - expected) <= 1
const CUSTOM_ACCENT = '0 100% 50%'
const accentOf = (el: HTMLElement) => getComputedStyle(el).getPropertyValue('--oms-accent').trim()

/**
 * `portalContainer` inside a `.dark` wrapper that clips (`overflow: hidden`)
 * and creates a containing block for fixed elements (`transform`). The popover
 * and tooltip render inside the wrapper, take its dark theme, its custom
 * `--oms-accent` and its `--oms-popover-width`, and stay positioned against
 * the trigger.
 */
export const PortalContainerInDarkTransformedWrapper: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => {
    const [value, setValue] = useState('')
    const [container, setContainer] = useState<HTMLElement | null>(null)
    return (
      <div
        data-testid="dark-wrapper"
        className="dark"
        style={
          {
            overflow: 'hidden',
            transform: 'translateZ(0)',
            width: 640,
            height: 560,
            padding: 16,
            boxSizing: 'border-box',
            backgroundColor: 'hsl(222.2 84% 4.9%)',
            '--oms-popover-width': '420px',
            '--oms-accent': CUSTOM_ACCENT,
          } as CSSProperties
        }
      >
        <ModelSelector
          models={MOCK_MODELS}
          value={value}
          onChange={setValue}
          portalContainer={container}
        />
        <div data-testid="portal-container" ref={setContainer} />
      </div>
    )
  },
  play: async ({ canvas, userEvent }) => {
    const wrapper = canvas.getByTestId('dark-wrapper')
    const container = canvas.getByTestId('portal-container')
    const trigger = canvas.getByRole('combobox')
    await userEvent.click(trigger)
    const listbox = await screen.findByRole('listbox')
    const popover = listbox.closest<HTMLElement>('.oms-popover-content')!
    await expect(container.contains(popover)).toBe(true)
    await nextFrames()

    // The wrapper's own variable reaches the popover; the ones it leaves unset
    // fall back to the dark defaults.
    await expect(accentOf(popover)).toBe(CUSTOM_ACCENT)
    await expect(getComputedStyle(popover).backgroundColor).toBe('rgb(2, 8, 23)')
    const t = trigger.getBoundingClientRect()
    const p = popover.getBoundingClientRect()
    const w = wrapper.getBoundingClientRect()
    await expect(near(p.top, t.bottom + 4)).toBe(true)
    await expect(near(p.left, t.left)).toBe(true)
    await expect(p.top >= w.top && p.left >= w.left).toBe(true)
    await expect(p.bottom <= w.bottom && p.right <= w.right).toBe(true)
    await expect(p.width).toBe(420)

    const rowTrigger = listbox.querySelector<HTMLElement>('.oms-tooltip-trigger')!
    await userEvent.hover(rowTrigger)
    const tooltip = await screen.findByRole('tooltip')
    await expect(container.contains(tooltip)).toBe(true)
    await nextFrames()
    await expect(accentOf(tooltip)).toBe(CUSTOM_ACCENT)
    await expect(getComputedStyle(tooltip).backgroundColor).toBe('rgb(2, 8, 23)')
    const r = rowTrigger.getBoundingClientRect()
    const tip = tooltip.getBoundingClientRect()
    await expect(near(tip.top, r.top)).toBe(true)
    await expect(near(tip.left, r.right + 5) || near(tip.left, r.left - tip.width - 5)).toBe(true)
  },
}

/**
 * `portalContainer` in a plain, unthemed element. The popover keeps the light
 * defaults and the default width: the trigger width, at least 300px.
 */
export const PortalContainerUnthemed: Story = {
  render: () => {
    const [value, setValue] = useState('')
    const [container, setContainer] = useState<HTMLElement | null>(null)
    return (
      <div>
        <ModelSelector
          models={MOCK_MODELS}
          value={value}
          onChange={setValue}
          portalContainer={container}
        />
        <div data-testid="portal-container" ref={setContainer} />
      </div>
    )
  },
  play: async ({ canvas, userEvent }) => {
    const container = canvas.getByTestId('portal-container')
    const trigger = canvas.getByRole('combobox')
    await userEvent.click(trigger)
    const listbox = await screen.findByRole('listbox')
    const popover = listbox.closest<HTMLElement>('.oms-popover-content')!
    await expect(container.contains(popover)).toBe(true)
    await nextFrames()
    await expect(getComputedStyle(popover).backgroundColor).toBe('rgb(255, 255, 255)')
    const expected = Math.max(trigger.getBoundingClientRect().width, 300)
    await expect(near(popover.getBoundingClientRect().width, expected)).toBe(true)
  },
}

/**
 * `portalContainer` inside a 720×300 wrapper that really clips the fixed
 * tooltip (`overflow: hidden` plus a `transform`, which makes it the tooltip's
 * containing block), with the selector against the wrapper's right edge. A row
 * tooltip placed against the viewport alone would run past the wrapper's right
 * and bottom edges; it flips left and shifts up to stay inside the wrapper.
 */
export const TooltipInClippedContainer: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => {
    const [value, setValue] = useState('')
    const [container, setContainer] = useState<HTMLElement | null>(null)
    return (
      <div
        data-testid="clip-wrapper"
        style={{
          overflow: 'hidden',
          transform: 'translateZ(0)',
          width: 720,
          height: 300,
          margin: 40,
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'flex-start',
          outline: '1px dashed #888',
        }}
      >
        <div style={{ width: 320 }}>
          <ModelSelector
            models={MOCK_MODELS}
            value={value}
            onChange={setValue}
            portalContainer={container}
          />
          <div data-testid="portal-container" ref={setContainer} />
        </div>
      </div>
    )
  },
  play: async ({ canvas, userEvent }) => {
    const wrapper = canvas.getByTestId('clip-wrapper')
    const container = canvas.getByTestId('portal-container')
    await userEvent.click(canvas.getByRole('combobox'))
    const listbox = await screen.findByRole('listbox')
    await nextFrames()

    // The last row fully inside both the listbox's visible area and the wrapper.
    const w = wrapper.getBoundingClientRect()
    const l = listbox.getBoundingClientRect()
    const rows = Array.from(listbox.querySelectorAll<HTMLElement>('.oms-tooltip-trigger'))
    const visible = rows.filter((row) => {
      const r = row.getBoundingClientRect()
      return r.top >= Math.max(w.top, l.top) && r.bottom <= Math.min(w.bottom, l.bottom)
    })
    await expect(visible.length).toBeGreaterThan(0)
    const rowTrigger = visible[visible.length - 1]!

    await userEvent.hover(rowTrigger)
    const tooltip = await screen.findByRole('tooltip')
    await expect(container.contains(tooltip)).toBe(true)
    await nextFrames()
    const r = rowTrigger.getBoundingClientRect()
    const tip = tooltip.getBoundingClientRect()
    // Placed right of the row and level with it, the tooltip would leave the wrapper.
    await expect(r.right + 5 + tip.width > w.right).toBe(true)
    await expect(r.top + tip.height > w.bottom).toBe(true)
    // Flipped left and shifted up, it lies inside the wrapper.
    await expect(near(tip.right, r.left - 5)).toBe(true)
    await expect(tip.left >= w.left && tip.top >= w.top).toBe(true)
    await expect(tip.right <= w.right && tip.bottom <= w.bottom).toBe(true)
  },
}

// ─── Venice Live ─────────────────────────────────────────────────────────────

/** Live Venice.ai API — fetches real models from the Venice endpoint. No API key needed for model discovery. */
export const VeniceLive: Story = {
  // Hits the network; excluded from `npm test` to keep tests hermetic
  tags: ['!test'],
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ModelSelector baseUrl={VENICE_BASE_URL} value={value} onChange={setValue} />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}

/** Venice Live — all model types (no type filter). */
export const VeniceLiveAllTypes: Story = {
  // Hits the network; excluded from `npm test` to keep tests hermetic
  tags: ['!test'],
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ModelSelector
          baseUrl={VENICE_BASE_URL}
          value={value}
          onChange={setValue}
          placeholder="Select any model (Venice Live)..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}

/** Venice Live — text models only. */
export const VeniceLiveTextModels: Story = {
  // Hits the network; excluded from `npm test` to keep tests hermetic
  tags: ['!test'],
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <TextModelSelector
          baseUrl={VENICE_BASE_URL}
          value={value}
          onChange={setValue}
          placeholder="Select text model (Venice Live)..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}

/** Venice Live — image models only. */
export const VeniceLiveImageModels: Story = {
  // Hits the network; excluded from `npm test` to keep tests hermetic
  tags: ['!test'],
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <ImageModelSelector
          baseUrl={VENICE_BASE_URL}
          value={value}
          onChange={setValue}
          placeholder="Select image model (Venice Live)..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}

/** Venice Live — video models only. */
export const VeniceLiveVideoModels: Story = {
  // Hits the network; excluded from `npm test` to keep tests hermetic
  tags: ['!test'],
  render: () => {
    const [value, setValue] = useState('')
    return (
      <>
        <VideoModelSelector
          baseUrl={VENICE_BASE_URL}
          value={value}
          onChange={setValue}
          placeholder="Select video model (Venice Live)..."
        />
        <p style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
          Selected: <code>{value || 'none'}</code>
        </p>
      </>
    )
  },
}
