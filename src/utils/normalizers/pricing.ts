import { toNum, toStr } from './base'

/** A price value as a finite number: a finite number, or a numeric string that is not blank.
 *  Undefined for anything else, including `Infinity`, `"1e400"`, `"  "`, booleans and arrays. */
export function toFiniteNum(v: unknown): number | undefined {
  let n: number
  if (typeof v === 'number') n = v
  else if (typeof v === 'string' && v.trim() !== '') n = Number(v)
  else return undefined
  return Number.isFinite(n) ? n : undefined
}

/** A price as a number, or undefined when it is missing, not a finite number or negative.
 *  OpenRouter sends `-1` to mean "unknown or variable", so no negative value is a price. */
export function toPrice(v: unknown): number | undefined {
  const n = toFiniteNum(v)
  return n === undefined || n < 0 ? undefined : n
}

/** A Venice `model_spec.pricing` entry (`{ usd }`, USD per million tokens) as a per-token
 *  price, or undefined when the entry or its `usd` is missing or not numeric. */
export function perMillionUsd(entry: unknown): number | undefined {
  const usd =
    entry && typeof entry === 'object' ? toFiniteNum((entry as { usd?: unknown }).usd) : undefined
  return usd === undefined ? undefined : usd / 1_000_000
}

/** True for Together AI's pricing object, whose `input`/`output` are USD per million tokens.
 *  The unit follows the object's shape, not the value's type: Together sends `hourly` and
 *  `finetune` keys next to `input`/`output`. Any other `input`/`output` object (Vercel AI
 *  Gateway) is USD per token. */
export function isPerMillionPricing(pricing: Record<string, unknown>): boolean {
  return 'hourly' in pricing || 'finetune' in pricing
}

/** Keys that say a pricing object's prices are per character, per second or per minute.
 *  `input`/`output` next to one of them are not per-token prices. A realtime session cost
 *  (`realtime_session_duration_cost_per_second`) is charged on top of token prices, so it
 *  is not one of them. */
const NON_TOKEN_UNIT_KEYS = [
  'speech_input_character_cost',
  'speech_output_cost_per_second',
  'transcription_duration_cost_per_second',
]

/** True when the pricing object prices by character, second or minute rather than by token
 *  (Vercel AI Gateway speech and transcription, Together AI `transcribe.price_per_minute`). */
export function hasNonTokenUnit(pricing: Record<string, unknown>): boolean {
  if (NON_TOKEN_UNIT_KEYS.some((k) => k in pricing)) return true
  const transcribe = pricing.transcribe
  return typeof transcribe === 'object' && transcribe !== null && 'price_per_minute' in transcribe
}

/** An id that marks the model free, e.g. `acme/model-free` or `acme/model:free`. */
const FREE_ID = /[:-]free(?:$|[-/.:])/i

/** True when the model's `id` or, failing that, its `model_id` marks it free (see `FREE_ID`).
 *  Internal: not exported from the package entries. */
export function isFreeModelId(raw: Record<string, unknown>): boolean {
  return [raw.id, raw.model_id].some((v) => FREE_ID.test(toStr(v) ?? ''))
}

export interface InputOutputPricing {
  prompt?: number
  completion?: number
  cache_input?: number
  cache_write?: number
}

/** Read an `input`/`output` pricing object (Vercel AI Gateway, Together AI) as per-token prices.
 *
 *  Returns undefined unless `raw.pricing` is an object with `input` or `output` and with neither
 *  `prompt` nor `completion` (the OpenRouter shape, read by the caller), and has no
 *  per-character, per-second or per-minute unit key (see `hasNonTokenUnit`).
 *
 *  A negative or non-finite value is unknown (see `toPrice`). When every known one of
 *  `input`/`output` is 0 and at least one is known, the price is unknown rather than free and
 *  the result is `{}`, unless the `id` or `model_id` marks the model free. Tiered, regional and `fast` prices
 *  are ignored. */
export function readInputOutputPricing(
  raw: Record<string, unknown>,
): InputOutputPricing | undefined {
  const pricing = raw.pricing
  if (pricing === null || typeof pricing !== 'object' || Array.isArray(pricing)) return undefined
  const p = pricing as Record<string, unknown>
  if (!('input' in p) && !('output' in p)) return undefined
  if ('prompt' in p || 'completion' in p) return undefined
  if (hasNonTokenUnit(p)) return undefined

  const present = [toPrice(p.input), toPrice(p.output)].filter((v) => v !== undefined)
  if (present.length > 0 && present.every((v) => v === 0) && !isFreeModelId(raw)) {
    return {}
  }

  const perMillion = isPerMillionPricing(p)
  const read = (v: unknown): number | undefined => {
    const n = toPrice(v)
    return n !== undefined && perMillion ? n / 1_000_000 : n
  }
  return {
    prompt: read(p.input),
    completion: read(p.output),
    cache_input: read(p.cached_input ?? p.input_cache_read),
    cache_write: read(p.input_cache_write),
  }
}

/** Read prompt/completion pricing (OpenRouter, OpenAI and most OpenAI-compatible APIs) as
 *  per-token prices. The values are per token already.
 *
 *  Returns undefined when `raw.pricing` is not an object or has a per-character, per-second
 *  or per-minute unit key (see `hasNonTokenUnit`). OpenRouter names the cache prices
 *  `input_cache_read` / `input_cache_write`; other providers use `cache_input` / `cache_write`.
 *  Both are accepted. A negative, blank or non-finite value is undefined (see `toPrice`). */
export function readPromptCompletionPricing(
  raw: Record<string, unknown>,
): InputOutputPricing | undefined {
  const pricing = raw.pricing
  if (pricing === null || typeof pricing !== 'object' || Array.isArray(pricing)) return undefined
  const p = pricing as Record<string, unknown>
  if (hasNonTokenUnit(p)) return undefined
  return {
    prompt: toPrice(p.prompt),
    completion: toPrice(p.completion),
    cache_input: toPrice(p.cache_input) ?? toPrice(p.input_cache_read),
    cache_write: toPrice(p.cache_write) ?? toPrice(p.input_cache_write),
  }
}

/** Per-token prices for an image or TTS model, read in the text normalizer's order for a
 *  top-level `pricing`: an `input`/`output` object first, else the prompt/completion shape.
 *  An `input`/`output` object keeps only its cache prices, with the same unit and all-zero
 *  rules as for text: its `input`/`output` are never read as `prompt`/`completion` here. */
export function readNonTextTokenPricing(
  raw: Record<string, unknown>,
): InputOutputPricing | undefined {
  const io = readInputOutputPricing(raw)
  if (io) return { cache_input: io.cache_input, cache_write: io.cache_write }
  return readPromptCompletionPricing(raw)
}

/** The context window in tokens: the first positive finite value of `context_length`,
 *  `context_window`, `max_context_length` and Venice `model_spec.availableContextTokens`.
 *  Undefined when none is set; `0` and negative values mean unknown. */
export function readContextLength(raw: Record<string, unknown>): number | undefined {
  const spec = raw.model_spec as Record<string, unknown> | undefined
  for (const v of [
    raw.context_length,
    raw.context_window,
    raw.max_context_length,
    spec?.availableContextTokens,
  ]) {
    const n = toNum(v)
    if (n !== undefined && n > 0) return n
  }
  return undefined
}
