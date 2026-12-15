# open-model-selector

[![npm version](https://img.shields.io/npm/v/open-model-selector)](https://www.npmjs.com/package/open-model-selector) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT) [![TypeScript](https://img.shields.io/badge/TypeScript-6.0-blue.svg)](https://www.typescriptlang.org/)

### An accessible, themeable React model-selector combobox for any OpenAI-compatible API — with first-class [Venice.ai](https://venice.ai) support.

<p align="center">
  <img src="https://raw.githubusercontent.com/sethbang/open-model-selector/main/screenshots/main.png" alt="open-model-selector screenshot showing auto-discovery, code snippet, and the model selector popover" width="50%" />
</p>

> Drop it into your app to let users search, filter, and pick from Venice's frontier model catalog (GPT-6.2 Sol, Claude Opus 5.5, Gemini 4 Neon, GLM 5.3, Qwen 4 Max, and more) or any other `/v1/models` endpoint.
> <br />

## Table of Contents

- [Features](#features)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [API Reference](#api-reference)
- [TypeScript](#typescript)
- [Customization](#customization)
- [Stability](#stability)
- [Framework Integration](#framework-integration)
- [Development](#development)
- [License](#license)
- [Links](#links)

## Features

- **First-class [Venice.ai](https://venice.ai) support** — full normalizer for Venice's rich `model_spec` format including capabilities, privacy levels, traits, and per-type pricing across hundreds of models
- **Any OpenAI-compatible endpoint** — also works out of the box with OpenAI, OpenRouter, and more
- **Accessible combobox** with its own listbox and keyboard handling, in a [Radix Popover](https://www.radix-ui.com/primitives/docs/components/popover)
- **Managed or controlled mode** — auto-fetch models from an API, or pass them in directly
- **Search**: fuzzy matching on name, ID, provider and type, ranked above description matches. Description text matches when every search word appears in it, in any order.
- **Favorites** with `localStorage` persistence or external state control
- **Sorting** by name (A–Z) or newest
- **"Use System Default"** sentinel option for fallback behavior
- **9 model types**: text, image, video, inpaint, embedding, TTS, ASR, upscale, rerank
- **Specialized selectors**: `<TextModelSelector>`, `<ImageModelSelector>`, `<VideoModelSelector>`
- **Built-in normalizers** for Venice.ai, OpenAI, OpenRouter, Together AI, Vercel AI Gateway, Mistral, Groq, Cerebras, Nvidia NIM, DeepSeek, SambaNova, and Helicone response shapes
- **Scoped CSS** with `--oms-` custom property prefix — never pollutes host styles
- **Dark mode** via `prefers-color-scheme` and `.dark` class
- **Full TypeScript types** exported
- **Dual CJS/ESM output** with sourcemaps
- **React 18 and 19** support

### Check out the [demo here!](https://sethbang.github.io/open-model-selector-demo/)

## Installation

### Install the package

```bash
npm install open-model-selector
```

```bash
yarn add open-model-selector
```

```bash
pnpm add open-model-selector
```

### Peer dependencies

The following peer dependencies are required and must be installed separately:

| Package                   | Version                |
| ------------------------- | ---------------------- |
| `react`                   | `^18.0.0 \|\| ^19.0.0` |
| `react-dom`               | `^18.0.0 \|\| ^19.0.0` |
| `@radix-ui/react-popover` | `^1.1.15`              |

Install the non-React peer dependency (React and React DOM are typically already in your project):

```bash
# npm
npm install @radix-ui/react-popover
# yarn
yarn add @radix-ui/react-popover
# pnpm
pnpm add @radix-ui/react-popover
```

Upgrading from 0.5.x? `cmdk` is no longer a peer dependency. See [MIGRATION.md](MIGRATION.md#cmdk-peer).

> **React 18 users:** React 18 does not bundle its own TypeScript types. If you're using TypeScript with React 18, ensure `@types/react` and `@types/react-dom` are installed in your project.

### CSS import

You must import the stylesheet for the component to render correctly:

```tsx
import 'open-model-selector/styles.css'
```

> Import this once in your app's entry point or layout component.

### Node.js requirement

Node.js **>=20** is required.

---

## Quick Start

### Managed Mode (API Fetch)

The simplest way to use the component — point it at [Venice.ai](https://venice.ai) (or any OpenAI-compatible endpoint) and it handles the rest:

```tsx
import { useState } from 'react'
import { ModelSelector } from 'open-model-selector'
import type { AnyModel } from 'open-model-selector'
import 'open-model-selector/styles.css'

function App() {
  const [modelId, setModelId] = useState<string>('')
  const [selectedModel, setSelectedModel] = useState<AnyModel | null>(null)

  return (
    <ModelSelector
      baseUrl="https://api.venice.ai/api/v1"
      apiKey="your-api-key"
      value={modelId}
      onChange={(id, model) => {
        setModelId(id)
        setSelectedModel(model) // full model object, or null for system default
      }}
    />
  )
}
```

> The `onChange` callback receives the model ID **and** the full model object (or `null` when "Use System Default" is selected). This eliminates the need for a secondary lookup. The component fetches from `{baseUrl}/models` and normalizes responses automatically. Venice.ai's rich `model_spec` format is fully supported — capabilities, privacy levels, traits, pricing, and deprecation info are all extracted out of the box.

### Controlled Mode (Static Models)

Pass models directly when you already have them or need full control over the list. Here's an example using Venice.ai's frontier models:

```tsx
import { useState } from 'react'
import { ModelSelector } from 'open-model-selector'
import type { TextModel } from 'open-model-selector'
import 'open-model-selector/styles.css'

const models: TextModel[] = [
  {
    id: 'z-ai-glm-5-3',
    name: 'GLM 5.3',
    provider: 'venice.ai',
    type: 'text',
    created: 1787011200,
    is_favorite: false,
    context_length: 1000000,
    capabilities: {
      supportsFunctionCalling: true,
      supportsReasoning: true,
      supportsWebSearch: true,
    },
    pricing: { prompt: 0.00000175, completion: 0.0000055 },
  },
  {
    id: 'deepseek-v4-pro-0813',
    name: 'DeepSeek V4 Pro 0813',
    provider: 'venice.ai',
    type: 'text',
    created: 1786665600,
    is_favorite: false,
    context_length: 1000000,
    capabilities: {
      optimizedForCode: true,
      supportsFunctionCalling: true,
      supportsWebSearch: true,
    },
    pricing: { prompt: 0.00000165, completion: 0.00000495 },
  },
  {
    id: 'claude-opus-5-5',
    name: 'Claude Opus 5.5',
    provider: 'venice.ai',
    type: 'text',
    created: 1789689600,
    is_favorite: false,
    context_length: 1000000,
    capabilities: {
      optimizedForCode: true,
      supportsFunctionCalling: true,
      supportsReasoning: true,
      supportsVision: true,
    },
    pricing: { prompt: 0.000004, completion: 0.00002 },
  },
]

function App() {
  const [modelId, setModelId] = useState<string>('z-ai-glm-5-3')

  return (
    <ModelSelector
      models={models}
      value={modelId}
      onChange={(id) => setModelId(id)}
      placeholder="Choose a model..."
    />
  )
}
```

> When a non-empty `models` array is provided, the internal API fetch is disabled. Venice.ai offers hundreds of models across text, image, video, embedding, TTS, ASR, and more — all accessible via a single API key at [venice.ai](https://venice.ai).

### Specialized Selectors

Type-filtered convenience components for common model categories:

```tsx
import { useState } from 'react'
import { TextModelSelector, ImageModelSelector, VideoModelSelector } from 'open-model-selector'
import 'open-model-selector/styles.css' // Required — same stylesheet as <ModelSelector>

function App() {
  const [model, setModel] = useState('')

  return (
    <>
      {/* These are pre-filtered wrappers around <ModelSelector type="..."> */}
      <TextModelSelector
        baseUrl="https://api.venice.ai/api/v1"
        value={model}
        onChange={(id) => setModel(id)}
      />
      <ImageModelSelector
        baseUrl="https://api.venice.ai/api/v1"
        queryParams={{ type: 'all' }}
        value={model}
        onChange={(id) => setModel(id)}
      />
      <VideoModelSelector
        baseUrl="https://api.venice.ai/api/v1"
        queryParams={{ type: 'all' }}
        value={model}
        onChange={(id) => setModel(id)}
      />
    </>
  )
}
```

> Venice returns only text models unless you pass `queryParams={{ type: 'all' }}`, so `ImageModelSelector` and `VideoModelSelector` need it (see [Query Parameters](#query-parameters)).
>
> These are convenience wrappers that pass `type="text"`, `type="image"`, or `type="video"` respectively. All three forward `ref` to the root `<div>`, just like `<ModelSelector>`.

---

## API Reference

### `<ModelSelector>`

The primary component. Renders an accessible combobox popover for searching and selecting models.

The component forwards `ref` to the root `<div>`.

| Prop                 | Type                                                     | Default                           | Description                                                                                                                                                                                                                                                                                    |
| -------------------- | -------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `models`             | `AnyModel[]`                                             | `[]`                              | Static list of models. When non-empty, disables internal API fetch.                                                                                                                                                                                                                            |
| `baseUrl`            | `string`                                                 | —                                 | Base URL for the OpenAI-compatible API (e.g., `"https://api.venice.ai/api/v1"`).                                                                                                                                                                                                               |
| `apiKey`             | `string`                                                 | —                                 | API key for authentication. ⚠️ Visible in browser DevTools — use a backend proxy in production.                                                                                                                                                                                                |
| `type`               | `ModelType`                                              | —                                 | Lock the list to one model type (`"text"`, `"image"`, `"video"`, etc.). Filters static `models` too, not only fetched ones.                                                                                                                                                                    |
| `queryParams`        | `Record<string, string>`                                 | `{}`                              | Query parameters appended to the `/models` URL as a query string. See [Query Parameters](#query-parameters) below.                                                                                                                                                                             |
| `fetcher`            | `(url: string, init?: RequestInit) => Promise<Response>` | `fetch`                           | Custom fetch function for SSR, proxies, or testing.                                                                                                                                                                                                                                            |
| `responseExtractor`  | `ResponseExtractor`                                      | `defaultResponseExtractor`        | Custom function to extract the model array from the API response.                                                                                                                                                                                                                              |
| `normalizer`         | `ModelNormalizer`                                        | `defaultModelNormalizer`          | Custom function to normalize each raw model object into an `AnyModel`.                                                                                                                                                                                                                         |
| `value`              | `string`                                                 | —                                 | Currently selected model ID (controlled).                                                                                                                                                                                                                                                      |
| `onChange`           | `(modelId: string, model: AnyModel \| null) => void`     | —                                 | Callback when a model is selected. Receives the model ID and the full model object (or `null` for the system-default sentinel). If omitted, a dev-mode warning is logged.                                                                                                                      |
| `onToggleFavorite`   | `(modelId: string) => void`                              | —                                 | Callback for favorite toggle. If omitted, favorites use localStorage.                                                                                                                                                                                                                          |
| `placeholder`        | `string`                                                 | `"Select model..."`               | Placeholder text when no model is selected.                                                                                                                                                                                                                                                    |
| `sortOrder`          | `"name" \| "created"`                                    | —                                 | Controlled sort order. If omitted, internal state is used.                                                                                                                                                                                                                                     |
| `onSortChange`       | `(order: "name" \| "created") => void`                   | —                                 | Callback when sort changes. Fires in both modes; without `sortOrder` the component also applies the change itself.                                                                                                                                                                             |
| `side`               | `"top" \| "bottom" \| "left" \| "right"`                 | `"bottom"`                        | Popover placement relative to the trigger.                                                                                                                                                                                                                                                     |
| `className`          | `string`                                                 | —                                 | Additional CSS class(es) for the root element.                                                                                                                                                                                                                                                 |
| `storageKey`         | `string`                                                 | `"open-model-selector-favorites"` | localStorage key for persisting favorites (uncontrolled mode).                                                                                                                                                                                                                                 |
| `showSystemDefault`  | `boolean`                                                | `true`                            | Whether to show the "Use System Default" option. `system_default` is reserved while the row shows: do not give a model that id.                                                                                                                                                                |
| `showDeprecated`     | `boolean`                                                | `true`                            | Whether to show deprecated models. When `false`, past-date deprecated models are hidden.                                                                                                                                                                                                       |
| `disabled`           | `boolean`                                                | `false`                           | When true, prevents opening the selector and dims the trigger button.                                                                                                                                                                                                                          |
| `typeFilter`         | `ModelTypeFilter \| null`                                | —                                 | Controlled in-menu type filter; controlled when `typeFilter !== undefined`. Accepts built-in types and custom type strings.                                                                                                                                                                    |
| `onTypeFilterChange` | `(next: ModelTypeFilter \| null) => void`                | —                                 | Callback fired when the user changes the in-menu type filter. Fires in both modes; required to update a controlled `typeFilter`.                                                                                                                                                               |
| `showTypeFilter`     | `boolean`                                                | —                                 | Force-hide the in-menu type filter chip. Auto-hidden when `type` is set or the catalog contains fewer than 2 types. Custom types appear under their raw string (with a ` (custom)` suffix when it collides with a built-in label), so the chip can show for one built-in plus one custom type. |
| `portalContainer`    | `HTMLElement \| null`                                    | —                                 | Element the popover and the row tooltips render into. Unset or `null` renders them into `<body>`. Put it inside your themed wrapper so they inherit its `.dark` class and `--oms-*` variables; see [Dark mode and portaled content](#dark-mode-and-portaled-content).                          |

> Inline `onChange`, `onToggleFavorite`, `onSortChange`, and `onTypeFilterChange` handlers are fine. The latest one is always called, and rows don't re-render when its identity changes, so `useCallback` isn't needed.

The library exports a sentinel constant for the system default option:

```ts
import { SYSTEM_DEFAULT_VALUE } from 'open-model-selector'
// SYSTEM_DEFAULT_VALUE === "system_default"
```

### `useModels` Hook

Fetches and normalizes models from an OpenAI-compatible API endpoint. Used internally by `<ModelSelector>` but available for building custom UIs on top of Venice.ai or any other provider.

```tsx
import { useModels } from 'open-model-selector'

const { models, loading, error } = useModels({
  baseUrl: 'https://api.venice.ai/api/v1',
  apiKey: 'your-key',
  type: 'text',
})
```

#### Props (`UseModelsProps`)

| Prop                | Type                                                     | Default                    | Description                                                                                      |
| ------------------- | -------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------ |
| `baseUrl`           | `string`                                                 | —                          | Base URL for the API. If omitted, no fetch occurs.                                               |
| `apiKey`            | `string`                                                 | —                          | Bearer token for authentication.                                                                 |
| `type`              | `ModelType`                                              | —                          | Client-side filter by model type.                                                                |
| `queryParams`       | `Record<string, string>`                                 | `{}`                       | Query parameters appended to the `/models` URL. See [Query Parameters](#query-parameters) below. |
| `fetcher`           | `(url: string, init?: RequestInit) => Promise<Response>` | `fetch`                    | Custom fetch function.                                                                           |
| `responseExtractor` | `ResponseExtractor`                                      | `defaultResponseExtractor` | Extracts model array from response JSON.                                                         |
| `normalizer`        | `ModelNormalizer`                                        | `defaultModelNormalizer`   | Normalizes each raw model into `AnyModel`.                                                       |

#### Return Value (`UseModelsResult`)

| Field     | Type            | Description                                                                                                                                                                                                                                                                                             |
| --------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `models`  | `AnyModel[]`    | Normalized model array.                                                                                                                                                                                                                                                                                 |
| `loading` | `boolean`       | `true` while fetching.                                                                                                                                                                                                                                                                                  |
| `error`   | `Error \| null` | Set when `baseUrl` does not start with `http://`, `https://` or `/`, the request fails, the response is not a JSON object or array, `responseExtractor` returns something other than an array, or no item of a non-empty response can be normalized. `null` otherwise, including for an empty response. |

> **Notes:**
>
> - Automatically cleans up with `AbortController` on unmount
> - Re-fetches when `baseUrl`, `apiKey`, or `queryParams` change
> - `fetcher`, `responseExtractor`, and `normalizer` are stored in refs (no memoization needed)

> **⚠️ Stability:** `apiKey` and `baseUrl` are used as React effect dependencies. Ensure these are stable values (string constants, state variables, or `useMemo`'d values). Passing an unstable reference (e.g., `apiKey={computeKey()}`) will cause infinite re-fetching.

### Query Parameters

The `queryParams` prop is appended to the `/models` endpoint URL as query string parameters (e.g., `queryParams={{ type: 'text' }}` fetches from `/models?type=text`).

**Venice.ai users:** Venice's `/models` endpoint supports a `type` parameter to filter models server-side. Pass the model type you need:

```tsx
// Fetch only text models from Venice
<ModelSelector
  baseUrl="https://api.venice.ai/api/v1"
  queryParams={{ type: 'text' }}
  value={model}
  onChange={(id) => setModel(id)}
/>

// Fetch all model types from Venice
<ModelSelector
  baseUrl="https://api.venice.ai/api/v1"
  queryParams={{ type: 'all' }}
  value={model}
  onChange={(id) => setModel(id)}
/>
```

> Venice returns models with `type` values `"text"`, `"image"`, `"video"`, `"inpaint"`, `"embedding"`, `"tts"`, `"asr"`, `"upscale"`, `"music"`, and `"decision"`; pass `type: "all"` to get every type. The library has no `music` or `decision` model type: those models are normalized as `"text"`, except music-typed IDs containing `tts` (e.g. `elevenlabs-tts-v4`), which the ID heuristic classifies as `"tts"`.

**Other APIs:** Pass whatever query parameters your endpoint expects, or omit `queryParams` entirely if none are needed.

> **Performance tip:** The `type` prop (e.g., `type="text"`) filters **client-side** — all models are fetched first, then filtered in the browser. For large catalogs, use `queryParams` to filter **server-side** at the API level, reducing payload size and parse time. You can combine both: `queryParams` for server-side pre-filtering and `type` as a client-side safety net.

### Model Types

The library supports 9 built-in model types, each with its own TypeScript interface extending `BaseModel`:

| Type          | Interface        | Key Fields                                                                                                                                                                                                                           |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `"text"`      | `TextModel`      | `pricing.prompt`, `pricing.completion`, `pricing.cache_input`, `pricing.cache_write`, `context_length?`, `capabilities`, `constraints.temperature`, `constraints.top_p`                                                              |
| `"image"`     | `ImageModel`     | `pricing.generation`, `pricing.resolutions`, `pricing.prompt?`, `pricing.completion?`, `pricing.cache_input?`, `pricing.cache_write?`, `context_length?`, `constraints.aspectRatios`, `constraints.resolutions`, `supportsWebSearch` |
| `"video"`     | `VideoModel`     | `constraints.resolutions`, `constraints.durations`, `constraints.aspect_ratios`, `model_sets`                                                                                                                                        |
| `"inpaint"`   | `InpaintModel`   | `pricing.generation`, `constraints.aspectRatios`, `constraints.combineImages`                                                                                                                                                        |
| `"embedding"` | `EmbeddingModel` | `pricing.input`, `pricing.output`                                                                                                                                                                                                    |
| `"tts"`       | `TtsModel`       | `pricing.input`, `pricing.cache_input?`, `context_length?`, `voices`                                                                                                                                                                 |
| `"asr"`       | `AsrModel`       | `pricing.per_audio_second`                                                                                                                                                                                                           |
| `"upscale"`   | `UpscaleModel`   | `pricing.generation`                                                                                                                                                                                                                 |
| `"rerank"`    | `RerankModel`    | Same fields as `TextModel`                                                                                                                                                                                                           |

The union type `AnyModel` represents any of the above.

> **Cache pricing field aliases:** `normalizeTextModel` accepts both `pricing.cache_input` / `pricing.cache_write` (Venice, many providers) and OpenRouter's `pricing.input_cache_read` / `pricing.input_cache_write`. Whichever pair is present is resolved into `TextPricing.cache_input` and `TextPricing.cache_write`.
>
> **`context_length` is `number | undefined`** — missing sources return `undefined` rather than a `0` sentinel. Branch on `model.context_length != null && model.context_length > 0` when reading.
>
> **Per-token prices and context length on image and TTS models:** `ImageModel` has the optional fields `context_length`, `pricing.prompt`, `pricing.completion`, `pricing.cache_input` and `pricing.cache_write`. `TtsModel` has the optional fields `context_length` and `pricing.cache_input`. Prices come from the top-level `pricing` object only, in USD per token: `prompt`, `completion`, `cache_input` or `input_cache_read`, and `cache_write` or `input_cache_write`, plus the cache prices next to an `input`/`output` object. `metadata.pricing`, `cost` and `model_spec.pricing` are not read for these fields. `context_length` comes from `context_length`, `context_window`, `max_context_length` or `model_spec.availableContextTokens`, the same sources a `text` model uses. They are filled whenever the provider sends them. Otherwise they are `undefined`. A TTS model gets `pricing.cache_input` only when the same `pricing` object gives it a per-token `pricing.input`. A Vercel AI Gateway or Together AI `input`/`output` price is never read as `pricing.prompt`/`pricing.completion` on an image model. The tooltip shows each of these values that is set, and the row shows the context length.

#### `TextCapabilities` fields

All fields are optional booleans (unless noted) and only populated when the source API advertises them. Non-boolean inputs are rejected (resolve to `undefined`) — see `toBool`.

| Field                     | Description                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------- |
| `optimizedForCode`        | Model is specifically tuned for code generation / software engineering                  |
| `supportsVision`          | Can accept image inputs                                                                 |
| `supportsMultipleImages`  | Vision model accepts more than one image per request (Venice)                           |
| `supportsReasoning`       | Emits / benefits from explicit reasoning traces (e.g. `<think>` blocks)                 |
| `supportsFunctionCalling` | Supports function / tool calling                                                        |
| `supportsResponseSchema`  | Accepts a JSON schema constraint on the response                                        |
| `supportsLogProbs`        | Can return token log-probabilities                                                      |
| `supportsAudioInput`      | Accepts audio in the input                                                              |
| `supportsVideoInput`      | Accepts video in the input                                                              |
| `supportsWebSearch`       | Model can perform web search as part of its response                                    |
| `quantization`            | Quantization format string (`"fp4"`, `"fp8"`, `"fp16"`, `"int4"`, `"not-available"`, …) |

The `BaseModel` interface includes these fields shared by all types:

- `id: string`
- `name: string`
- `provider: string` (lowercase slug such as `openai` or `meta-llama`; `''` when unknown)
- `created: number` (Unix timestamp in seconds; `0` when unknown)
- `type: ModelType`
- `description?: string`
- `privacy?: "private" | "anonymized"`
- `is_favorite?: boolean`
- `offline?: boolean`
- `betaModel?: boolean`
- `modelSource?: string`
- `traits?: string[]`
- `deprecation?: { date: string }`

```tsx
import type { TextModel, ImageModel, AnyModel, ModelType } from 'open-model-selector'
```

The library also exports prop types for each specialized selector:

```tsx
import type {
  ModelSelectorProps,
  TextModelSelectorProps,
  ImageModelSelectorProps,
  VideoModelSelectorProps,
} from 'open-model-selector'
```

> `TextModelSelectorProps`, `ImageModelSelectorProps`, and `VideoModelSelectorProps` are each `Omit<ModelSelectorProps, 'type'>` — identical to `ModelSelectorProps` with the `type` prop removed.

---

## TypeScript

Full `.d.ts` type declarations are included in the package — no separate `@types/` install is needed.

### All Exported Types

```ts
// Component props
import type {
  ModelSelectorProps,
  TextModelSelectorProps,
  ImageModelSelectorProps,
  VideoModelSelectorProps,
} from 'open-model-selector'

// Hook types
import type { UseModelsProps, UseModelsResult, FetchFn } from 'open-model-selector'

// Base model types
import type {
  ModelType,
  ModelTypeFilter,
  BaseModel,
  Deprecation,
  AnyModel,
} from 'open-model-selector'

// Text model types
import type { TextModel, TextPricing, TextCapabilities, TextConstraints } from 'open-model-selector'

// Image model types
import type { ImageModel, ImagePricing, ImageConstraints } from 'open-model-selector'

// Video model types
import type { VideoModel, VideoConstraints } from 'open-model-selector'

// Other model types
import type { InpaintModel, InpaintPricing, InpaintConstraints } from 'open-model-selector'
import type { EmbeddingModel, EmbeddingPricing } from 'open-model-selector'
import type { TtsModel, TtsPricing } from 'open-model-selector'
import type { AsrModel, AsrPricing } from 'open-model-selector'
import type { UpscaleModel, UpscalePricing } from 'open-model-selector'
import type { RerankModel } from 'open-model-selector'

// Normalizer types (also available from "open-model-selector/utils")
import type { ModelNormalizer, ResponseExtractor } from 'open-model-selector'
```

> **Tip:** `import type` statements are erased at compile time and are always safe in React Server Components, regardless of `"use client"` directives.

---

## Customization

### Custom Normalizer

The built-in `defaultModelNormalizer` handles response shapes from Venice.ai, OpenAI, OpenRouter, Together AI, Vercel AI Gateway, Mistral, Groq, Cerebras, Nvidia NIM, DeepSeek, SambaNova, and Helicone automatically — using a [6-tier type classification strategy](#type-inference) that resolves provider-specific vocabulary, architecture metadata, and model ID heuristics. Venice's nested `model_spec` format with capabilities, privacy, traits, and deprecation info is fully supported. If your API returns a different shape, provide a custom normalizer:

```tsx
import { ModelSelector } from "open-model-selector"
import type { ModelNormalizer, AnyModel } from "open-model-selector"

const myNormalizer: ModelNormalizer = (raw): AnyModel => ({
  id: raw.model_id as string,
  name: raw.display_name as string,
  provider: raw.org as string,
  type: "text",
  created: Number(raw.released_at) || 0, // 0 means unknown
  is_favorite: false,
  context_length: Number(raw.max_tokens) || 128000,
  pricing: {
    prompt: Number(raw.cost_per_input_token),
    completion: Number(raw.cost_per_output_token),
  },
})

<ModelSelector
  baseUrl="https://my-api.com/v1"
  normalizer={myNormalizer}
  value={model}
  onChange={(id) => setModel(id)}
/>
```

A normalizer may also return a custom type string; custom types show up in the type filter under their raw string:

```ts
import type { ModelType } from 'open-model-selector'

// `kind` is a string at runtime, so the cast is allowed
const toType = (raw: Record<string, unknown>) => raw.kind as ModelType
```

> You can also compose with the built-in `extractBaseFields` helper for shared fields. The normalizer is stored in a ref — no `useCallback` wrapper needed.

### Custom Response Extractor

The built-in `defaultResponseExtractor` handles `{ data: [...] }`, `{ models: [...] }`, and top-level arrays. For non-standard response shapes, provide a custom extractor:

```tsx
import type { ResponseExtractor } from 'open-model-selector'

const myExtractor: ResponseExtractor = (body) => {
  // Your API returns { results: { items: [...] } }
  const results = (body as any).results
  return results?.items ?? []
}

;<ModelSelector
  baseUrl="https://my-api.com/v1"
  responseExtractor={myExtractor}
  value={model}
  onChange={(id) => setModel(id)}
/>
```

### Styling and Theming

All CSS variables are scoped under `.oms-reset` and use the `--oms-` prefix — they never pollute `:root` or the host app.

**Overriding variables:**

```css
.oms-reset {
  --oms-primary: 210 100% 50%;
  --oms-radius: 0.75rem;
}
```

`.oms-reset` is the trigger's root. The popover and the row tooltips are portaled out of it, so they take their variables from where they are rendered: `<body>` by default, or the `portalContainer` element. To theme both, set the variables on `.oms-reset` and on an ancestor of the portaled content (for example `html`, or your wrapper when you use `portalContainer`). `.oms-reset` declares its own defaults (light, OS dark and `.dark`), so an ancestor's values don't reach the trigger on their own: set your variables on `.oms-reset` for the trigger and on an ancestor of the portaled content for the popover and tooltips.

**Popover width:** `--oms-popover-width` sets the popover's width. Unset, the popover matches the trigger's width. Either way it is at least 300px wide. Set it on `.oms-popover-content`, on the `portalContainer` element, or on an ancestor of either:

```css
.oms-popover-content {
  --oms-popover-width: 420px;
}
```

**Key CSS variables:**

| Variable                 | Default (Light)     | Purpose                   |
| ------------------------ | ------------------- | ------------------------- |
| `--oms-background`       | `0 0% 100%`         | Background color          |
| `--oms-foreground`       | `222.2 84% 4.9%`    | Text color                |
| `--oms-primary`          | `222.2 47.4% 11.2%` | Primary/action color      |
| `--oms-accent`           | `210 40% 96.1%`     | Hover/selection highlight |
| `--oms-muted-foreground` | `215.4 16.3% 43%`   | Subdued text              |
| `--oms-border`           | `214.3 31.8% 91.4%` | Border color              |
| `--oms-destructive`      | `0 72.2% 47%`       | Error/destructive color   |
| `--oms-radius`           | `0.5rem`            | Border radius             |
| `--oms-popover-width`    | trigger, min 300px  | Popover width             |

> **Important:** CSS variable values must be space-separated HSL triplets (e.g., `220 14% 96%`), **not** hex, rgb, or named colors. The component uses these values inside `hsl()` wrappers internally, following the Shadcn/ui convention. This allows alpha composition: `hsl(var(--oms-accent) / 0.5)`.
>
> ```css
> /* ✅ Correct */
> .my-theme .oms-popover-content {
>   --oms-background: 220 14% 96%;
> }
>
> /* ❌ Incorrect — will break styling */
> .my-theme .oms-popover-content {
>   --oms-background: #f0f0f0;
>   --oms-background: rgb(240, 240, 240);
>   --oms-background: white;
> }
> ```

<a id="dark-mode-and-portaled-content"></a>

**Dark mode and portaled content:**

The popover and the row tooltips render through portals: into `<body>` by default, or into the element you pass as `portalContainer`. They never declare the public `--oms-*` variables themselves, so they take their theme from where they are rendered. Use one of these:

1. **`.dark` on `<html>` or `<body>`.** This is Tailwind's `darkMode: "class"` setup. It themes the trigger and the portaled content.
2. **`prefers-color-scheme`.** With no `.dark` class and no variables set, everything follows the OS colour scheme. There is nothing to configure.
3. **`portalContainer` inside your themed wrapper.** When the theme class sits on a wrapper instead of `html` or `body`, render an empty element inside the wrapper and pass it as `portalContainer`. The popover and tooltips render inside the wrapper and pick up its class and variables. If the wrapper clips (`overflow: hidden`), leave room for the popover and tooltips inside it.
4. **`--oms-*` on the container or an ancestor.** Content portaled to `<body>` inherits variables set on `html` or `body`. Content in a `portalContainer` inherits them from the container and its ancestors.

```tsx
import { useState } from 'react'
import { ModelSelector, type AnyModel } from 'open-model-selector'

function ThemedPicker({ models }: { models: AnyModel[] }) {
  const [portal, setPortal] = useState<HTMLElement | null>(null)
  const [value, setValue] = useState('')
  return (
    <div className="dark">
      <ModelSelector models={models} value={value} onChange={setValue} portalContainer={portal} />
      <div ref={setPortal} />
    </div>
  )
}
```

**Long lists:** when more than 100 rows match (counting `Use System Default` when it shows), the list renders only the rows in and near its visible area. Spacers (`[data-oms-spacer]`) stand in for the rest, so the scrollbar keeps its full length. Row heights are measured as rows render, so restyled rows (fonts, padding) and a resized popover keep scrolling accurate, and the height cache resets when the list's width changes. The active row and the row whose star has keyboard focus always stay mounted, so `aria-activedescendant` and Tab never point at a missing row. At 100 matching rows or fewer, and wherever the list measures 0 px high (jsdom, `display: none`), every row renders. The listbox's `data-oms-count` attribute holds the number of matching model rows, mounted or not. Browser find-in-page finds only the mounted rows of a long list; search the list instead. See [MIGRATION.md](MIGRATION.md#windowed-list).

#### Styling hooks

Every element of the list carries a `data-oms-*` hook. Target these in your own CSS. The spacer and count hooks are new in 0.6.0.

| Element                                                                                                   | Hook                       |
| --------------------------------------------------------------------------------------------------------- | -------------------------- |
| Root                                                                                                      | `[data-oms-root]`          |
| Search input                                                                                              | `[data-oms-input]`         |
| Scroll list                                                                                               | `[data-oms-list]`          |
| Group                                                                                                     | `[data-oms-group]`         |
| Group heading                                                                                             | `[data-oms-group-heading]` |
| Group items                                                                                               | `[data-oms-group-items]`   |
| Separator                                                                                                 | `[data-oms-separator]`     |
| Empty state                                                                                               | `[data-oms-empty]`         |
| Row                                                                                                       | `[data-oms-item]`          |
| Row value (model id)                                                                                      | `[data-oms-value]`         |
| Spacer (stands in for rows outside the window)                                                            | `[data-oms-spacer]`        |
| Row count (attribute on the list: the number of matching model rows, not counting the system-default row) | `[data-oms-count]`         |

`data-selected` (`"true"` or `"false"`) on rows marks the active row. Upgrading from 0.6.x? See [MIGRATION.md](MIGRATION.md#aliases-removed) for the selectors that moved.

### Format Utilities

The `open-model-selector/utils` entry point exports format utilities without the `"use client"` directive, making them safe for React Server Components:

```tsx
import {
  formatPrice,
  formatContextLength,
  formatFlatPrice,
  formatAudioPrice,
  formatDuration,
  formatResolutions,
  formatAspectRatios,
} from 'open-model-selector/utils'
```

Usage examples:

```ts
formatPrice('0.000003') // "$3.00"  — per-token price × 1,000,000
formatPrice(0.00003) // "$30.00" — works with numbers too
formatPrice(0) // "Free"
formatPrice(undefined) // "—"
formatContextLength(128000) // "128k"
formatFlatPrice(0.04) // "$0.04"
formatAudioPrice(0.006) // "$0.0060 / sec"
formatDuration(['5', '10']) // "5s – 10s"
formatResolutions(['720p', '1080p', '4K']) // "720p, 1080p, 4K"
formatAspectRatios(['1:1', '16:9', '4:3']) // "1:1, 16:9, 4:3"
```

> **Note:** `formatPrice` expects the raw **per-token** price (as returned by OpenAI, Venice.ai, OpenRouter, etc.) and converts it to a **per-million-token** display value by multiplying by 1,000,000. For example, a per-token cost of `0.000003` becomes `$3.00` per million tokens. Very small values (< $0.01/M) keep up to 6 decimal places to preserve precision; trailing zeros are trimmed down to a minimum of two decimals (`formatPrice(7.5e-9)` is `"$0.0075"`).

### Normalizer Utilities

In addition to `defaultModelNormalizer` and `defaultResponseExtractor`, the library exports the individual per-type normalizers, type inference helpers, and low-level building blocks. These are available from both `"open-model-selector"` and `"open-model-selector/utils"`.

#### Per-Type Normalizers

Each model type has a dedicated normalizer that converts a raw API response object into the corresponding typed model:

```ts
import {
  normalizeTextModel,
  normalizeImageModel,
  normalizeVideoModel,
  normalizeInpaintModel,
  normalizeEmbeddingModel,
  normalizeTtsModel,
  normalizeAsrModel,
  normalizeUpscaleModel,
  normalizeRerankModel,
} from 'open-model-selector/utils'

// Each accepts a raw object and returns the typed model
const textModel = normalizeTextModel(rawApiObject) // → TextModel
const imageModel = normalizeImageModel(rawApiObject) // → ImageModel
```

> These are the same functions used internally by `defaultModelNormalizer`. Use them directly when you need to normalize models of a known type without the dispatching logic.

| Function                       | Returns          |
| ------------------------------ | ---------------- |
| `normalizeTextModel(raw)`      | `TextModel`      |
| `normalizeImageModel(raw)`     | `ImageModel`     |
| `normalizeVideoModel(raw)`     | `VideoModel`     |
| `normalizeInpaintModel(raw)`   | `InpaintModel`   |
| `normalizeEmbeddingModel(raw)` | `EmbeddingModel` |
| `normalizeTtsModel(raw)`       | `TtsModel`       |
| `normalizeAsrModel(raw)`       | `AsrModel`       |
| `normalizeUpscaleModel(raw)`   | `UpscaleModel`   |
| `normalizeRerankModel(raw)`    | `RerankModel`    |

#### Type Inference

`defaultModelNormalizer` uses a **6-tier type resolution strategy** to correctly classify models across providers with different metadata formats:

| Tier | Strategy                                                                                                                                                                                                                                                                                                                                                                                     | Providers                          |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 1    | Direct match against canonical types (`text`, `image`, `rerank`, etc.)                                                                                                                                                                                                                                                                                                                       | Venice                             |
| 2    | Non-text alias mapping (e.g. `"audio"`→`"tts"`, `"transcribe"`→`"asr"`, `"reranking"`→`"rerank"`, Vercel's `"transcription"`→`"asr"` and `"speech"`→`"tts"`)                                                                                                                                                                                                                                 | Together AI, Vercel                |
| 3    | Output-modality inference from the first of `architecture.output_modalities`, `output_modalities` and `modalities.output`. Text and image output gives `"image"` when the ID is an image ID and `"text"` otherwise, and that result is final. Image output without text gives `"image"`, a single `audio` or `speech` output gives `"tts"` and a single `transcription` output gives `"asr"` | OpenRouter, Groq, DeepSeek, Vercel |
| 4    | Heuristic pattern matching on model ID                                                                                                                                                                                                                                                                                                                                                       | OpenAI, Nvidia, Helicone           |
| 5    | Text-aliased type (e.g. `"chat"`→`"text"`, `"base"`→`"text"`)                                                                                                                                                                                                                                                                                                                                | Together AI, Mistral, Vercel       |
| 6    | Default to `"text"`                                                                                                                                                                                                                                                                                                                                                                          | All                                |

> Text aliases (Tier 5) are checked **after** the ID heuristic (Tier 4) so that e.g. Mistral's `mistral-embed` (type: `"base"`) still gets classified as `"embedding"` via its model ID rather than being swallowed by the `"base"`→`"text"` alias.

**`TYPE_ALIASES`** maps provider-specific type vocabulary to canonical `ModelType` values. It is exported for inspection:

```ts
import { TYPE_ALIASES } from 'open-model-selector/utils'

// TYPE_ALIASES = {
//   chat: 'text',        // Together AI
//   language: 'text',    // Vercel AI Gateway, Together AI
//   base: 'text',        // Mistral AI
//   moderation: 'text',  // Together AI
//   rerank: 'rerank',    // Together AI (identity entry, kept for inspection)
//   reranking: 'rerank', // Vercel AI Gateway
//   audio: 'tts',        // Together AI (Cartesia Sonic etc.)
//   transcribe: 'asr',   // Together AI (Whisper etc.)
//   transcription: 'asr', // Vercel AI Gateway
//   speech: 'tts',       // Vercel AI Gateway
// }
```

`TYPE_ALIASES` is exported for inspection. Treat it as read-only. The `open-model-selector` and `open-model-selector/utils` entries each bundle their own copy, so mutating the one imported from `/utils` has no effect on `<ModelSelector>`, and mutating the one from the main entry changes classification for the whole app as a global side effect that is not a supported API and can break in any release. To classify a provider's own type values, wrap the normalizer and translate the type before the built-in normalizer runs:

```tsx
import { ModelSelector, defaultModelNormalizer } from 'open-model-selector'
import type { ModelNormalizer } from 'open-model-selector'

const speechTypes: Record<string, string> = { voice: 'tts', dictation: 'asr' }

const normalizer: ModelNormalizer = (raw) => {
  const type =
    typeof raw.type === 'string' && Object.hasOwn(speechTypes, raw.type)
      ? speechTypes[raw.type]
      : undefined
  return defaultModelNormalizer(type ? { ...raw, type } : raw)
}

export const Picker = () => (
  <ModelSelector baseUrl="https://my-api.com/v1" normalizer={normalizer} />
)
```

**`inferTypeFromId`** uses heuristic pattern matching on a model's ID string (Tier 4). This is how `defaultModelNormalizer` classifies models from providers that don't include an explicit `type` field (e.g., OpenAI, Nvidia):

```ts
import { inferTypeFromId, MODEL_ID_TYPE_PATTERNS } from 'open-model-selector/utils'

inferTypeFromId('text-embedding-3-large') // "embedding"
inferTypeFromId('gpt-image-2.6-flare') // "image"
inferTypeFromId('whisper-large-v3-turbo') // "asr"
inferTypeFromId('gpt-4o-transcribe') // "asr"
inferTypeFromId('mixedbread-ai/mxbai-rerank-large-v2') // "rerank"
inferTypeFromId('gpt-6.2-sol') // undefined (no match → caller defaults to "text")
```

`MODEL_ID_TYPE_PATTERNS` is the `Array<[RegExp, ModelType]>` used internally. It is exported so you can inspect the built-in rules. As with `TYPE_ALIASES`, it is not a supported extension point: the `/utils` copy does not reach the component, and mutating the main-entry copy is a global side effect. To handle a custom provider, wrap the normalizer as shown above.

**`PROVIDER_FAMILIES`** is the table `defaultModelNormalizer` uses to name the provider when the response names none: no `vendor/` prefix on the ID and no usable `organization` or `owned_by`. Each row is `[pattern, provider slug]`. The pattern is tested against the ID with a leading `models/` removed, and the first matching row wins:

```ts
import { PROVIDER_FAMILIES } from 'open-model-selector/utils'

// PROVIDER_FAMILIES: ReadonlyArray<readonly [RegExp, string]>
// [[/^gpt-/i, 'openai'], …, [/^gemini-/i, 'google'], …]
```

`PROVIDER_FAMILIES` is exported for inspection. Treat it as read-only. The array and every row are frozen, so code cannot change them at runtime, and each entry point bundles its own copy. To name more families, wrap the normalizer and set `provider` when it is `''`, as shown in [MIGRATION.md](MIGRATION.md#provider).

#### Low-Level Helpers

| Function             | Signature                                                           | Description                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `extractBaseFields`  | `(raw) → Omit<BaseModel, 'type'>`                                   | Extracts shared `BaseModel` fields from a raw API object. Handles both Venice's nested `model_spec` format and flat top-level fields. Useful when writing custom per-type normalizers.                                                                                                                                                                                                                                |
| `toNum`              | `(v: unknown) → number \| undefined`                                | Safely coerces an unknown value to a number. Returns `undefined` for `undefined`, `null`, empty strings, and `NaN`. Used internally by all normalizers.                                                                                                                                                                                                                                                               |
| `toBool`             | `(v: unknown) → boolean \| undefined`                               | Strict boolean guard. Returns the value only when it is a real `boolean`; any other shape (`0`, `"true"`, `{ enabled: true }`, arrays) returns `undefined`. Used to reject mis-shaped capability fields.                                                                                                                                                                                                              |
| `toStr`              | `(v: unknown) → string \| undefined`                                | Strict string guard. Returns the value only when it is a real `string`; other types return `undefined`. No coercion (`42` does not become `"42"`).                                                                                                                                                                                                                                                                    |
| `toStrArray`         | `(v: unknown) → string[] \| undefined`                              | Strict string-array guard. Returns the array only when every element is a `string`; otherwise `undefined`. Useful for safely reading `string[]` fields from untrusted API shapes.                                                                                                                                                                                                                                     |
| `clearSharedCreated` | `<T extends { created: number }>(models: T[], minCount = 10) → T[]` | Sets `created` to `0` (unknown) on every model when the list has at least `minCount` models and all of them share one non-zero `created`, a placeholder date some providers send. Returns new copies when it clears, and the same array otherwise. `useModels` already applies it to every fetched response. Call it yourself when you normalize a `/models` response without `useModels`, for example on the server. |

### Helper Utilities

These are exported from `"open-model-selector/utils"` (and also re-exported from the main entry):

```ts
import { isDeprecated } from 'open-model-selector/utils'
// or equivalently:
import { isDeprecated } from 'open-model-selector'
```

| Function       | Signature                                   | Description                                                                                                                                                                                                                                                                                                  |
| -------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `isDeprecated` | `(dateStr: string, now?: number) → boolean` | Returns `true` if the given ISO 8601 date string is before `now` (milliseconds since the epoch, default `Date.now()`). Handles date-only strings (`"2025-01-15"`) as 00:00 UTC. Returns `false` for invalid dates. When you check many models, read the clock once and pass it as `now` so every row agrees. |

---

## Stability

**This section takes effect at 1.0.0.** Until then, 0.x releases follow the usual 0.x rule: a minor release can break, and [MIGRATION.md](MIGRATION.md) lists each break.

From 1.0.0, an app that upgrades within 1.x never has to change its code, CSS or tests. A 1.x release does not break:

- **Props, exports and types.** The names, signatures and shapes below. The components, the hook, the `*SelectorProps` types, `UseModelsProps`, `UseModelsResult` and `FetchFn` come from `open-model-selector` only. Everything else comes from both `open-model-selector` and `open-model-selector/utils`.
  - Components: `ModelSelector`, `TextModelSelector`, `ImageModelSelector`, `VideoModelSelector` and the `SYSTEM_DEFAULT_VALUE` constant.
  - Hook: `useModels`.
  - Normalizers and extractors: `defaultModelNormalizer`, `defaultResponseExtractor`, `extractBaseFields`, `normalizeTextModel`, `normalizeImageModel`, `normalizeVideoModel`, `normalizeInpaintModel`, `normalizeEmbeddingModel`, `normalizeTtsModel`, `normalizeAsrModel`, `normalizeUpscaleModel`, `normalizeRerankModel`.
  - Helpers: `toNum`, `toBool`, `toStr`, `toStrArray`, `inferTypeFromId`, `clearSharedCreated`, `isDeprecated`.
  - Tables: `MODEL_ID_TYPE_PATTERNS`, `PROVIDER_FAMILIES` and `TYPE_ALIASES` keep their names and shapes. Their contents are excluded, see below.
  - Formatters: `formatPrice`, `formatContextLength`, `formatFlatPrice`, `formatAudioPrice`, `formatDuration`, `formatResolutions`, `formatAspectRatios`.
  - Types: `ModelSelectorProps`, `TextModelSelectorProps`, `ImageModelSelectorProps`, `VideoModelSelectorProps`, `UseModelsProps`, `UseModelsResult`, `FetchFn`, `ModelNormalizer`, `ResponseExtractor`, `ModelType`, `ModelTypeFilter`, `BaseModel`, `Deprecation`, `AnyModel`, `TextModel`, `TextPricing`, `TextCapabilities`, `TextConstraints`, `ImageModel`, `ImagePricing`, `ImageConstraints`, `VideoModel`, `VideoConstraints`, `InpaintModel`, `InpaintPricing`, `InpaintConstraints`, `EmbeddingModel`, `EmbeddingPricing`, `TtsModel`, `TtsPricing`, `AsrModel`, `AsrPricing`, `UpscaleModel`, `UpscalePricing`, `RerankModel`.
- **`onChange` arguments.** The values passed to `onChange` keep their order and meaning.
- **Normalized model fields.** The fields the normalizers produce keep their names, types and meaning.
- **Styling hooks.** The `data-oms-*` attributes in the [styling hooks](#styling-hooks) table, `data-selected` on rows, and the `--oms-*` variables.
- **The `.oms-*` classes this README and MIGRATION.md teach.** These are `.oms-reset`, `.oms-popover-content`, `.oms-hover-content`, `.oms-star-btn`, `.oms-star-filled`, `.oms-muted` and `.oms-loading-state`.
- **Keyboard behaviour and accessible names.** The keys, the Tab order, the Escape order and the name a screen reader reads for each option.

### What 1.x can change

- **Which provider or type a model id resolves to.** The contents of `PROVIDER_FAMILIES`, `MODEL_ID_TYPE_PATTERNS` and `TYPE_ALIASES` can change in any patch release, because a new model or provider needs a new row. If your app depends on one id resolving to one provider or type, pass your own `normalizer`.
- **Every other `.oms-*` class.** A class that this README and MIGRATION.md do not list is internal. Style with the `data-oms-*` hooks and the `--oms-*` variables instead.
- **How the highlighted row's details reach assistive technology.** Today the tooltip describes the highlighted option (`aria-describedby`) while it shows for the keyboard. That link, its timing and the wording of the description can change so that more screen readers read the details. The option's accessible name stays frozen.

### The type-growth rule

A minor release can add a member to `ModelType`, as 0.4.0 added `rerank`. Give every `switch` over `ModelType` a default branch. A `Record<ModelType, …>` also needs a fallback for a missing key. An exhaustive `never` check breaks the build when a member is added, so do not rely on one. See the 0.4.0 entry in [CHANGELOG.md](CHANGELOG.md).

```ts
import type { ModelType } from 'open-model-selector'

function label(type: ModelType): string {
  switch (type) {
    case 'text':
      return 'Text'
    case 'image':
      return 'Image'
    default:
      return type
  }
}
```

### Models are plain objects

Pass models as plain objects and arrays of plain values, as the normalizers return them. A `Map`, `Set`, `Date` or class-instance field compares by reference: replace the field's instance rather than mutating it to update a row. Nested inside an array or plain object, they do not update the row. A model that is itself a class instance with prototype getters does not update either; pass plain objects.

---

## Framework Integration

### `"use client"` & React Server Components

All component and hook modules include a `"use client"` directive — they are safe to import in Next.js App Router, Remix, and other RSC-aware frameworks without extra wrappers.

The **`open-model-selector/utils`** sub-path does **not** include `"use client"` and is safe to import directly in Server Components:

```tsx
// ✅ Server Component — works fine
import { formatPrice, formatContextLength } from 'open-model-selector/utils'

// ✅ Server Component — type-only imports are always safe
import type { TextModel, AnyModel } from 'open-model-selector'
```

If you need the components or `useModels` hook, import them in a Client Component (any file with `"use client"` at the top, or rendered inside one).

### SSR Compatibility

The library is SSR-safe:

- An isomorphic `useLayoutEffect` pattern is used internally, so there are no React warnings during server-side rendering.
- Works with **Next.js** (App Router and Pages Router), **Remix**, **Gatsby**, and any other SSR framework.
- Tooltips render via a `createPortal` call — they require a DOM environment, but this is handled automatically since the portal only mounts after hydration.

### Security

- **API keys** are sent as an `Authorization: Bearer` header, never as URL query parameters.
- **Error messages** for a non-OK response are built from `response.status` only (`Failed to load models (HTTP 401)`); its body is not read. A response that is not valid JSON shows the fixed text `Invalid response: the body is not JSON`; the body is never quoted. An error thrown by a custom `fetcher` shows its own message. Error text renders as text, never as HTML. There is no `onError` prop. To show your own text instead, pass a `fetcher` that reads the body, checks that it is JSON, and throws an `Error` with your message when it is not. The `fetcher` must return a fresh `Response` (for example, read a `response.clone()`), because `useModels` reads the body itself and a body can be read only once.
- **Client-side key exposure:** Any `apiKey` passed as a prop is visible in browser DevTools. For production apps, use one of:
  - A server-side proxy that injects the key (pass a relative `baseUrl` and a custom `fetcher`)
  - Environment variables scoped to the server (e.g., `VENICE_API_KEY`) with a thin API route
  - A scoped/read-only API key with minimal permissions

#### Recommended: Backend Proxy Pattern

Instead of passing `apiKey` directly, use a server-side proxy and the `fetcher` prop:

```tsx
// Next.js API Route: app/api/models/route.ts
import { NextResponse } from 'next/server'

export async function GET() {
  const res = await fetch('https://api.venice.ai/api/v1/models', {
    headers: { Authorization: `Bearer ${process.env.VENICE_API_KEY}` },
  })
  return NextResponse.json(await res.json())
}
```

```tsx
// Client component
<ModelSelector
  baseUrl="/api"
  fetcher={(url, init) => fetch(url, init)}
  onChange={(id) => console.log(id)}
/>
```

This keeps your API key server-side and never exposes it to the browser.

### Accessibility

The component implements the [ARIA combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) and is designed to work well with screen readers and keyboard-only navigation.

**Combobox & Popover:**

- Trigger button has `role="combobox"` with `aria-expanded`, `aria-haspopup="listbox"`, and `aria-controls` linking to the listbox
- Dynamic `aria-label` reflects the current selection state
- The popover is a `role="dialog"` named `Select a model`
- Search input has `aria-label="Search models"`, and it names the active row with `aria-activedescendant`
- The listbox has `aria-label="Suggestions"`; the Favorites and All Models rows sit in `role="group"` elements named after their headings, and every option carries `aria-setsize` and `aria-posinset`, counted per group
- `aria-selected` marks the active row (the one `Enter` selects). The row of the current `value`, including `Use System Default`, adds a visually hidden `, current` to its name, so a screen reader hears which model is chosen
- Each row's star button names its model: `Add <name> to favorites` or `Remove <name> from favorites`. Each model option is named by its name, badges and details line (`aria-labelledby`), so the star's label is not part of the option's name. **Known limitation:** VoiceOver with Safari does not read the star button's name when the star has focus. The button sits inside its `role="option"` row, and ARIA treats an option's children as presentational
- Loading state uses `role="status"` with `aria-live="polite"`; errors use `role="alert"`
- The search result count is announced in a polite, debounced live region

**Sort button:**

- `aria-label` describes the **current** sort state (e.g. `"Sort: name (A–Z)"` or `"Sort: newest first"`), not the next action — screen readers announce what is active, not what pressing will do
- `aria-pressed` is `true` when the list is sorted by newest-first

**Type filter chip** (when present):

- `aria-haspopup="menu"`, `aria-expanded` and `aria-controls` (the menu's `id`) on the chip
- The chip is a menu button: `Enter`, `Space`, a click or `↓` opens the menu on the checked item (the first when none is checked), `↑` opens it on the last item. In the menu, `↑` / `↓` move between the items and wrap, `Home` / `End` go to the first and last item, and `Enter` or `Space` applies the item's filter, closes the menu and focuses the chip. The items are one Tab stop; `Tab` or `Shift+Tab` closes the menu
- `Escape` with the menu open closes only the menu and returns focus to the chip; the popover stays open
- Menu options use `role="menuitemradio"` with `aria-checked` reflecting the active filter
- Chip `aria-label` reflects the current filter (e.g. `"Filter: Image"`, `"Filter: All types"`)
- Custom types are listed under their raw string, with a ` (custom)` suffix when it collides with a built-in label

**Keyboard Navigation** (list keys handled on the search input, which keeps focus; `Escape` from [Radix Popover](https://www.radix-ui.com/primitives/docs/components/popover)):

- On open, the row of the current `value` is highlighted and scrolled into view, also in a long list; with no `value`, or one that is not in the list, the first row is
- `↑` / `↓` — move the highlight one row up or down (no wrap at either end)
- `Ctrl+N` / `Ctrl+J` — next row; `Ctrl+P` / `Ctrl+K` — previous row
- `Home` / `End` — first or last row
- `Alt+↓` / `Alt+↑` — first row of the next or previous group (one row when there is no such group)
- `Meta+↓` / `Meta+↑` (`Cmd` on macOS) — last or first row
- `Enter` — select the highlighted model
- `Escape` — close the popover and return focus to the trigger (with the type filter menu open, the first `Escape` closes only the menu)
- Type-ahead filtering via the search input (auto-focused on open); each search change highlights the top result
- Keys pressed while an IME is composing text are left to the IME
- When the first row of a group is highlighted, the group heading scrolls into view with it
- `Tab` from the search input, past the sort and type-filter buttons, focuses the highlighted row's favourite star: the list is one Tab stop, and none while `Use System Default` is highlighted. An arrow key, `Home`, `End` or `Ctrl+N`/`J`/`P`/`K` on that star returns focus to the search input and moves the highlight
- Pointer hover highlights a row, click selects it, and clicking a star toggles the favourite without selecting

**Tooltips:**

- Model detail tooltips use `role="tooltip"` with a unique `id`. A tooltip opened by hover is linked via `aria-describedby` on its trigger; one shown for the keyboard is linked from the highlighted option. Whether a screen reader reads that description depends on the reader; VoiceOver with Safari does not, either after the pause or on request
- Tooltips open on pointer hover, and for the highlighted row after a short pause (500 ms) while you use the keyboard: an arrow key, `Home`, `End`, `Ctrl+N`/`J`/`P`/`K` or typing in search. Each of those hides the tooltip and restarts the pause, so none shows between keys less than 500 ms apart. After a navigation key the pause starts when the key is released, so an arrow key held on its own shows none. One tooltip shows at a time
- A tooltip closes when the highlight moves, the pointer moves or a wheel turns in the popover (the pointer takes over again), the pointer leaves the row, any ancestor scrolls, or the popover closes. One shown for the keyboard also closes when focus leaves the search input, for example with Tab to the sort button or a star. One Escape closes the popover and the tooltip together

**Motion:**

- The loading spinner respects `@media (prefers-reduced-motion: reduce)` and pulses in place instead of rotating
- No other animations or transitions are required for core functionality

---

## Development

### Scripts

| Command                                       | Description                                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`                               | Build with tsup (CJS + ESM + types + sourcemaps). Cleans `dist/` first via `prebuild`.                                          |
| `npm run dev`                                 | Build in watch mode for development.                                                                                            |
| `npm run typecheck`                           | Run TypeScript type checking (`tsc`).                                                                                           |
| `npm test`                                    | Run tests with Vitest.                                                                                                          |
| `npm run test:watch`                          | Run tests in watch mode.                                                                                                        |
| `npm run storybook`                           | Start Storybook dev server on port 6006.                                                                                        |
| `npm run build-storybook`                     | Build static Storybook site.                                                                                                    |
| `node scripts/capture-provider-snapshots.cjs` | Capture real provider API responses into `test-fixtures/providers/` for test fixture generation. Requires `.env` with API keys. |

> `npm run prepublishOnly` runs typecheck → test → build automatically before publishing.

### Testing

The project uses a layered testing strategy:

- **Unit tests**: Vitest with jsdom environment
- **Component tests**: `@testing-library/react` + `@testing-library/user-event`
- **Browser tests**: Storybook + Playwright via `@storybook/addon-vitest` and `@vitest/browser-playwright`

Test files:

- [`src/components/model-selector.test.tsx`](src/components/model-selector.test.tsx) — Component tests
- [`src/hooks/use-models.test.tsx`](src/hooks/use-models.test.tsx) — Hook tests
- [`src/utils/format.test.ts`](src/utils/format.test.ts) — Format utility tests
- [`src/utils/normalizers/normalizers.test.ts`](src/utils/normalizers/normalizers.test.ts) — Normalizer tests
- [`src/utils/normalizers/provider-compat.test.ts`](src/utils/normalizers/provider-compat.test.ts) — Provider compatibility tests (Together AI, Vercel, Mistral, OpenRouter, OpenAI, Nvidia, Helicone, Venice)

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch
```

### Storybook

The project includes comprehensive Storybook stories covering multiple scenarios: Default, PreselectedModel, SystemDefault, CustomPlaceholder, SortByNewest, ControlledFavorites, EmptyState, LoadingState, ErrorState, PopoverTop, WideContainer, DarkMode, MinimalModels, and VeniceLive.

**Live provider stories** are also available for testing against real APIs (OpenAI, OpenRouter, Together, Groq, Cerebras, Nvidia, Mistral, DeepSeek, SambaNova, Venice, Helicone, Vercel). To use them:

1. Copy `.env.example` to `.env` and fill in the API keys you want to test
2. Run `npm run storybook` — the Storybook dev server loads your `.env` keys and configures CORS proxies that add the `Authorization` header server-side (keys are never bundled into the browser). Live stories are excluded from `npm test`

```bash
cp .env.example .env
# Edit .env with your API keys
npm run storybook
# Opens at http://localhost:6006
```

### Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Make your changes
4. Run `npm run typecheck && npm test` to verify
5. Commit and push
6. Open a Pull Request

---

## License

MIT — see [LICENSE](LICENSE) for details.

---

## Links

- [npm](https://www.npmjs.com/package/open-model-selector)
- [GitHub](https://github.com/sethbang/open-model-selector)
- [Changelog](CHANGELOG.md)
- [Issues](https://github.com/sethbang/open-model-selector/issues)
- [Venice.ai](https://venice.ai) — recommended OpenAI-compatible API provider, offering both frontier models and open source models.
