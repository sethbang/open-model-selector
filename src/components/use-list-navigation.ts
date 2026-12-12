import * as React from 'react'
import type { AnyModel } from '../types'

/** One row of the list: the system-default row, or a model in its group. */
export type ListRow =
  { kind: 'system' } | { kind: 'model'; model: AnyModel; group: 'favorites' | 'all' }

/** The group a row renders in. Rows of one group are contiguous. */
export const groupOf = (row: ListRow): string => (row.kind === 'system' ? 'system' : row.group)

interface ListNavigationOptions {
  search: string
  /** The row value to start on (the current selection); the first row when absent or not found. */
  initialValue?: string
  valueOf(row: ListRow): string
  onSelect(row: ListRow): void
}

/**
 * The active row and the list keys, as cmdk 1.1.1 handled them: ArrowUp/Down
 * (Alt for the next or previous group, Meta for the last or first row),
 * Ctrl+N/J/P/K, Home, End and Enter, with no wrap and nothing while an IME
 * composes.
 *
 * The active row is tracked by row key (`valueOf`), so it stays active while it exists
 * (sort, refetch, a favourite moving it between groups). On mount the
 * `initialValue` row is active. When the active row is gone (or the
 * `initialValue` row is not among the rows) and when the search changes, the
 * first row becomes active.
 */
export function useListNavigation(rows: readonly ListRow[], opts: ListNavigationOptions) {
  const { search, valueOf } = opts
  const [state, setState] = React.useState<{ value: string | null; search: string }>({
    value: opts.initialValue ?? null,
    search,
  })

  let activeIndex = -1
  if (state.search === search && state.value !== null) {
    activeIndex = rows.findIndex((row) => valueOf(row) === state.value)
  }
  if (activeIndex === -1 && rows.length > 0) activeIndex = 0
  const activeValue = activeIndex >= 0 ? valueOf(rows[activeIndex]) : null

  // Commit an automatic re-activation, so a removed row that comes back later
  // does not take the active row back. A render-phase update of this
  // component's own state: React re-renders it before committing.
  if (state.value !== activeValue || state.search !== search) {
    setState({ value: activeValue, search })
  }

  const latest = React.useRef({ rows, activeIndex, activeValue, opts })
  latest.current = { rows, activeIndex, activeValue, opts }

  const setActiveValue = React.useCallback((value: string | null) => {
    const { activeValue: current, opts: o } = latest.current
    if (value !== current) setState({ value, search: o.search })
  }, [])

  const onKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return
      const { rows: list, activeIndex: index, opts: o } = latest.current
      const last = list.length - 1
      const step = (delta: number) => Math.min(Math.max(index + delta, 0), last)

      // First row of the next group, or of the previous one; one row when there is none.
      const byGroup = (delta: 1 | -1) => {
        const group = groupOf(list[index])
        let k = index
        while (k >= 0 && k <= last && groupOf(list[k]) === group) k += delta
        if (k < 0 || k > last) return step(delta)
        if (delta === -1) {
          const previous = groupOf(list[k])
          while (k > 0 && groupOf(list[k - 1]) === previous) k--
        }
        return k
      }
      const move = (delta: 1 | -1) =>
        last < 0 ? -1 : e.metaKey ? (delta > 0 ? last : 0) : e.altKey ? byGroup(delta) : step(delta)

      let target: number | undefined
      switch (e.key) {
        case 'n':
        case 'j':
          if (e.ctrlKey) target = move(1)
          break
        case 'p':
        case 'k':
          if (e.ctrlKey) target = move(-1)
          break
        case 'ArrowDown':
          target = move(1)
          break
        case 'ArrowUp':
          target = move(-1)
          break
        case 'Home':
          target = 0
          break
        case 'End':
          target = last
          break
        case 'Enter':
          e.preventDefault()
          if (index >= 0) o.onSelect(list[index])
          return
      }
      if (target === undefined) return
      e.preventDefault()
      if (target >= 0 && target <= last) setActiveValue(o.valueOf(list[target]))
    },
    [setActiveValue],
  )

  return { activeValue, activeIndex, setActiveValue, onKeyDown }
}
