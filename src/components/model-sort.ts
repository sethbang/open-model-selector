import type { AnyModel } from '../types'

/**
 * "Newest" order: known `created` dates first, newest to oldest, then models with
 * an unknown date (`0`) by name. Models that share a known date compare equal, so
 * a stable sort keeps their input order.
 */
export function compareNewest(a: AnyModel, b: AnyModel): number {
  const aKnown = a.created !== 0
  const bKnown = b.created !== 0
  if (aKnown && bKnown) return b.created - a.created
  if (aKnown) return -1
  if (bKnown) return 1
  return (a.name || a.id).localeCompare(b.name || b.id)
}
