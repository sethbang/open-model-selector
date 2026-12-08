import { toNum, toStr } from './base'

/** A price as a number, or undefined when it is missing, not numeric or negative.
 *  OpenRouter sends `-1` to mean "unknown or variable", so no negative value is a price. */
export function toPrice(v: unknown): number | undefined {
  const n = toNum(v)
  return n === undefined || n < 0 ? undefined : n
}

/** True for Together AI's pricing object, whose `input`/`output` are USD per million tokens.
 *  The unit follows the object's shape, not the value's type: Together sends `hourly` and
 *  `finetune` keys next to `input`/`output`. Any other `input`/`output` object (Vercel AI
 *  Gateway) is USD per token. */
export function isPerMillionPricing(pricing: Record<string, unknown>): boolean {
  return 'hourly' in pricing || 'finetune' in pricing
}

/** An id that marks the model free, e.g. `acme/model-free` or `acme/model:free`. */
const FREE_ID = /[:-]free(?:$|[-/.:])/i

export interface InputOutputPricing {
  prompt?: number
  completion?: number
  cache_input?: number
  cache_write?: number
}

/** Read an `input`/`output` pricing object (Vercel AI Gateway, Together AI) as per-token prices.
 *
 *  Returns undefined unless `raw.pricing` is an object with `input` or `output` and with neither
 *  `prompt` nor `completion` (the OpenRouter shape, read by the caller).
 *
 *  When every present one of `input`/`output` is 0, the price is unknown rather than free and
 *  the result is `{}`, unless the id marks the model free. Tiered, regional and `fast` prices
 *  are ignored. */
export function readInputOutputPricing(
  raw: Record<string, unknown>,
): InputOutputPricing | undefined {
  const pricing = raw.pricing
  if (pricing === null || typeof pricing !== 'object' || Array.isArray(pricing)) return undefined
  const p = pricing as Record<string, unknown>
  if (!('input' in p) && !('output' in p)) return undefined
  if ('prompt' in p || 'completion' in p) return undefined

  const present = [toNum(p.input), toNum(p.output)].filter((v) => v !== undefined)
  if (present.length > 0 && present.every((v) => v === 0) && !FREE_ID.test(toStr(raw.id) ?? '')) {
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
