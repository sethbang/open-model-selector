import { describe, it, expect, vi, afterEach } from 'vitest'
import { cn, isDeprecated, formatDeprecationDate } from './helpers'

describe('cn', () => {
  it('joins truthy class names', () => {
    expect(cn('a', 'b', 'c')).toBe('a b c')
  })

  it('filters out falsy values', () => {
    expect(cn('a', undefined, null, false, 'b')).toBe('a b')
  })

  it('returns empty string when all values are falsy', () => {
    expect(cn(undefined, null, false)).toBe('')
  })
})

describe('isDeprecated', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns true when date-only string is in the past', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-06-15T12:00:00Z'))
    expect(isDeprecated('2025-01-15')).toBe(true)
  })

  it('returns false when date-only string is in the future', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-06-15T12:00:00Z'))
    expect(isDeprecated('2025-12-01')).toBe(false)
  })

  it('returns true when full ISO datetime is in the past', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-06-15T12:00:00Z'))
    expect(isDeprecated('2025-01-15T00:00:00Z')).toBe(true)
  })

  it('returns false when full ISO datetime is in the future', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-06-15T12:00:00Z'))
    expect(isDeprecated('2025-12-01T00:00:00Z')).toBe(false)
  })

  it('treats date-only strings consistently as UTC midnight', () => {
    vi.useFakeTimers()
    // Set current time to just after UTC midnight on Jan 15
    vi.setSystemTime(new Date('2025-01-15T00:00:01Z'))
    // "2025-01-15" should be in the past (UTC midnight < 1 second past midnight)
    expect(isDeprecated('2025-01-15')).toBe(true)
  })

  it('returns false when date-only string matches current UTC date at midnight exactly', () => {
    vi.useFakeTimers()
    // Set current time to exactly UTC midnight on Jan 15
    vi.setSystemTime(new Date('2025-01-15T00:00:00Z'))
    // "2025-01-15" parses as UTC midnight, which equals now — not strictly less, so false
    expect(isDeprecated('2025-01-15')).toBe(false)
  })

  it('returns false for invalid date strings', () => {
    expect(isDeprecated('not-a-date')).toBe(false)
    expect(isDeprecated('')).toBe(false)
  })

  it('isDeprecated takes an explicit now', () => {
    const midnight = Date.parse('2026-12-08T00:00:00Z')
    expect(isDeprecated('2026-12-08', midnight)).toBe(false)
    expect(isDeprecated('2026-12-08', midnight + 1)).toBe(true)
    expect(isDeprecated('2026-12-08T00:00:00.000Z', midnight + 1)).toBe(true)
    expect(isDeprecated('not-a-date', midnight)).toBe(false)
  })
})

describe('formatDeprecationDate', () => {
  it('keeps only the date of an ISO string with a time', () => {
    expect(formatDeprecationDate('2026-12-23T00:00:00.000Z')).toBe('2026-12-23')
  })

  it('does not shift the day for a late time or a zone offset', () => {
    expect(formatDeprecationDate('2026-12-23T23:59:59-08:00')).toBe('2026-12-23')
  })

  it('leaves a plain date unchanged', () => {
    expect(formatDeprecationDate('2026-12-23')).toBe('2026-12-23')
  })

  it('passes a non-date string through', () => {
    expect(formatDeprecationDate('soon')).toBe('soon')
    expect(formatDeprecationDate('Dec 23, 2026')).toBe('Dec 23, 2026')
    expect(formatDeprecationDate('')).toBe('')
  })
})

describe('epoch-string dates', () => {
  const now = Date.UTC(2026, 0, 1)

  it('isDeprecated parses epoch-seconds and epoch-ms strings', () => {
    expect(isDeprecated(String(Date.UTC(2025, 0, 1) / 1000), now)).toBe(true)
    expect(isDeprecated(String(Date.UTC(2027, 0, 1) / 1000), now)).toBe(false)
    expect(isDeprecated(String(Date.UTC(2025, 0, 1)), now)).toBe(true)
    expect(isDeprecated(String(Date.UTC(2027, 0, 1)), now)).toBe(false)
  })

  it('leaves other digit strings on the Date.parse path', () => {
    expect(isDeprecated('2025', now)).toBe(true)
    expect(isDeprecated('12345678', now)).toBe(false)
  })

  it('formatDeprecationDate shows YYYY-MM-DD for an epoch-seconds or epoch-ms string', () => {
    expect(formatDeprecationDate(String(Date.UTC(2026, 4, 1) / 1000))).toBe('2026-05-01')
    expect(formatDeprecationDate(String(Date.UTC(2026, 4, 1)))).toBe('2026-05-01')
  })
})
