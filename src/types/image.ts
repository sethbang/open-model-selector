import type { BaseModel } from './base'

export interface ImagePricing {
  generation?: number // flat USD per generation
  upscale_2x?: number
  upscale_4x?: number
  resolutions?: Record<string, number> // normalized USD values, e.g. { "1K": 0.18, "2K": 0.24 }
  /** Per-token prices from the top-level `pricing` object only: `prompt`, `completion` and the
   *  cache prices. Cache prices are also read next to `input`/`output` (Vercel AI Gateway,
   *  Together AI), whose `input`/`output` are never read here. Undefined when not sent. */
  prompt?: number // per-token USD
  completion?: number // per-token USD
  cache_input?: number // per-token USD (cached prompt)
  cache_write?: number // per-token USD (cache write)
}

/** Generation constraints for an image model (prompt limits, aspect ratios, resolutions, etc.). */
export interface ImageConstraints {
  promptCharacterLimit?: number
  steps?: { default: number; max: number }
  widthHeightDivisor?: number
  aspectRatios?: string[]
  defaultAspectRatio?: string
  resolutions?: string[]
  defaultResolution?: string
}

export interface ImageModel extends BaseModel {
  type: 'image'
  /** Context window in tokens, read as for `TextModel`. `undefined` when the provider sends none. */
  context_length?: number
  pricing: ImagePricing
  constraints?: ImageConstraints
  /** Whether web search is supported for this image model.
   *  In the Venice API, this field lives at `model_spec.supportsWebSearch`
   *  (a sibling of `model_spec.constraints`), NOT inside `model_spec.constraints`. */
  supportsWebSearch?: boolean
}
