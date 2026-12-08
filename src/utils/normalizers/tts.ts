import type { TtsModel } from '../../types'
import { extractBaseFields, toStrArray } from './base'
import {
  isPerMillionPricing,
  perMillionUsd,
  readContextLength,
  readInputOutputPricing,
  readPromptCompletionPricing,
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
  // The cache price and context length are read as the text normalizer reads them. A top-level
  // `pricing.prompt` is not read as the input price (Groq Orpheus prices it per character).

  return {
    ...base,
    type: 'tts',
    context_length: readContextLength(raw),
    pricing: {
      input: specPricing ? perMillionUsd(specPricing.input) : readPerTokenTtsInput(raw),
      cache_input: readPromptCompletionPricing(raw)?.cache_input,
    },
    voices: toStrArray(spec?.voices),
  }
}
