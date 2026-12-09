import { describe, it, expect } from 'vitest'
import { commandScore } from './command-score'
import { SEARCH_ORDER_QUERIES } from './search-order.queries'
import recorded from '../../test-fixtures/command-score-1.1.1.json'

/**
 * The vendored scorer against scores recorded from cmdk 1.1.1's published
 * `defaultFilter` (`npm pack cmdk@1.1.1`), frozen in
 * `test-fixtures/command-score-1.1.1.json`: every query in
 * `SEARCH_ORDER_QUERIES` against dataset and synthetic ids, bare and with the
 * row's keywords. Scores must match exactly, or search order changes.
 */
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

  it.each(recorded.cases.map((c) => [c.id, c] as const))('scores %j exactly', (_id, c) => {
    recorded.queries.forEach((query, q) => {
      expect(commandScore(c.id, query), `bare: ${query}`).toBe(c.bare[q])
      expect(commandScore(c.id, query, c.keywords), `keywords: ${query}`).toBe(c.withKeywords[q])
    })
  })
})
