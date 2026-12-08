import { defaultFilter } from 'cmdk'
import type { AnyModel } from '../types'

/**
 * Builds the description-inclusive search text for each model: id -> `name id
 * provider type description`, lowercased once. Rebuild it only when the model list
 * changes, not per keystroke.
 */
export function buildSearchIndex(models: readonly AnyModel[]): Map<string, string> {
  const index = new Map<string, string>()
  for (const m of models) {
    index.set(
      String(m.id).trim(),
      `${m.name ?? ''} ${m.id} ${m.provider ?? ''} ${m.type ?? ''} ${m.description ?? ''}`.toLowerCase(),
    )
  }
  return index
}

/**
 * Creates the filter passed to cmdk. Scores fall into disjoint bands:
 * - short-field fuzzy match (id plus keywords): `1 + defaultFilter(...)`, in (1, 2]
 * - every search word is a substring of the model's full text (including the
 *   description): `0.5`
 * - otherwise `0`
 *
 * A whitespace-only search scores `1` so every row stays visible in list order.
 * Rows without an index entry (such as the system-default row) can only match
 * through the short-field band.
 */
export function createModelFilter(
  index: ReadonlyMap<string, string>,
): (value: string, search: string, keywords?: string[]) => number {
  // cmdk calls the filter once per item with the same search; split it once per keystroke.
  let lastSearch: string | undefined
  let words: string[] = []
  return (value, search, keywords) => {
    if (search !== lastSearch) {
      lastSearch = search
      words = search.toLowerCase().split(/\s+/).filter(Boolean)
    }
    if (words.length === 0) return 1

    const fuzzy = defaultFilter(value, search, keywords)
    if (fuzzy > 0) return 1 + fuzzy

    const text = index.get(value)
    if (text === undefined) return 0
    for (const word of words) {
      if (!text.includes(word)) return 0
    }
    return 0.5
  }
}
