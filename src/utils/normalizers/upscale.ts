import type { UpscaleModel } from '../../types'
import { extractBaseFields } from './base'
import { toFiniteNum } from './pricing'

/** Normalize a raw API response object into an UpscaleModel. */
export function normalizeUpscaleModel(raw: Record<string, unknown>): UpscaleModel {
  const base = extractBaseFields(raw)
  const spec = raw.model_spec as Record<string, unknown> | undefined
  const pricing = spec?.pricing as Record<string, unknown> | undefined

  const generation = pricing?.generation as { usd?: unknown } | undefined

  return {
    ...base,
    type: 'upscale',
    pricing: {
      generation: toFiniteNum(generation?.usd),
    },
  }
}
