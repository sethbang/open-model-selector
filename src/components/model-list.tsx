'use client'

import * as React from 'react'
import { ModelItem, optionAttributes } from './model-item'
import { optionId } from './list-ids'
import { groupOf, type ListRow } from './use-list-navigation'
import { useStableCallback } from '../hooks/use-stable-callback'
import { Check } from './icons'

/** Sentinel value representing system default model selection */
export const SYSTEM_DEFAULT_VALUE = 'system_default' as const

/** The value a row is tracked and selected by: the model id, or the system-default sentinel. */
export const rowValue = (row: ListRow): string =>
  row.kind === 'system' ? SYSTEM_DEFAULT_VALUE : row.model.id

export interface ModelListProps {
  /** The listbox's DOM id; option ids derive from it. */
  id: string
  /** The rows to show, in order (system, Favorites, All Models). */
  rows: ListRow[]
  /** Each row value's catalog position (see `list-ids.ts`). */
  optionIndexes: ReadonlyMap<string, number>
  activeIndex: number
  setActiveValue(v: string | null): void
  /** Navigation keys from inside the list (a focused star). Enter is not passed on. */
  onKeyDown(e: React.KeyboardEvent<HTMLElement>): void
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
 * Models groups. Every row is rendered. Focus stays on the search input, which
 * names the active row with `aria-activedescendant`.
 */
export function ModelList({
  id,
  rows,
  optionIndexes,
  activeIndex,
  setActiveValue,
  onKeyDown,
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
  const idOf = (rowId: string) => optionId(id, optionIndexes.get(rowId) ?? -1)
  const activeValue = activeIndex >= 0 ? rowValue(rows[activeIndex]) : null
  const activeId = activeValue === null ? null : idOf(activeValue)
  const firstInGroup =
    activeIndex === 0 ||
    (activeIndex > 0 && groupOf(rows[activeIndex - 1]) !== groupOf(rows[activeIndex]))

  // The value the pointer last activated: that change does not scroll.
  const pointerValue = React.useRef<string | null>(null)
  const activate = useStableCallback((v: string) => {
    if (v === activeValue) return
    pointerValue.current = v
    setActiveValue(v)
  })

  // Keyboard and automatic changes of the active row scroll it into view; the
  // first row of a group brings its heading along.
  React.useEffect(() => {
    const fromPointer = pointerValue.current === activeValue
    pointerValue.current = null
    if (fromPointer || activeId === null) return
    const option = listRef.current?.querySelector<HTMLElement>(`#${activeId}`)
    if (!option) return
    if (firstInGroup) {
      option
        .closest('[data-oms-group]')
        ?.querySelector('[data-oms-group-heading]')
        ?.scrollIntoView({ block: 'nearest' })
    }
    option.scrollIntoView({ block: 'nearest' })
    // activeIndex: a row that moves group (starred) keeps its id but is scrolled to.
  }, [activeId, activeValue, activeIndex, firstInGroup])

  // A star that had focus when it was toggled gets it back after its row moves
  // to the other group (and remounts there).
  const refocusStar = React.useRef<string | null>(null)
  const toggleFavorite = useStableCallback((modelId: string) => {
    const focused = listRef.current?.ownerDocument.activeElement
    if (focused?.closest('[role="option"]')?.getAttribute('data-value') === modelId) {
      refocusStar.current = modelId
    }
    onToggleFavorite(modelId)
  })
  React.useEffect(() => {
    const modelId = refocusStar.current
    const list = listRef.current
    if (modelId === null || !list) return
    const doc = list.ownerDocument
    // Still focused (the row has not moved yet): wait for the next commit.
    if (doc.activeElement && doc.activeElement !== doc.body) {
      if (doc.activeElement.closest('[role="option"]')?.getAttribute('data-value') !== modelId) {
        refocusStar.current = null
      }
      return
    }
    refocusStar.current = null
    list.querySelector<HTMLElement>(`#${idOf(modelId)} .oms-star-btn`)?.focus()
  })

  const select = useStableCallback(onSelect)
  const listKeys = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Enter') onKeyDown(e)
  }

  const renderGroup = (group: 'favorites' | 'all') => {
    const groupRows = rows.filter((r) => r.kind === 'model' && r.group === group)
    // As in 0.5.0, All Models stays in the DOM (hidden) when nothing in it matches.
    if (groupRows.length === 0 && group === 'favorites') return null
    const label = GROUP_LABELS[group]
    const headingId = `${id}-${group}`
    return (
      <div
        data-oms-group=""
        cmdk-group=""
        role="presentation"
        hidden={groupRows.length === 0 || undefined}
      >
        <div aria-hidden id={headingId} data-oms-group-heading="" cmdk-group-heading="">
          {label}
        </div>
        <div
          role="group"
          aria-label={label}
          aria-labelledby={headingId}
          data-oms-group-items=""
          cmdk-group-items=""
        >
          {groupRows.map((row) => {
            if (row.kind !== 'model') return null
            const model = row.model
            return (
              <ModelItem
                key={model.id}
                model={model}
                optionId={idOf(model.id)}
                isActive={model.id === activeValue}
                isSelected={value === model.id}
                deprecatedPast={pastIds.has(model.id)}
                onSelect={select}
                onActivate={activate}
                onToggleFavorite={toggleFavorite}
              />
            )
          })}
        </div>
      </div>
    )
  }

  const hasSystem = rows.length > 0 && rows[0].kind === 'system'
  const systemActive = activeValue === SYSTEM_DEFAULT_VALUE

  return (
    // The keys reach the list only from a focused star; the input handles its own.
    <div
      ref={listRef}
      id={id}
      role="listbox"
      tabIndex={-1}
      data-oms-list=""
      cmdk-list=""
      onKeyDown={listKeys}
    >
      {children}
      {showEmpty && (
        <div data-oms-empty="" cmdk-empty="" role="presentation" className="oms-empty-state">
          {emptyText}
        </div>
      )}
      {hasSystem && (
        <div data-oms-group="" cmdk-group="" role="presentation">
          <div role="group" data-oms-group-items="" cmdk-group-items="">
            {/* Keys are handled on the search input, as for the model rows. */}
            {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
            <div
              {...optionAttributes(idOf(SYSTEM_DEFAULT_VALUE), SYSTEM_DEFAULT_VALUE, systemActive)}
              onPointerMove={() => activate(SYSTEM_DEFAULT_VALUE)}
              onClick={() => select(SYSTEM_DEFAULT_VALUE)}
            >
              <div className="oms-item-content">
                <div className="oms-item-left">
                  <Check
                    className="oms-icon"
                    style={{ opacity: value === SYSTEM_DEFAULT_VALUE ? 1 : 0 }}
                  />
                  <span>Use System Default</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {showSeparator && <div role="separator" data-oms-separator="" cmdk-separator="" />}
      {renderGroup('favorites')}
      {renderGroup('all')}
    </div>
  )
}
