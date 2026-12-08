import type { TtsModel } from '../../types'
import { extractBaseFields, toStrArray } from './base'
import {
  isPerMillionPricing,
  perMillionUsd,
  readContextLength,
  readInputOutputPricing,
} from './pricing'

/** Read a top-level `pricing.input` only when it is per token (Vercel AI Gateway).
 *  Per-character and per-second speech prices, and Together AI's audio `input`
 *  (unit unknown), are not per-token and stay unpriced. */
function readPerTokenTtsInput(raw: Record<string, unknown>): number | undefined {
  const pricing = raw.pricing
  if (pricing === null || typeof pricing !== 'object' || Array.isArray(pricing)) return undefined
  const p = pricing as Record<string, unknown>
  if (isPerMillionPricing(p)) return undefined
  return readInputOutputPricing(raw)?.prompt
}

/** Normalize a raw API response object into a TtsModel. */
export function normalizeTtsModel(raw: Record<string, unknown>): TtsModel {
  const base = extractBaseFields(raw)
  const spec = raw.model_spec as Record<string, unknown> | undefined
  const specPricing = spec?.pricing as Record<string, unknown> | undefined

  // TTS pricing: spec.pricing.input.usd (per-million-token, Venice), else a per-token top-level price.
  // A top-level `pricing.prompt` is not read as the input price (Groq Orpheus prices it per
  // character). The cache price is read only when the same top-level pricing object gives a
  // per-token input price, so a per-character cache price is never shown per token.
  const topInput = readPerTokenTtsInput(raw)
  const cache_input = topInput !== undefined ? readInputOutputPricing(raw)?.cache_input : undefined

  return {
    ...base,
    type: 'tts',
    context_length: readContextLength(raw),
    pricing: {
      input: specPricing ? perMillionUsd(specPricing.input) : topInput,
      cache_input,
    },
    voices: toStrArray(spec?.voices),
  }
}
