'use client'

import * as React from 'react'
import { ModelItem, optionAttributes, renderInlineMeta } from './model-item'
import { SEP } from './model-tooltip'
import { optionId } from './list-ids'
import { groupOf, type ListRow } from './use-list-navigation'
import { useRowWindow, type RowKind } from './use-row-window'
import { useStableCallback } from '../hooks/use-stable-callback'
import { Check } from './icons'
import type { AnyModel } from '../types'

const kinds = new WeakMap<AnyModel, RowKind>()

/**
 * @internal A row's shape for height estimates, kept per model object. A
 * provider always shows in the inline meta.
 * Keyed by object identity: a model object mutated in place keeps its first kind.
 */
export const kindOf = (row: ListRow): RowKind => {
  if (row.kind === 'system') return 'oneLine'
  const m = row.model
  let k = kinds.get(m)
  if (!k)
    kinds.set(
      m,
      (k =
        `${m.provider || renderInlineMeta(m) ? 'two' : 'one'}Line${m.deprecation ? 'Badge' : ''}` as RowKind),
    )
  return k
}

/** Sentinel value representing system default model selection */
export const SYSTEM_DEFAULT_VALUE = 'system_default' as const

/** The key a model row is tracked by: its id behind a `#`, so no id can equal the system-default sentinel. */
export const modelKey = (id: string): string => '#' + id

/** The value a row is tracked and selected by: the model id, or the system-default sentinel. */
export const rowValue = (row: ListRow): string =>
  row.kind === 'system' ? SYSTEM_DEFAULT_VALUE : row.model.id

/**
 * The key a row is tracked by while active. A model's key has a `#` prefix, so
 * a model whose id is `system_default` never matches the system row.
 */
export const rowKey = (row: ListRow): string =>
  row.kind === 'system' ? SYSTEM_DEFAULT_VALUE : modelKey(row.model.id)

/** The key of the row a selector `value` names; `undefined` (no value) passes through. */
export const valueKey = (value: string | undefined, systemShown: boolean): string | undefined =>
  value === SYSTEM_DEFAULT_VALUE && systemShown
    ? value
    : value === undefined
      ? value
      : modelKey(value)

/**
 * A row's option id. The system row is position 0; a model is its catalog
 * position plus one, so a model whose id is `system_default` still gets its own.
 */
export const rowOptionId = (
  listId: string,
  modelIndexes: ReadonlyMap<string, number>,
  row: ListRow,
): string =>
  optionId(listId, row.kind === 'system' ? 0 : (modelIndexes.get(row.model.id) ?? -2) + 1)

export interface ModelListProps {
  /** The listbox's DOM id; option ids derive from it. */
  id: string
  /** The rows to show, in order (system, Favorites, All Models). */
  rows: ListRow[]
  /** Each model id's catalog position (see `list-ids.ts` and `rowOptionId`). */
  optionIndexes: ReadonlyMap<string, number>
  activeIndex: number
  setActiveValue(v: string | null): void
  /**
   * Navigation keys from inside the list (a focused star). Enter is not passed
   * on. A key it handles moves focus to `inputRef`, the search input.
   */
  onKeyDown(e: React.KeyboardEvent<HTMLElement>): void
  inputRef: React.RefObject<HTMLInputElement | null>
  /**
   * Changes when the active row should be scrolled into view: a navigation
   * key or a search change. Above 0 on mount, the active row is scrolled into
   * view on mount (opening with a value). Other changes (sort, refetch,
   * pointer) never scroll.
   */
  scrollRequest: number
  /**
   * Nonzero while the keyboard drives the list (a handled navigation key or a
   * search change, until the pointer moves): the active row shows its tooltip
   * after a pause. Each keyboard move changes it, which restarts the pause.
   */
  keyboardOpen: number
  /** The current selection (check mark). */
  value?: string
  pastIds: Set<string>
  onSelect(id: string): void
  onToggleFavorite(id: string): void
  emptyText: string
  showEmpty: boolean
  showSeparator: boolean
  /** Loading and error states, rendered first inside the listbox. */
  children?: React.ReactNode
}

const GROUP_LABELS = { favorites: 'Favorites', all: 'All Models' } as const

/**
 * The listbox: the system-default row, a separator, then the Favorites and All
 * Models groups. Above FULL_RENDER_MAX matching rows only the rows near the
 * viewport render (see `useRowWindow`), plus the active and focused rows; the
 * rows between rendered ones take a spacer inside their group. Focus stays on
 * the search input, which names the active row with `aria-activedescendant`.
 */
export function ModelList({
  id,
  rows,
  optionIndexes,
  activeIndex,
  setActiveValue,
  onKeyDown,
  inputRef,
  scrollRequest,
  keyboardOpen,
  value,
  pastIds,
  onSelect,
  onToggleFavorite,
  emptyText,
  showEmpty,
  showSeparator,
  children,
}: ModelListProps) {
  const listRef = React.useRef<HTMLDivElement>(null)
  /** A pointer press is in progress inside the list (its focus is not keyboard focus). */
  const byPointer = React.useRef(false)
  const idOf = (row: ListRow) => rowOptionId(id, optionIndexes, row)
  // By option id: a model's id can equal the system row's value.
  const indexOf = (optionId?: string) => rows.findIndex((r) => idOf(r) === optionId)
  const active = activeIndex >= 0 ? rows[activeIndex] : null
  const activeKey = active && rowKey(active)

  // The row whose star has focus stays mounted. It only matters when the window
  // moves, which always comes with a render. While a toggled star's row moves
  // to the other group, the old star still has focus during that render, so
  // the row is pinned in its new place and the refocus below finds it.
  const refocusStar = React.useRef<string | null>(null)
  const win = useRowWindow({
    rows,
    scrollerRef: listRef,
    activeIndex,
    focusedIndex: indexOf(
      listRef.current?.ownerDocument.activeElement?.closest('[role="option"]')?.id,
    ),
    keyOf: idOf,
    kindOf,
  })
  const shown = (i: number) => (i >= win.start && i < win.end) || win.pinned.includes(i)

  // Pointer moves activate without scrolling (they never change scrollRequest).
  const activateKey = useStableCallback((v: string) => {
    if (v !== activeKey) setActiveValue(v)
  })
  // A model row reports its id; the active row is tracked by key.
  const activateModel = useStableCallback((id: string) => activateKey(modelKey(id)))

  // Scroll the active row into view when asked (a navigation key, a search
  // change, a mount with a value). Only scrollRequest triggers it, so a sort or a refetch leaves the
  // scroll alone. Before paint, so the window and the scroll change in one frame.
  React.useLayoutEffect(() => {
    if (scrollRequest > 0 && activeIndex >= 0) win.scrollToIndex(activeIndex)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [scrollRequest])

  // A star that had focus when it was toggled gets it back after its row moves
  // to the other group (and remounts there), before paint. focus() scrolls it
  // into view.
  const toggleFavorite = useStableCallback((modelId: string) => {
    const focused = listRef.current?.ownerDocument.activeElement
    if (focused?.closest('[role="option"]')?.getAttribute('data-oms-value') === modelId) {
      refocusStar.current = modelId
    }
    onToggleFavorite(modelId)
  })
  React.useLayoutEffect(() => {
    const modelId = refocusStar.current
    const list = listRef.current
    if (modelId === null || !list) return
    const doc = list.ownerDocument
    // Still focused (the row has not moved yet): wait for the next commit.
    if (doc.activeElement && doc.activeElement !== doc.body) {
      if (
        doc.activeElement.closest('[role="option"]')?.getAttribute('data-oms-value') !== modelId
      ) {
        refocusStar.current = null
      }
      return
    }
    refocusStar.current = null
    // The host may have removed the model.
    const row = rows.find((r) => r.kind === 'model' && r.model.id === modelId)
    if (row) list.querySelector<HTMLElement>(`#${idOf(row)} .oms-star-btn`)?.focus()
  })

  const select = useStableCallback(onSelect)
  // A navigation key on a star moves the active row and returns focus to the
  // search input, so aria-activedescendant is always on a focused element.
  const listKeys = (e: React.KeyboardEvent<HTMLElement>) => {
    // Radix prevents Escape before this runs: only a key handled here moves focus.
    const was = e.defaultPrevented
    if (e.key !== 'Enter') {
      onKeyDown(e)
      if (!was && e.defaultPrevented) inputRef.current?.focus()
    }
  }

  /**
   * The rows `from..to-1` of one group: each rendered row, and a spacer for
   * every run of rows that is not. aria-setsize counts the group's matching rows.
   */
  const renderRows = (
    from: number,
    to: number,
    row: (i: number, pos: number) => React.ReactNode,
  ) => {
    const out: React.ReactNode[] = []
    let gap = -1
    const spacer = (i: number) => {
      if (gap >= 0) {
        out.push(
          <div
            key={`s${gap}`}
            role="presentation"
            aria-hidden
            data-oms-spacer=""
            style={{ height: win.offsets[i] - win.offsets[gap] }}
          />,
        )
      }
      gap = -1
    }
    for (let i = from; i < to; i++) {
      if (shown(i)) {
        spacer(i)
        out.push(row(i, i - from + 1))
      } else if (gap < 0) gap = i
    }
    spacer(to)
    return out
  }

  const hasSystem = rows.length > 0 && rows[0].kind === 'system'
  const systemActive = active?.kind === 'system'
  // Rows are system, Favorites, All Models, in that order.
  let allFrom = +hasSystem
  while (allFrom < rows.length && groupOf(rows[allFrom]) === 'favorites') allFrom++

  const renderGroup = (group: 'favorites' | 'all', from: number, to: number) => {
    // As in 0.5.0, All Models stays in the DOM (hidden) when nothing in it matches.
    if (from === to && group === 'favorites') return null
    const label = GROUP_LABELS[group]
    const headingId = `${id}-${group}`
    return (
      <div data-oms-group="" role="presentation" hidden={from === to || undefined}>
        <div aria-hidden id={headingId} data-oms-group-heading="">
          {label}
        </div>
        <div role="group" aria-label={label} aria-labelledby={headingId} data-oms-group-items="">
          {renderRows(from, to, (i, pos) => {
            const row = rows[i]
            if (row.kind !== 'model') return null
            const model = row.model
            return (
              <ModelItem
                key={model.id}
                model={model}
                optionId={idOf(row)}
                posinset={pos}
                setsize={to - from}
                isActive={row === active}
                keyboardOpen={row === active ? keyboardOpen : 0}
                isSelected={value === model.id}
                deprecatedPast={pastIds.has(model.id)}
                onSelect={select}
                onActivate={activateModel}
                onToggleFavorite={toggleFavorite}
              />
            )
          })}
        </div>
      </div>
    )
  }

  return (
    // The keys reach the list only from a focused star; the input handles its own.
    <div
      ref={listRef}
      id={id}
      role="listbox"
      aria-label="Suggestions"
      tabIndex={-1}
      data-oms-list=""
      data-oms-count={rows.length - +hasSystem}
      onKeyDown={listKeys}
      // Keyboard focus on the active row's star (the Tab stop) scrolls its row
      // into view through the window, which re-applies the scroll as rows are
      // measured; the browser's own focus scroll alone can leave a far row out of
      // view once the estimated heights above it change. Focus from a pointer
      // press never scrolls: the press would end off the star, and its click
      // would select the row.
      // The press's own focus arrives in the same task as pointerdown; the timeout
      // clears the flag when the release never reaches the list (a drag out, a
      // scrollbar drag), so the next keyboard focus still scrolls.
      onPointerDown={() => {
        byPointer.current = true
        setTimeout(() => (byPointer.current = false))
      }}
      onPointerUp={() => (byPointer.current = false)}
      onPointerCancel={() => (byPointer.current = false)}
      onFocus={(e) => {
        if (
          !byPointer.current &&
          activeIndex >= 0 &&
          indexOf(e.target.closest('[role="option"]')?.id) === activeIndex
        )
          win.scrollToIndex(activeIndex)
        byPointer.current = false
      }}
      onScroll={win.onScroll}
    >
      {children}
      {showEmpty && (
        <div data-oms-empty="" role="presentation" className="oms-empty-state">
          {emptyText}
        </div>
      )}
      {hasSystem && (
        <div data-oms-group="" role="presentation">
          <div role="group" data-oms-group-items="">
            {renderRows(0, 1, () => (
              // Keys are handled on the search input, as for the model rows.
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
              <div
                key="system"
                {...optionAttributes(idOf(rows[0]), SYSTEM_DEFAULT_VALUE, systemActive, 1, 1)}
                onPointerMove={() => activateKey(SYSTEM_DEFAULT_VALUE)}
                onClick={() => select(SYSTEM_DEFAULT_VALUE)}
              >
                <div className="oms-item-content">
                  <div className="oms-item-left">
                    <Check
                      className="oms-icon"
                      style={{ opacity: value === SYSTEM_DEFAULT_VALUE ? 1 : 0 }}
                    />
                    {/* Spoken ", current" for the current value (see SEP). */}
                    <span>
                      Use System Default
                      {value === SYSTEM_DEFAULT_VALUE && SEP}
                    </span>
                    {value === SYSTEM_DEFAULT_VALUE && (
                      <>
                        {' '}
                        <span className="oms-sr-only">current</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {showSeparator && <div role="separator" data-oms-separator="" />}
      {renderGroup('favorites', +hasSystem, allFrom)}
      {renderGroup('all', allFrom, rows.length)}
    </div>
  )
}
