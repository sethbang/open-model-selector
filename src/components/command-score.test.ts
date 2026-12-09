import { describe, it, expect } from 'vitest'
import { commandScore } from './command-score'
import { SEARCH_ORDER_QUERIES } from './search-order.queries'
import recorded from '../../test-fixtures/command-score-1.1.1.json'

/**
 * The vendored scorer against scores recorded from cmdk 1.1.1's published
 * `defaultFilter` (`npm pack cmdk@1.1.1`), frozen in
 * `test-fixtures/command-score-1.1.1.json`: every query in
 * `SEARCH_ORDER_QUERIES` against dataset and synthetic ids, bare and with the
 * row's keywords. Scores must match (see `expectScore`), or search order changes.
 */
/**
 * The scores come from products of `Math.pow` terms, and JS engines (V8 in
 * Node 22 vs 24) can differ in the last bit of `Math.pow`. So a score is
 * compared with a relative tolerance of 1e-12. That still catches any change
 * to a scorer weight (0.17 to 0.18 fails most cases); 0 (no match) and 1
 * (exact match) must be exact.
 */
function expectScore(actual: number, recordedScore: number, label: string): void {
  if (recordedScore === 0 || recordedScore === 1) {
    expect(actual, label).toBe(recordedScore)
    return
  }
  const tolerance = 1e-12 * Math.max(1, Math.abs(recordedScore))
  expect(
    Math.abs(actual - recordedScore),
    `${label}: ${actual} vs ${recordedScore}`,
  ).toBeLessThanOrEqual(tolerance)
}

describe('commandScore matches cmdk 1.1.1', () => {
  it('records the current query set', () => {
    expect(recorded.queries).toEqual(SEARCH_ORDER_QUERIES)
    for (const ch of ['_', '-', '.', '/', ':']) {
      expect(
        recorded.cases.some((c) => c.id.includes(ch)),
        ch,
      ).toBe(true)
    }
    expect(recorded.cases.some((c) => /\d/.test(c.id))).toBe(true)
    expect(recorded.cases.length).toBeGreaterThanOrEqual(60)
  })

  it.each(recorded.cases.map((c) => [c.id, c] as const))('scores %j as recorded', (_id, c) => {
    recorded.queries.forEach((query, q) => {
      expectScore(commandScore(c.id, query), c.bare[q], `bare: ${query}`)
      expectScore(commandScore(c.id, query, c.keywords), c.withKeywords[q], `keywords: ${query}`)
    })
  })
})
