import type { TtsModel } from '../../types'
import { extractBaseFields, toStrArray } from './base'
import { isPerMillionPricing, readInputOutputPricing } from './pricing'

/** Read a top-level `pricing.input` only when it is per token (Vercel AI Gateway).
 *  Per-character and per-second speech prices, and Together AI's audio `input`
 *  (unit unknown), are not per-token and stay unpriced. */
function readPerTokenTtsInput(raw: Record<string, unknown>): number | undefined {
  const pricing = raw.pricing
  if (pricing === null || typeof pricing !== 'object' || Array.isArray(pricing)) return undefined
  const p = pricing as Record<string, unknown>
  if (isPerMillionPricing(p)) return undefined
  if ('speech_input_character_cost' in p || 'speech_output_cost_per_second' in p) return undefined
  return readInputOutputPricing(raw)?.prompt
}

/** Normalize a raw API response object into a TtsModel. */
export function normalizeTtsModel(raw: Record<string, unknown>): TtsModel {
  const base = extractBaseFields(raw)
  const spec = raw.model_spec as Record<string, unknown> | undefined
  const specPricing = spec?.pricing as Record<string, unknown> | undefined

  // TTS pricing: spec.pricing.input.usd (per-million-token, Venice), else a per-token top-level price.
  const input = specPricing?.input as { usd?: number } | undefined

  return {
    ...base,
    type: 'tts',
    pricing: {
      input: specPricing
        ? input?.usd !== undefined
          ? input.usd / 1_000_000
          : undefined
        : readPerTokenTtsInput(raw),
    },
    voices: toStrArray(spec?.voices),
  }
}
