import type { ModelType, AnyModel } from '../../types'
import { inferTypeFromId, IMAGE_ID_ENTRY } from './type-inference'
import { normalizeTextModel } from './text'
import { normalizeImageModel } from './image'
import { normalizeVideoModel } from './video'
import { normalizeInpaintModel } from './inpaint'
import { normalizeEmbeddingModel } from './embedding'
import { normalizeTtsModel } from './tts'
import { normalizeAsrModel } from './asr'
import { normalizeUpscaleModel } from './upscale'
import { normalizeRerankModel } from './rerank'
import { toId, toStr } from './base'

// ---- Types ----

/** Function that extracts the array of raw model objects from an API response body. */
export type ResponseExtractor = (
  body: Record<string, unknown> | unknown[],
) => Record<string, unknown>[]

/** Function that normalizes a single raw model object into an AnyModel. */
export type ModelNormalizer = (raw: Record<string, unknown>) => AnyModel

// ---- Response Extractor ----

/** Default response extractor handling common API response shapes:
 *  - Top-level array → return as-is
 *  - `{ data: [...] }` (OpenAI standard) → return data
 *  - `{ models: [...] }` → return models
 *  - Fallback → empty array */
export function defaultResponseExtractor(
  body: Record<string, unknown> | unknown[],
): Record<string, unknown>[] {
  if (Array.isArray(body)) return body as Record<string, unknown>[]
  if (body && typeof body === 'object') {
    if (Array.isArray(body.data)) return body.data as Record<string, unknown>[]
    if (Array.isArray(body.models)) return body.models as Record<string, unknown>[]
  }
  return []
}

// ---- Dispatching Normalizer ----

const VALID_TYPES = new Set<string>([
  'text',
  'image',
  'video',
  'inpaint',
  'embedding',
  'tts',
  'asr',
  'upscale',
  'rerank',
])

/** Maps provider-specific type strings to our canonical ModelType values.
 *  Covers vocabulary differences across Together AI, Vercel AI Gateway, Mistral, etc.
 *  Exported so consumers can inspect it. Treat it as read-only. */
export const TYPE_ALIASES: Record<string, ModelType> = {
  // Together AI
  chat: 'text',
  language: 'text', // Vercel AI Gateway, Together AI
  base: 'text', // Mistral AI
  moderation: 'text', // Together AI
  // Identity entry kept for inspection; `rerank` already matches as a canonical type.
  rerank: 'rerank', // Together AI
  reranking: 'rerank', // Vercel AI Gateway
  audio: 'tts', // Together AI (Cartesia Sonic etc.)
  transcribe: 'asr', // Together AI (Whisper etc.)
  transcription: 'asr', // Vercel AI Gateway
  speech: 'tts', // Vercel AI Gateway
  // image, video, embedding already match VALID_TYPES directly
}

const rawId = (raw: Record<string, unknown>): string => toId(raw.id) ?? toId(raw.model_id) ?? ''

/** Returns the first output-modality array found on a raw model:
 *  1. `architecture.output_modalities` (OpenRouter)
 *  2. `output_modalities` (Groq, DeepSeek)
 *  3. `modalities.output` (Vercel AI Gateway) */
function outputModalities(raw: Record<string, unknown>): unknown[] | undefined {
  const arch = raw.architecture as Record<string, unknown> | null | undefined
  if (arch && Array.isArray(arch.output_modalities)) return arch.output_modalities
  if (Array.isArray(raw.output_modalities)) return raw.output_modalities
  const mods = raw.modalities as Record<string, unknown> | null | undefined
  if (mods && Array.isArray(mods.output)) return mods.output
  return undefined
}

/** Infer type from the model's output modalities.
 *  - text and image: `image` when the ID matches the image ID pattern, else `text`.
 *    Either result is final, so the later tiers do not run.
 *  - image without text: `image`
 *  - only `audio` or only `speech`: `tts`
 *  - only `transcription`: `asr`
 *  Returns undefined otherwise. */
function inferTypeFromModalities(raw: Record<string, unknown>): ModelType | undefined {
  const outputMods = outputModalities(raw)
  if (!outputMods || outputMods.length === 0) return undefined

  if (outputMods.includes('image')) {
    if (!outputMods.includes('text')) return 'image'
    return IMAGE_ID_ENTRY[0].test(rawId(raw)) ? 'image' : 'text'
  }
  // A text+audio model such as openai/gpt-audio is a text model, so only a single
  // audio or speech output counts as tts.
  if (outputMods.length === 1) {
    if (outputMods[0] === 'audio' || outputMods[0] === 'speech') return 'tts'
    if (outputMods[0] === 'transcription') return 'asr'
  }

  return undefined
}

/** Default dispatching model normalizer.
 *  Uses multi-tier type resolution:
 *  1. Explicit `raw.type` field matching our canonical types (Venice, custom providers)
 *  2. Non-text alias mapping for provider-specific vocabulary (Together AI: "audio"→"tts",
 *     "transcribe"→"asr"; Vercel AI Gateway: "reranking"→"rerank", "transcription"→"asr",
 *     "speech"→"tts")
 *  3. Output-modality inference, from the first of `architecture.output_modalities`
 *     (OpenRouter), `output_modalities` (Groq, DeepSeek) or `modalities.output` (Vercel AI
 *     Gateway). A text+image model resolves to 'image' when its ID matches the image ID
 *     pattern and to 'text' otherwise, and that result stops the later tiers.
 *  4. Heuristic inference from model ID patterns (OpenAI, Nvidia, etc.)
 *  5. Text-aliased type (Together AI: "chat"→"text", Mistral: "base"→"text")
 *  6. Fallback to 'text' — safe default for most providers
 *
 *  Note: aliases that resolve to 'text' are checked AFTER the ID heuristic (Tier 4)
 *  so that e.g. Mistral's `mistral-embed` (type: "base") still gets classified as
 *  'embedding' via its model ID rather than being swallowed by the "base"→"text" alias. */
export function defaultModelNormalizer(raw: Record<string, unknown>): AnyModel {
  const id = rawId(raw)

  const rawType = toStr(raw.type)

  // Resolve alias (if any) — split into text vs non-text for ordering. Own keys only, so a
  // type such as "constructor" is not read from Object.prototype.
  const aliasedType =
    rawType && Object.prototype.hasOwnProperty.call(TYPE_ALIASES, rawType)
      ? TYPE_ALIASES[rawType]
      : undefined

  const type: ModelType =
    // 1. Direct match against canonical types (Venice)
    (rawType && VALID_TYPES.has(rawType) ? (rawType as ModelType) : undefined) ??
    // 2. Non-text alias (e.g. "audio"→"tts", "transcribe"→"asr") — these are specific enough to trust
    (aliasedType && aliasedType !== 'text' ? aliasedType : undefined) ??
    // 3. Output-modality inference (OpenRouter, Groq, DeepSeek, Vercel AI Gateway)
    inferTypeFromModalities(raw) ??
    // 4. Heuristic from model ID patterns
    inferTypeFromId(id) ??
    // 5. Text-aliased type (e.g. "chat"→"text", "base"→"text", "language"→"text")
    aliasedType ??
    // 6. Default to 'text'
    'text'

  switch (type) {
    case 'text':
      return normalizeTextModel(raw)
    case 'image':
      return normalizeImageModel(raw)
    case 'video':
      return normalizeVideoModel(raw)
    case 'inpaint':
      return normalizeInpaintModel(raw)
    case 'embedding':
      return normalizeEmbeddingModel(raw)
    case 'tts':
      return normalizeTtsModel(raw)
    case 'asr':
      return normalizeAsrModel(raw)
    case 'upscale':
      return normalizeUpscaleModel(raw)
    case 'rerank':
      return normalizeRerankModel(raw)
    default:
      return normalizeTextModel(raw) // final fallback
  }
}

// ---- Re-exports ----

export { extractBaseFields, toNum, toBool, toStr, toStrArray } from './base'
export { inferTypeFromId, MODEL_ID_TYPE_PATTERNS } from './type-inference'
export { PROVIDER_FAMILIES } from './provider-families'
export { clearSharedCreated } from './shared-created'
// TYPE_ALIASES is exported inline above
export { normalizeTextModel } from './text'
export { normalizeImageModel } from './image'
export { normalizeVideoModel } from './video'
export { normalizeInpaintModel } from './inpaint'
export { normalizeEmbeddingModel } from './embedding'
export { normalizeTtsModel } from './tts'
export { normalizeAsrModel } from './asr'
export { normalizeUpscaleModel } from './upscale'
export { normalizeRerankModel } from './rerank'
