import type { BaseModel } from '../../types'
import { inferProviderFamily } from './provider-families'

/** Safely coerce an unknown value to a number. Returns undefined for booleans,
 *  non-numeric strings, NaN and non-finite values (`Infinity`, `'Infinity'`). */
export function toNum(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return undefined
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}

/** Strict boolean guard. Returns the value when it is a real boolean, undefined otherwise.
 *  Does not coerce truthy/falsy values — an object like `{ enabled: true }` is rejected. */
export function toBool(v: unknown): boolean | undefined {
  return typeof v === 'boolean' ? v : undefined
}

/** Strict string guard. Returns the value when it is a real string, undefined otherwise. */
export function toStr(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined
}

/** A model id: a non-blank string as is, or a finite number converted with `String`.
 *  Undefined for anything else (missing, blank, NaN, Infinity, objects, booleans). */
export function toId(v: unknown): string | undefined {
  if (typeof v === 'string') return v.trim() ? v : undefined
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return undefined
}

/** Strict string-array guard. Returns the array when every element is a string, undefined otherwise. */
export function toStrArray(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined
  return v.every((x) => typeof x === 'string') ? (v as string[]) : undefined
}

/** Extract shared BaseModel fields from a raw API response object.
 *  Venice nests most metadata under model_spec; other providers use top-level fields.
 *  This helper checks both locations with model_spec taking priority for Venice-specific fields. */
export function extractBaseFields(raw: Record<string, unknown>): Omit<BaseModel, 'type'> {
  const spec = raw.model_spec as Record<string, unknown> | undefined
  const id = toId(raw.id) ?? toId(raw.model_id) ?? ''
  if (!id) throw new Error('Model missing required id field')

  const provider = explicitProvider(raw) ?? inferProviderFamily(id) ?? ''

  return {
    id,
    name: nonBlank(spec?.name) ?? nonBlank(raw.name) ?? nonBlank(raw.display_name) ?? id,
    provider,
    // `released` is the model's release date where a provider sends both; 0 means unknown.
    created: toNum(raw.released) ?? toNum(raw.created) ?? 0,
    description: toStr(spec?.description) || toStr(raw.description) || undefined,
    // Venice-specific fields — always nested under model_spec, never top-level
    betaModel: toBool(spec?.betaModel) ?? toBool(raw.betaModel),
    privacy: toPrivacy(spec?.privacy) ?? toPrivacy(raw.privacy),
    offline: toBool(spec?.offline) ?? toBool(raw.offline),
    modelSource: toStr(spec?.modelSource) ?? toStr(raw.modelSource),
    traits: toStrArray(spec?.traits) ?? toStrArray(raw.traits),
    // Deprecation info — lifecycle field, can appear on any model type. The first of
    // Venice's model_spec.deprecation, OpenAI's shutdown_date, OpenRouter's expiration_date,
    // Vercel's deprecated_at (epoch ms) and Mistral's deprecation. Strings are kept as sent.
    deprecation:
      toDeprecation(spec?.deprecation) ??
      toDateObj(raw.shutdown_date) ??
      toDateObj(raw.expiration_date) ??
      fromEpochMs(raw.deprecated_at) ??
      toDateObj(raw.deprecation) ??
      toDeprecation(raw.deprecation),
    // CLIENT-SIDE OVERLAY: is_favorite is never returned by any API.
    is_favorite: false,
  }
}

// Values that name an account, a host placeholder or a path segment, never a vendor.
const NOT_A_PROVIDER = new Set(['system', 'openai-internal', 'models'])
const ACCOUNT_ID = /^(user|org|acct)[-_]/

/** A provider slug from one candidate value, or undefined when it is unusable: empty,
 *  an account id, an email, or a placeholder such as `system`. Strips one leading `~`
 *  (OpenRouter's alias marker), lowercases and joins words with `-`. */
function toProviderSlug(v: unknown): string | undefined {
  const s = toStr(v)?.trim().replace(/^~/, '')
  if (!s) return undefined
  const lower = s.toLowerCase()
  if (NOT_A_PROVIDER.has(lower) || ACCOUNT_ID.test(lower) || lower.includes('@')) return undefined
  return lower.replace(/[\s_]+/g, '-')
}

/** The vendor a response names for a model: the first usable value of the id's
 *  `vendor/` prefix, `organization` and `owned_by`. Undefined when none is usable. */
export function explicitProvider(raw: Record<string, unknown>): string | undefined {
  const id = toId(raw.id) ?? toId(raw.model_id) ?? ''
  const slash = id.indexOf('/')
  return (
    (slash > 0 ? toProviderSlug(id.slice(0, slash)) : undefined) ??
    toProviderSlug(raw.organization) ??
    toProviderSlug(raw.owned_by)
  )
}

function toPrivacy(v: unknown): 'private' | 'anonymized' | undefined {
  return v === 'private' || v === 'anonymized' ? v : undefined
}

/** A string with something other than whitespace in it, as sent. Undefined otherwise. */
function nonBlank(v: unknown): string | undefined {
  const s = toStr(v)
  return s && s.trim() ? s : undefined
}

/** `{ date }` for a non-empty string, or for an integer of 9-14 digits (epoch seconds
 *  or milliseconds, the range `isDeprecated` reads) kept as its digit string.
 *  Undefined otherwise. */
function toDateObj(v: unknown): { date: string } | undefined {
  if (typeof v === 'number') {
    return Number.isSafeInteger(v) && /^\d{9,14}$/.test(String(v)) ? { date: String(v) } : undefined
  }
  return typeof v === 'string' && v.trim() !== '' ? { date: v } : undefined
}

/** `{ date }` from an object with a non-empty string `date`, undefined otherwise. */
function toDeprecation(v: unknown): { date: string } | undefined {
  return v && typeof v === 'object' ? toDateObj((v as { date?: unknown }).date) : undefined
}

// The largest epoch-ms value a Date can hold; toISOString() throws past it.
const MAX_DATE_MS = 8.64e15

/** `{ date }` as an ISO string from a positive epoch-ms number, undefined otherwise. */
function fromEpochMs(v: unknown): { date: string } | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > MAX_DATE_MS) return undefined
  return { date: new Date(v).toISOString() }
}
