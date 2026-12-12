import * as React from 'react'
import type { ListRow } from './use-list-navigation'

/** A row's shape for height estimates: with inline meta it is two-line; "badge" is the deprecation badge. */
export type RowKind = 'oneLine' | 'twoLine' | 'oneLineBadge' | 'twoLineBadge'

/** At or below this many matching rows, every row renders. */
export const FULL_RENDER_MAX = 100

/** Rows rendered above and below the viewport, in px. */
const OVERSCAN = 300
const OPTION = '[role="option"]'

interface RowWindowOptions {
  rows: readonly ListRow[]
  scrollerRef: React.RefObject<HTMLElement | null>
  activeIndex: number
  /** The row holding DOM focus (its star), or -1. */
  focusedIndex: number
  keyOf(row: ListRow): string
  kindOf(row: ListRow): RowKind
}

/** First index `i` with `offsets[i + 1] > y`. */
function lowerBound(offsets: number[], y: number): number {
  let lo = 0
  let hi = offsets.length - 2
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (offsets[mid + 1] > y) hi = mid
    else lo = mid + 1
  }
  return lo
}

/**
 * Which rows to render: every row at or below FULL_RENDER_MAX, or when the
 * scroller measures 0 high (jsdom, `display: none`); otherwise the rows within
 * OVERSCAN of the viewport (`start..end-1`), plus the active, focused and
 * scroll-target rows wherever they are (`pinned`).
 *
 * Row heights are measured after each commit and cached by key until the
 * scroller's width changes. An unmeasured row is estimated from the mean of
 * its kind's measured rows (31 px one-line and 34 px two-line before any).
 * `offsets[i]` is the top of row `i` in that model, so the rows `a..b-1` that
 * are not rendered take `offsets[b] - offsets[a]`. The model leaves out the
 * group headings and separator, a few dozen px that the overscan covers;
 * the final scroll to a row uses its element.
 */
export function useRowWindow({
  rows,
  scrollerRef,
  activeIndex,
  focusedIndex,
  keyOf,
  kindOf,
}: RowWindowOptions) {
  const [version, bump] = React.useReducer((n: number) => n + 1, 0)
  // Mutable state that never renders by itself.
  const [s] = React.useState(() => ({
    /** Measured height and kind by key. */
    heights: new Map<string, [number, RowKind]>(),
    top: 0,
    /** The scroller's clientHeight (a 300px guess until measured) and clientWidth. */
    height: 300,
    width: 0,
    /** The row whose scroll is still being applied, or -1. */
    target: -1,
    /**
     * The row index last scrolled to by `scrollToIndex`, or -1. It is reset to
     * -1 when the user scrolls (a scroll event whose `scrollTop` is not where
     * the last apply left it) or when `rows` changes identity, and is otherwise
     * kept, across any number of renders. Each width change makes it the scroll
     * target again, re-applied at most 4 times (`tries`) like any other target:
     * rows rewrap, and the popover takes its final width only after it opens.
     */
    held: -1,
    rows,
    /** Re-renders for changed heights (at most 4 in a row) and re-applies of the target (at most 4). */
    passes: 0,
    tries: 0,
    /** The last render's window, rendered indices (in order) and offsets. */
    start: 0,
    end: 0,
    rendered: [] as number[],
    offsets: [] as number[],
  }))
  const n = rows.length
  const full = n <= FULL_RENDER_MAX || !s.height
  if (s.rows !== rows) {
    s.rows = rows
    s.held = -1
  }

  const offsets = React.useMemo(() => {
    const out = [0]
    if (!full) {
      // Per kind: [sum, count] of the measured heights, each counted under its current kind.
      const kinds: Partial<Record<RowKind, number[]>> = {}
      s.heights.forEach(([h, kind]) => {
        const k = (kinds[kind] ??= [0, 0])
        k[0] += h
        k[1]++
      })
      rows.forEach((row, i) => {
        const kind = kindOf(row)
        const k = kinds[kind]
        // kind[1] is 'n' for oneLine*, 'w' for twoLine*.
        out.push(
          out[i] +
            (s.heights.get(keyOf(row))?.[0] ?? (k ? k[0] / k[1] : kind[1] === 'n' ? 31 : 34)),
        )
      })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version: the caches changed
  }, [rows, full, version])

  // Before the first measurement the viewport is taken as 300 px.
  const windowAt = (top: number) =>
    full
      ? [0, n]
      : [
          lowerBound(offsets, top - OVERSCAN),
          Math.min(n, lowerBound(offsets, top + s.height + OVERSCAN) + 1),
        ]
  const [start, end] = windowAt(s.top)
  const pinned = [activeIndex, focusedIndex, s.target].filter(
    (i, k, all) => all.indexOf(i) === k && i >= 0 && i < n && (i < start || i >= end),
  )
  Object.assign(s, {
    start,
    end,
    offsets,
    rendered: [...pinned, ...Array.from({ length: end - start }, (_, k) => start + k)].sort(
      (a, b) => a - b,
    ),
  })

  /** Scrolls row `i` into view: by the model when it is outside the window, else by its element. */
  const apply = (i: number) => {
    const el = scrollerRef.current!
    const before = el.scrollTop
    if (!i) el.scrollTop = 0
    else if (i < s.start || i >= s.end) {
      const o = s.offsets
      el.scrollTop = o[i] < before ? o[i] : o[i + 1] - el.clientHeight
    } else {
      const option = el.querySelectorAll(OPTION)[s.rendered.indexOf(i)]
      // The first row of a group brings its heading along.
      // (A group's rows wrapper follows its heading.)
      // Optional calls: plain jsdom has no scrollIntoView.
      if (option && !option.previousElementSibling) {
        option.parentElement!.previousElementSibling?.scrollIntoView?.({ block: 'nearest' })
      }
      option?.scrollIntoView?.({ block: 'nearest' })
    }
    s.top = el.scrollTop
    return s.top !== before
  }

  // Measure the rendered rows; then re-apply a pending scroll until the
  // heights settle. At most 4 re-renders in a row for changed heights, and 4
  // re-applies per scroll, so heights that never settle cannot loop. Nothing
  // here scrolls without a target.
  React.useLayoutEffect(() => {
    const el = scrollerRef.current!
    if (n <= FULL_RENDER_MAX) return
    let changed = el.clientHeight !== s.height
    s.height = el.clientHeight
    if (s.height) {
      el.querySelectorAll<HTMLElement>(OPTION).forEach((option, k) => {
        const row = rows[s.rendered[k]]
        const key = keyOf(row)
        const h = option.getBoundingClientRect().height
        const prev = s.heights.get(key)
        // The kind is stored too: a refetch can change it (a deprecation added).
        const kind = kindOf(row)
        if (h === prev?.[0] && kind === prev[1]) return
        s.heights.set(key, [h, kind])
        changed = true
      })
    }
    if (changed && s.passes++ < 4) bump()
    else if (s.target >= 0 && s.tries++ < 4 && apply(s.target)) {
      s.passes = 0
      bump()
    } else {
      s.target = -1
      s.passes = s.tries = 0
    }
  })

  // A width change (a restyle, a resized container) invalidates every height.
  React.useEffect(() => {
    const el = scrollerRef.current!
    s.width = el.clientWidth
    if (!window.ResizeObserver) return
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== s.width) {
        s.width = el.clientWidth
        s.heights.clear()
        if (s.held >= 0) {
          s.target = s.held
          s.tries = 0
        }
        bump()
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the scroller is the listbox, mounted once
  }, [])

  return {
    start,
    end,
    pinned,
    offsets,
    /** The scroller's scroll handler: re-renders when the window moves. */
    onScroll() {
      const top = scrollerRef.current!.scrollTop
      // Not where the last apply left it: the user scrolled.
      if (top !== s.top) s.held = -1
      s.top = top
      if (windowAt(s.top) + '' !== [start, end] + '') bump()
    },
    /** Scrolls row `i` into view (`nearest`), moving the window to it first when needed. */
    scrollToIndex(i: number) {
      s.target = s.held = full ? -1 : i
      s.tries = 0
      apply(i)
      if (!full) bump()
    },
  } as const
}
