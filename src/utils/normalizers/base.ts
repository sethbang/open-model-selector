import type { BaseModel } from '../../types'
import { inferProviderFamily } from './provider-families'

/** Safely coerce an unknown value to a number. Returns undefined for non-numeric/NaN. */
export function toNum(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return undefined
  const n = Number(v)
  return Number.isNaN(n) ? undefined : n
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
  const id = (raw.id as string) || (raw.model_id as string) || ''
  if (!id) throw new Error('Model missing required id field')

  const provider = explicitProvider(raw) ?? inferProviderFamily(id) ?? ''

  return {
    id,
    name: toStr(spec?.name) || toStr(raw.name) || toStr(raw.display_name) || id,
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
    // Deprecation info — lifecycle field, can appear on any model type.
    deprecation: toDeprecation(spec?.deprecation),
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
  const id = toStr(raw.id) || toStr(raw.model_id) || ''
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

function toDeprecation(v: unknown): { date: string } | undefined {
  if (v && typeof v === 'object') {
    const d = (v as { date?: unknown }).date
    if (typeof d === 'string') return { date: d }
  }
  return undefined
}
