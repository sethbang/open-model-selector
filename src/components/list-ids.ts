/**
 * Option ids. A model id can hold anything (spaces, quotes, `#`, unicode, ids
 * that differ only in case), so option ids never derive from it. Each row gets
 * its position in the unsearched catalog instead, assigned once per catalog, so
 * an option keeps its id while the search changes.
 */

/** The DOM id of the option at catalog position `index` in the list `listId`. */
export function optionId(listId: string, index: number): string {
  return `${listId}-o${index}`
}

/** Maps each row value (exact string, case-sensitive) to its catalog position. */
export function assignOptionIndexes(values: readonly string[]): ReadonlyMap<string, number> {
  const indexes = new Map<string, number>()
  values.forEach((value, index) => {
    if (!indexes.has(value)) indexes.set(value, index)
  })
  return indexes
}

/** `useId()` output reduced to characters that are safe in an id and a CSS selector. */
export function safeDomId(id: string): string {
  return id.replace(/[^A-Za-z0-9_-]/g, '')
}
