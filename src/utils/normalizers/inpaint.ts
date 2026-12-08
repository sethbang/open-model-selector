import type { InpaintModel } from '../../types'
import { extractBaseFields, toBool, toStrArray } from './base'
import { toFiniteNum } from './pricing'

/** Normalize a raw API response object into an InpaintModel. */
export function normalizeInpaintModel(raw: Record<string, unknown>): InpaintModel {
  const base = extractBaseFields(raw)
  const spec = raw.model_spec as Record<string, unknown> | undefined
  const pricing = spec?.pricing as Record<string, unknown> | undefined
  const constraints = spec?.constraints as Record<string, unknown> | undefined

  const inpaint = pricing?.inpaint as { usd?: unknown } | undefined
  const generation = pricing?.generation as { usd?: unknown } | undefined

  return {
    ...base,
    type: 'inpaint',
    pricing: {
      generation: toFiniteNum(inpaint?.usd) ?? toFiniteNum(generation?.usd),
    },
    constraints: constraints
      ? {
          aspectRatios: toStrArray(constraints.aspectRatios),
          combineImages: toBool(constraints.combineImages),
        }
      : undefined,
  }
}
