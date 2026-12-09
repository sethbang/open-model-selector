/**
 * Merge class names, filtering out falsy values.
 * Lightweight alternative to clsx/classnames for internal use.
 */
export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ')
}

/** Check whether a deprecation date is before `now` (epoch ms, default `Date.now()`).
 *  Date-only ISO 8601 strings ("2025-01-15") are parsed as UTC midnight per the
 *  ES spec, but we normalize explicitly to avoid any cross-engine ambiguity.
 *  A date equal to `now` is not past. An unparseable date is never past, so it
 *  is never hidden and never flagged. */
export function isDeprecated(dateStr: string, now: number = Date.now()): boolean {
  const epoch = epochMs(dateStr)
  if (epoch !== undefined) return epoch < now
  // For date-only strings, append UTC time explicitly so every engine
  // agrees on the interpretation (guards against non-standard formats).
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr + 'T00:00:00Z' : dateStr
  const ts = new Date(normalized).getTime()
  return !Number.isNaN(ts) && ts < now
}

/** A digit-only string as epoch milliseconds: 9-11 digits are seconds, 12-14 digits
 *  are milliseconds. Undefined for anything else. */
function epochMs(s: string): number | undefined {
  if (!/^\d{9,14}$/.test(s)) return undefined
  return s.length <= 11 ? Number(s) * 1000 : Number(s)
}

/** Display form of a deprecation date: the leading `YYYY-MM-DD` exactly as the
 *  provider wrote it, so `"2026-12-23T00:00:00.000Z"` shows as `2026-12-23`.
 *  It never goes through `Date` or `Intl`, which would shift the day by time
 *  zone and vary by locale. Anything not starting with a date is returned
 *  unchanged. A digit-only epoch (seconds or milliseconds) shows as its UTC
 *  `YYYY-MM-DD`. Display only: `isDeprecated` still reads the full string. */
export function formatDeprecationDate(date: string): string {
  const epoch = epochMs(date)
  if (epoch !== undefined) return new Date(epoch).toISOString().slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(0, 10) : date
}
