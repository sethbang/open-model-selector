'use client'

import * as React from 'react'
import * as PopoverPrimitive from '@radix-ui/react-popover'
import type { AnyModel, ModelType, ModelTypeFilter } from '../types'
import { buildSearchIndex, createModelFilter, rankRows } from './model-search'
import { compareNewest } from './model-sort'
import { useModels, type UseModelsProps } from '../hooks/use-models'
import { useStableCallback } from '../hooks/use-stable-callback'
import { cn, isDeprecated } from '../utils/helpers'
import { rethrowUnlessMissingProcess } from '../utils/env'
import {
  ModelList,
  SYSTEM_DEFAULT_VALUE,
  rowKey,
  rowOptionId,
  rowValue,
  valueKey,
} from './model-list'
import { assignOptionIndexes, safeDomId } from './list-ids'
import { useListNavigation, type ListRow } from './use-list-navigation'
import { PortalContainerContext } from './portal-context'
import { ChevronsUpDown, ChevronDown, Search, Loader2 } from './icons'

export { SYSTEM_DEFAULT_VALUE }

/** Shared default for `models` so an omitted prop keeps a stable identity across renders. */
const EMPTY_MODELS: AnyModel[] = []

/** @internal Dev-mode warning when onChange is omitted */
const defaultOnChange: (modelId: string, model: AnyModel | null) => void = (() => {
  let devOnChange: ((modelId: string, model: AnyModel | null) => void) | undefined
  // Only builds the closure here; the warning runs later, outside this guard.
  try {
    if (process.env.NODE_ENV !== 'production') {
      let warned = false
      devOnChange = (_modelId: string, _model: AnyModel | null) => {
        if (!warned) {
          warned = true
          console.warn(
            '[open-model-selector] ModelSelector: no `onChange` prop was provided. ' +
              'Selections will be silently ignored. If this is intentional (read-only / display-only usage), ' +
              'you can safely ignore this warning.',
          )
        }
      }
    }
  } catch (error) {
    rethrowUnlessMissingProcess(error)
  }
  return devOnChange ?? (() => {})
})()

// --- Internal: aria-live announcer for search result count ---
const ANNOUNCE_DEBOUNCE_MS = 300

/** @internal Announces the number of matching rows to screen readers via aria-live. */
function SearchResultAnnouncer({
  count: filteredCount,
  search,
}: {
  count: number
  search: string
}) {
  const [announcement, setAnnouncement] = React.useState('')
  // Skips a set to the text already shown: the no-op clear on mount otherwise
  // costs an extra commit on the next parent render.
  const shown = React.useRef('')
  const announce = (text: string) => {
    if (shown.current !== text) {
      shown.current = text
      setAnnouncement(text)
    }
  }

  React.useEffect(() => {
    // Only announce when there's an active search query
    if (!search) {
      announce('')
      return
    }

    const timer = setTimeout(() => {
      announce(
        filteredCount === 0
          ? 'No models found'
          : filteredCount === 1
            ? '1 model found'
            : `${filteredCount} models found`,
      )
    }, ANNOUNCE_DEBOUNCE_MS)

    return () => clearTimeout(timer)
  }, [search, filteredCount])

  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="oms-sr-only">
      {announcement}
    </div>
  )
}

/**
 * @internal Chip + inline menu used by ModelSelector to filter by type, as a
 * WAI-ARIA menu button: the items are one roving Tab stop.
 */
function TypeFilterChip({
  value,
  availableTypes,
  onChange,
  closeRef,
}: {
  value: ModelTypeFilter | null
  availableTypes: ModelTypeFilter[]
  onChange: (next: ModelTypeFilter | null) => void
  /**
   * Holds a function that closes the menu and focuses the chip while the menu
   * is open, null otherwise. The popover's Escape handler calls it instead of
   * closing the popover: Radix sees Escape (capture phase, on the document)
   * before any handler here.
   */
  closeRef: React.MutableRefObject<(() => void) | null>
}) {
  // The focused item's index; -1 while the menu is closed.
  const [active, setActive] = React.useState(-1)
  const menuOpen = active >= 0
  const chipRef = React.useRef<HTMLButtonElement>(null)
  const menuRef = React.useRef<HTMLDivElement>(null)
  const menuId = React.useId()
  const options = [null, ...availableTypes]
  const last = options.length - 1
  // The checked item, or the first when none is.
  const checked = Math.max(0, options.indexOf(value))

  // While the menu is open: focus the active item, expose the close function
  // and close on an outside mousedown.
  React.useEffect(() => {
    if (active < 0) return
    ;(menuRef.current?.children[active] as HTMLElement | undefined)?.focus()
    closeRef.current = () => {
      chipRef.current?.focus()
      setActive(-1)
    }
    const onDocClick = (e: MouseEvent) => {
      const t = e.target as Node
      if (chipRef.current?.contains(t) === false && menuRef.current?.contains(t) === false) {
        setActive(-1)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => {
      closeRef.current = null
      document.removeEventListener('mousedown', onDocClick)
    }
  }, [active, closeRef])

  const handleSelect = (next: ModelTypeFilter | null) => {
    onChange(next)
    closeRef.current?.()
  }

  // On the chip and in the menu. Enter and Space are the buttons' own clicks.
  const handleKeyDown = (e: React.KeyboardEvent) => {
    const k = e.key
    // Tab closes the menu. From an item it closes after the browser moves focus
    // on: Firefox moves it from the keydown's target, which must stay mounted.
    if (k === 'Tab') {
      if (e.target === chipRef.current) setActive(-1)
      else setTimeout(() => setActive(-1))
      return
    }
    // Closed: ArrowDown opens on the checked item, ArrowUp on the last.
    const next = (
      (menuOpen
        ? {
            ArrowDown: (active + 1) % options.length,
            ArrowUp: (active || options.length) - 1,
            Home: 0,
            End: last,
          }
        : { ArrowDown: checked, ArrowUp: last }) as Partial<Record<string, number>>
    )[k]
    if (next !== undefined) {
      e.preventDefault()
      setActive(next)
    }
  }

  const label = value ? `Filter: ${typeFilterLabel(value)}` : 'Filter: All types'
  const shortLabel = value ? typeFilterLabel(value) : 'All'

  return (
    <div className="oms-typefilter-wrap">
      <button
        ref={chipRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={menuId}
        onClick={() => (menuOpen ? closeRef.current?.() : setActive(checked))}
        onKeyDown={handleKeyDown}
        className="oms-typefilter-btn"
      >
        <span className="oms-text-xxs oms-typefilter-label">{shortLabel}</span>
        <ChevronDown className="oms-icon oms-icon-xs" />
      </button>

      {menuOpen && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          tabIndex={-1}
          aria-label="Filter models by type"
          onKeyDown={handleKeyDown}
          className="oms-typefilter-menu"
        >
          {options.map((t, i) => (
            <button
              key={i}
              type="button"
              role="menuitemradio"
              aria-checked={value === t}
              tabIndex={i === active ? 0 : -1}
              onClick={() => handleSelect(t)}
              className="oms-typefilter-menuitem"
            >
              {t ? typeFilterLabel(t) : 'All types'}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const SYSTEM_ROW: ListRow = { kind: 'system' }

/** The value a row is scored by, trimmed as cmdk trimmed item values. */
const scoreValue = (row: ListRow): string => rowValue(row).trim()

/** The keywords a row is scored with: name, provider and type (none for the system row). */
const keywordsOf = (row: ListRow): string[] =>
  row.kind === 'system'
    ? []
    : [row.model.name, row.model.provider, row.model.type]
        .filter(Boolean)
        .map((k) => String(k).trim())

interface SearchPanelProps {
  /** Each row value's catalog position, for option ids (see `list-ids.ts`). */
  optionIndexes: ReadonlyMap<string, number>
  showSystemDefault: boolean
  favorites: AnyModel[]
  otherModels: AnyModel[]
  filter: (value: string, search: string, keywords?: string[]) => number
  value?: string
  pastIds: Set<string>
  onSelect: (id: string) => void
  onToggleFavorite: (id: string) => void
  /** False while loading or after an error, which show their own state instead. */
  canShowEmpty: boolean
  portalContainer?: HTMLElement | null
  /** Controls after the search input (sort, type filter). */
  toolbar: React.ReactNode
  /** Loading and error states, shown inside the listbox. */
  children?: React.ReactNode
}

/**
 * @internal The popover body: the search input, the announcer and the list.
 * It mounts with the popover content, so each open starts with an empty search
 * and the `value` row active (the first row when `value` is not in the list).
 * Until the user moves, the `value` row becomes active and scrolled to when it
 * arrives later or `value` changes.
 */
function SearchPanel({
  optionIndexes,
  showSystemDefault,
  favorites,
  otherModels,
  filter,
  value,
  pastIds,
  onSelect,
  onToggleFavorite,
  canShowEmpty,
  portalContainer,
  toolbar,
  children,
}: SearchPanelProps) {
  const [search, setSearch] = React.useState('')
  const inputRef = React.useRef<HTMLInputElement>(null)
  const listId = `oms-${safeDomId(React.useId())}-list`

  // The unsearched rows, by group.
  const groups = React.useMemo<ListRow[][]>(
    () => [
      showSystemDefault ? [SYSTEM_ROW] : [],
      favorites.map((model) => ({ kind: 'model', model, group: 'favorites' }) as const),
      otherModels.map((model) => ({ kind: 'model', model, group: 'all' }) as const),
    ],
    [showSystemDefault, favorites, otherModels],
  )
  // Each group is ranked on its own, so groups never reorder.
  const rows = React.useMemo(
    () => groups.flatMap((group) => rankRows(group, search, filter, scoreValue, keywordsOf)),
    [groups, search, filter],
  )

  // Bumped by a handled navigation key, by a search change and when the `value`
  // row becomes active later (it arrives, or `value` changes, before the user
  // moves); ModelList scrolls the active row into view only then, and on mount
  // when it starts above 0: opening with a value scrolls to its row.
  const [scrollRequest, requestScroll] = React.useReducer((n: number) => n + 1, +!!value)
  // A handled key or a search change hands the list to the keyboard (the
  // active row's tooltip): nonzero, and each move changes it, which restarts
  // the tooltip delay (negative after a key: the delay waits for its release).
  // A pointer move or a wheel in the panel takes it back (0), and so does focus
  // leaving the search input. The key's own scroll does not.
  const [keyboardOpen, setKeyboardOpen] = React.useState(0)
  const pointerTakeover = () => setKeyboardOpen(0)
  const keyboardMove = (sign: 1 | -1) => {
    requestScroll()
    setKeyboardOpen((n) => sign * (Math.abs(n) + 1))
  }
  const nav = useListNavigation(rows, {
    search,
    initialValue: valueKey(value, showSystemDefault),
    valueOf: rowKey,
    onSelect: (row) => onSelect(rowValue(row)),
    onLand: requestScroll,
  })
  const activeId =
    nav.activeIndex < 0 ? undefined : rowOptionId(listId, optionIndexes, rows[nav.activeIndex])

  const navKeys = (e: React.KeyboardEvent<HTMLElement>) => {
    const handled = e.defaultPrevented
    nav.onKeyDown(e)
    if (!handled && e.defaultPrevented) keyboardMove(-1)
  }

  return (
    <div
      className="oms-command"
      data-oms-root=""
      onPointerMove={pointerTakeover}
      onWheel={pointerTakeover}
    >
      <div className="oms-search-container">
        <Search className="oms-icon oms-muted oms-search-icon" />
        {/* Combobox pattern focuses the search field when the popover
            opens so typing filters immediately. */}
        <input
          ref={inputRef}
          data-oms-input=""
          type="text"
          role="combobox"
          aria-label="Search models"
          aria-expanded="true"
          aria-autocomplete="list"
          aria-controls={listId}
          aria-activedescendant={activeId}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus
          placeholder="Search models..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            keyboardMove(1)
          }}
          onKeyDown={navKeys}
          // The keyboard drives the list only from here: on the toolbar or a
          // star, a sort or a filter would leave its tooltip by another row.
          onBlur={pointerTakeover}
        />
        {toolbar}
      </div>

      <SearchResultAnnouncer count={rows.length} search={search} />

      {/* Row tooltips portal into the same container as the popover. */}
      <PortalContainerContext.Provider value={portalContainer ?? null}>
        <ModelList
          id={listId}
          rows={rows}
          optionIndexes={optionIndexes}
          activeIndex={nav.activeIndex}
          setActiveValue={nav.setActiveValue}
          onKeyDown={navKeys}
          inputRef={inputRef}
          scrollRequest={scrollRequest}
          keyboardOpen={keyboardOpen}
          value={value}
          pastIds={pastIds}
          onSelect={onSelect}
          onToggleFavorite={onToggleFavorite}
          emptyText="No model found."
          showEmpty={canShowEmpty && rows.length === 0}
          showSeparator={showSystemDefault && search === ''}
        >
          {children}
        </ModelList>
      </PortalContainerContext.Provider>
    </div>
  )
}

// --- Types ---
/**
 * Props for the ModelSelector component.
 *
 * The component can operate in two modes:
 * - **Managed Mode**: Provide `baseUrl` (and optionally `apiKey`) to fetch models from an API
 * - **Controlled Mode**: Provide a static `models` array directly
 */
export interface ModelSelectorProps {
  /**
   * Static list of models to display. When a non-empty array is provided,
   * the internal API fetch is disabled and only these models are shown
   * (filtered by `type` when set).
   */
  models?: AnyModel[]

  /** Base URL for the OpenAI-compatible API endpoint (e.g., "https://api.venice.ai/api/v1") */
  baseUrl?: string

  /** API key for authentication. Warning: This is visible in browser DevTools. Consider using a backend proxy. */
  apiKey?: string

  /** Locks the list to one model type; applies to both fetched and static `models`. If omitted, returns all types. */
  type?: ModelType

  /**
   * Query parameters appended to the /models endpoint URL as a query string.
   * For Venice.ai, pass { type: 'text' } or { type: 'all' } to filter models server-side.
   * @default {}
   */
  queryParams?: Record<string, string>

  /**
   * Custom fetch function for SSR, testing, or proxy scenarios.
   * If not provided, uses global fetch.
   */
  fetcher?: UseModelsProps['fetcher']

  /**
   * Custom function to extract the raw model array from the API response body.
   * @see UseModelsProps.responseExtractor
   */
  responseExtractor?: UseModelsProps['responseExtractor']

  /**
   * Custom function to normalize each raw model object into an AnyModel.
   * @see UseModelsProps.normalizer
   */
  normalizer?: UseModelsProps['normalizer']

  /** Currently selected model ID (controlled component pattern) */
  value?: string

  /**
   * Callback fired when a model is selected.
   * Receives the model ID and the full model object (or `null` for the system-default sentinel).
   * If omitted, selections are silently ignored (read-only / display-only usage).
   */
  onChange?: (modelId: string, model: AnyModel | null) => void

  /** Callback fired when a model is favorited/unfavorited. Only relevant if favorites are controlled. */
  onToggleFavorite?: (modelId: string) => void

  /** Placeholder text shown when no model is selected. @default "Select model..." */
  placeholder?: string

  /** Current sort order for models. If provided, component operates in controlled mode for sorting. */
  sortOrder?: 'name' | 'created'

  /**
   * Callback fired when sort order changes. It fires in both controlled and
   * uncontrolled modes; without `sortOrder` the component also applies the change itself.
   */
  onSortChange?: (order: 'name' | 'created') => void

  /** Popover placement relative to the trigger. @default "bottom" */
  side?: 'top' | 'bottom' | 'left' | 'right'

  /** Additional CSS class name(s) to apply to the root element */
  className?: string

  /**
   * Custom localStorage key for persisting favorites in uncontrolled mode.
   * @default "open-model-selector-favorites"
   */
  storageKey?: string

  /** Whether to show the "Use System Default" option. @default true */
  showSystemDefault?: boolean

  /**
   * Whether to show deprecated models. Default: true.
   * When false, models with deprecation.date in the past are hidden.
   * Models with future deprecation dates are always shown with a warning.
   * An unparseable date is never past, so it is never hidden.
   */
  showDeprecated?: boolean

  /** When true, prevents opening the selector and dims the trigger button. */
  disabled?: boolean

  /**
   * Controlled in-menu type filter. When provided, the component renders the
   * filter chip in this state and emits `onTypeFilterChange` on user interaction.
   * Omit for uncontrolled (internal state).
   */
  typeFilter?: ModelTypeFilter | null

  /**
   * Callback fired when the user changes the in-menu type filter. It fires in
   * both controlled and uncontrolled modes.
   */
  onTypeFilterChange?: (next: ModelTypeFilter | null) => void

  /**
   * Force-hide the in-menu type filter chip. By default the chip is shown
   * automatically when the `type` prop is unset and the catalog contains
   * two or more distinct types.
   */
  showTypeFilter?: boolean

  /**
   * Element the popover and the row tooltips render into. `undefined` or
   * `null` renders them into `document.body`. Put the element inside your
   * themed wrapper so the portaled content inherits its `--oms-*` variables
   * and `.dark` class. It can be set after mount (for example from a ref
   * callback held in state); the popover moves into it once it is set.
   * Changing it while the popover is open remounts the popover.
   */
  portalContainer?: HTMLElement | null
}

// Canonical ordering for the type filter menu.
const TYPE_FILTER_ORDER: ModelType[] = [
  'text',
  'image',
  'video',
  'inpaint',
  'embedding',
  'rerank',
  'tts',
  'asr',
  'upscale',
]
const TYPE_FILTER_LABELS: Record<ModelType, string> = {
  text: 'Text',
  image: 'Image',
  video: 'Video',
  inpaint: 'Inpaint',
  embedding: 'Embedding',
  rerank: 'Rerank',
  tts: 'TTS',
  asr: 'ASR',
  upscale: 'Upscale',
}

const isBuiltInType = (t: string): t is ModelType =>
  Object.prototype.hasOwnProperty.call(TYPE_FILTER_LABELS, t)

const BUILT_IN_LABELS = new Set<string>(Object.values(TYPE_FILTER_LABELS))

/**
 * Menu label for a type. Built-in types use their display label; custom types
 * show their raw string, with a " (custom)" suffix when that string would
 * collide with a built-in label (for example a raw "Text").
 */
function typeFilterLabel(t: ModelTypeFilter): string {
  if (isBuiltInType(t)) return TYPE_FILTER_LABELS[t]
  return BUILT_IN_LABELS.has(t) ? `${t} (custom)` : t
}

/**
 * A searchable, accessible model selector combobox for AI models.
 * Supports managed mode (fetches from API) and controlled mode (static model list).
 * Features include favorites, sorting, deprecation warnings, and screen-reader announcements.
 *
 * @example
 * ```tsx
 * <ModelSelector type="text" baseUrl="/api/v1" onChange={(id) => setModel(id)} />
 * ```
 */
export const ModelSelector = React.forwardRef<HTMLDivElement, ModelSelectorProps>(
  function ModelSelector(
    {
      models = EMPTY_MODELS,
      baseUrl,
      apiKey,
      type,
      queryParams,
      fetcher,
      responseExtractor,
      normalizer,
      value,
      onChange = defaultOnChange,
      onToggleFavorite,
      placeholder = 'Select model...',
      sortOrder: controlledSortOrder,
      onSortChange,
      side = 'bottom',
      className,
      storageKey = 'open-model-selector-favorites',
      showSystemDefault = true,
      showDeprecated = true,
      disabled,
      typeFilter: controlledTypeFilter,
      onTypeFilterChange,
      showTypeFilter,
      portalContainer,
    },
    ref,
  ) {
    const [open, setOpen] = React.useState(false)
    const listboxId = React.useId() + '-listbox'

    // Dev-mode warn-once-per-instance when neither data source is provided.
    // Tracked via ref so each mount gets its own flag (test-friendly).
    const emptyConfigWarnedRef = React.useRef(false)
    try {
      if (process.env.NODE_ENV !== 'production') {
        if (!baseUrl && models.length === 0 && !emptyConfigWarnedRef.current) {
          emptyConfigWarnedRef.current = true
          console.warn(
            '[open-model-selector] ModelSelector: rendered with no `models` and no `baseUrl`. ' +
              'The list will be empty. Provide a `models` array or a `baseUrl` for managed fetch.',
          )
        }
      }
    } catch (error) {
      rethrowUnlessMissingProcess(error)
    }

    // Stable "now" reference for deprecation checks. Captured once at mount to
    // avoid cascading memo invalidations on every popover open; sessions long
    // enough to straddle a deprecation boundary are rare in practice, so the
    // trade-off favors stable identity over "freshness" on each open. The list
    // filter, the deprecated-last split and every row read this one clock.
    const nowRef = React.useRef<number | null>(null)
    if (nowRef.current === null) nowRef.current = Date.now()
    const now = nowRef.current

    // When consumer provides models, disable the internal fetch by withholding baseUrl
    const effectiveBaseUrl = models.length > 0 ? undefined : baseUrl
    const {
      models: fetchedModels,
      loading,
      error,
    } = useModels({
      baseUrl: effectiveBaseUrl,
      apiKey,
      type,
      queryParams,
      fetcher,
      responseExtractor,
      normalizer,
    })

    // --- Internal Sort State (Uncontrolled Fallback) ---
    const [internalSortOrder, setInternalSortOrder] = React.useState<'name' | 'created'>('name')

    const sortOrder = controlledSortOrder ?? internalSortOrder

    // --- Internal Type Filter State (Uncontrolled Fallback) ---
    const [internalTypeFilter, setInternalTypeFilter] = React.useState<ModelTypeFilter | null>(null)
    const typeFilter =
      controlledTypeFilter !== undefined ? controlledTypeFilter : internalTypeFilter
    const setTypeFilter = useStableCallback((next: ModelTypeFilter | null) => {
      if (controlledTypeFilter === undefined) setInternalTypeFilter(next)
      onTypeFilterChange?.(next)
    })
    const handleSortChange = useStableCallback((newOrder: 'name' | 'created') => {
      if (controlledSortOrder == null) setInternalSortOrder(newOrder)
      onSortChange?.(newOrder)
    })

    // --- Internal Favorites State (Uncontrolled Fallback) ---
    const [localFavorites, setLocalFavorites] = React.useState<string[]>([])

    // Only the presence of the handler matters, so inline consumer callbacks
    // don't invalidate the effect or the catalog memo.
    const externalFavorites = onToggleFavorite != null

    // Load favorites from localStorage on mount (only if no external handler provided)
    React.useEffect(() => {
      if (!externalFavorites && typeof window !== 'undefined') {
        try {
          const stored = localStorage.getItem(storageKey)
          if (stored) {
            const parsed: unknown = JSON.parse(stored)
            if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) {
              setLocalFavorites(parsed)
            }
          }
        } catch {
          // Silent failure for localStorage favorites
        }
      }
    }, [externalFavorites, storageKey])

    const handleToggleFavorite = useStableCallback((modelId: string) => {
      if (onToggleFavorite) {
        onToggleFavorite(modelId)
      } else {
        setLocalFavorites((prev) => {
          const isFav = prev.includes(modelId)
          const next = isFav ? prev.filter((id) => id !== modelId) : [...prev, modelId]
          try {
            localStorage.setItem(storageKey, JSON.stringify(next))
          } catch {
            // Silent failure for localStorage write
          }
          return next
        })
      }
    })

    // Pre-filter catalog: merged + favorites-overlaid + deprecation-filtered +
    // sorted + deprecated-last. The in-menu type filter applies AFTER this, so
    // the filter menu's options are derived from the full pre-filter catalog.
    const {
      list: preFilterModels,
      pastIds,
      optionIndexes,
    } = React.useMemo(() => {
      const map = new Map<string, AnyModel>()

      // Merge provided models and fetched models, dedupe by ID
      fetchedModels.forEach((m) => map.set(m.id, m))
      models.forEach((m) => map.set(m.id, m))

      // Apply local favorites overlay if we're in uncontrolled mode
      if (!externalFavorites) {
        const favoritesSet = new Set(localFavorites)
        map.forEach((m) => {
          if (favoritesSet.has(m.id)) {
            map.set(m.id, { ...m, is_favorite: true })
          }
        })
      }

      // Option ids: positions in the merged catalog, before sorting, the
      // favourites split and filtering, so those keep every row's id.
      const optionIndexes = assignOptionIndexes([...map.keys()])

      let list = Array.from(map.values())

      // Ids whose deprecation date is past by the mount-time clock. An unparseable
      // date is never past, so it is neither hidden nor moved nor flagged.
      const pastIds = new Set<string>()
      for (const m of list) {
        if (m.deprecation && isDeprecated(m.deprecation.date, now)) pastIds.add(m.id)
      }

      // `type` locks the list to one model type, for static models as well as fetched ones.
      if (type !== undefined) {
        list = list.filter((m) => m.type === type)
      }

      // Filter out deprecated models (past date) when showDeprecated is false
      if (!showDeprecated) {
        list = list.filter((m) => !pastIds.has(m.id))
      }

      // Sort
      if (sortOrder === 'created') {
        list.sort(compareNewest)
      } else {
        list.sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id))
      }

      // Move deprecated models (past date) to the end
      const nonDeprecated: AnyModel[] = []
      const deprecated: AnyModel[] = []
      for (const m of list) {
        if (pastIds.has(m.id)) {
          deprecated.push(m)
        } else {
          nonDeprecated.push(m)
        }
      }

      return { list: [...nonDeprecated, ...deprecated], pastIds, optionIndexes }
    }, [
      models,
      fetchedModels,
      type,
      sortOrder,
      localFavorites,
      externalFavorites,
      showDeprecated,
      now,
    ])

    // Available types for the filter menu — taken from pre-filter catalog so
    // options stay stable even after the user narrows to a single type.
    const availableTypes = React.useMemo(() => {
      const present = new Set<string>()
      for (const m of preFilterModels) {
        // Custom normalizers can emit any string at runtime.
        const t: unknown = m.type
        if (typeof t === 'string' && t !== '') present.add(t)
      }
      const builtIn: ModelTypeFilter[] = TYPE_FILTER_ORDER.filter((t) => present.has(t))
      const custom = [...present]
        .filter((t) => !isBuiltInType(t))
        .sort((a, b) => a.localeCompare(b))
      return [...builtIn, ...custom]
    }, [preFilterModels])

    // The in-menu filter is hidden when the `type` prop locks the list,
    // when the catalog has <2 types, or when explicitly suppressed.
    const typeFilterVisible =
      showTypeFilter !== false && type === undefined && availableTypes.length >= 2

    const allModels = React.useMemo(() => {
      if (!typeFilter || !typeFilterVisible) return preFilterModels
      return preFilterModels.filter((m) => m.type === typeFilter)
    }, [preFilterModels, typeFilter, typeFilterVisible])

    // selectedModel resolves against the `type`-locked catalog (but not the chip
    // filter), so trigger text stays accurate even if the user hides the current
    // selection's type via the chip. A `value` outside `type` shows the placeholder.
    const selectedModel = React.useMemo(
      () => preFilterModels.find((model) => model.id === value),
      [preFilterModels, value],
    )

    // The description-inclusive index is rebuilt only when the catalog changes;
    // the filter keeps a stable identity across keystrokes.
    const modelFilter = React.useMemo(
      () => createModelFilter(buildSearchIndex(preFilterModels)),
      [preFilterModels],
    )

    const { favorites, otherModels } = React.useMemo(
      () => ({
        favorites: allModels.filter((m) => m.is_favorite),
        otherModels: allModels.filter((m) => !m.is_favorite),
      }),
      [allModels],
    )

    // Keep a ref to the pre-filter list so `handleModelSelect` stays referentially
    // stable even when favorites/sort/filter recompute `allModels`. Use the
    // pre-filter list so selections still resolve correctly if the click-through
    // row is in the currently-filtered view but also exists in the broader catalog.
    const preFilterModelsRef = React.useRef<AnyModel[]>([])
    preFilterModelsRef.current = preFilterModels

    const handleModelSelect = useStableCallback((id: string) => {
      const model = preFilterModelsRef.current.find((m) => m.id === id) ?? null
      onChange(id, model)
      setOpen(false)
    })

    // Set while the type filter menu is open (see TypeFilterChip).
    const closeFilterMenu = React.useRef<(() => void) | null>(null)

    const handleOpenChange = React.useCallback(
      (o: boolean) => {
        if (!disabled) setOpen(o)
      },
      [disabled],
    )

    return (
      <div ref={ref} className={cn('oms-reset', className)}>
        <PopoverPrimitive.Root open={disabled ? false : open} onOpenChange={handleOpenChange}>
          <PopoverPrimitive.Trigger asChild>
            <button
              role="combobox"
              aria-expanded={disabled ? false : open}
              aria-haspopup="listbox"
              aria-controls={listboxId}
              aria-label={
                value === SYSTEM_DEFAULT_VALUE
                  ? 'Model selector, Use System Default'
                  : selectedModel
                    ? `Model selector, ${selectedModel.name}`
                    : placeholder
              }
              disabled={disabled}
              className={cn('oms-trigger-btn', disabled && 'oms-disabled')}
            >
              {value === SYSTEM_DEFAULT_VALUE ? (
                <span className="oms-muted">Use System Default</span>
              ) : selectedModel ? (
                <span className="oms-truncate oms-flex-row oms-items-center oms-gap-2">
                  <span className="oms-truncate">{selectedModel.name}</span>
                  {selectedModel.provider ? (
                    <span className="oms-muted oms-text-xxs oms-truncate">
                      ({selectedModel.provider})
                    </span>
                  ) : null}
                </span>
              ) : (
                <span className="oms-muted">{placeholder}</span>
              )}
              {loading ? (
                <Loader2 className="oms-icon oms-spin oms-muted oms-icon-trailing" />
              ) : (
                <ChevronsUpDown className="oms-icon oms-muted oms-icon-trailing" />
              )}
            </button>
          </PopoverPrimitive.Trigger>

          <PopoverPrimitive.Portal container={portalContainer}>
            <PopoverPrimitive.Content
              id={listboxId}
              aria-label="Select a model"
              className="oms-popover-content"
              align="start"
              side={side}
              sideOffset={4}
              // Escape with the type filter menu open closes only the menu.
              onEscapeKeyDown={(e) => {
                const close = closeFilterMenu.current
                if (close) {
                  e.preventDefault()
                  close()
                }
              }}
            >
              <SearchPanel
                optionIndexes={optionIndexes}
                showSystemDefault={showSystemDefault}
                favorites={favorites}
                otherModels={otherModels}
                filter={modelFilter}
                value={value}
                pastIds={pastIds}
                onSelect={handleModelSelect}
                onToggleFavorite={handleToggleFavorite}
                canShowEmpty={!loading && !error}
                portalContainer={portalContainer}
                toolbar={
                  <>
                    <button
                      // aria-label describes the CURRENT state so screen readers
                      // announce what the user just toggled to, not the next action.
                      aria-label={sortOrder === 'name' ? 'Sort: name (A–Z)' : 'Sort: newest first'}
                      aria-pressed={sortOrder === 'created'}
                      onClick={() => handleSortChange(sortOrder === 'name' ? 'created' : 'name')}
                      className="oms-sort-btn"
                    >
                      <span className="oms-text-xxs oms-sort-label">
                        {sortOrder === 'name' ? 'AZ' : 'New'}
                      </span>
                      <ChevronDown className="oms-icon oms-icon-xs" />
                    </button>

                    {typeFilterVisible && (
                      <TypeFilterChip
                        value={typeFilter}
                        availableTypes={availableTypes}
                        onChange={setTypeFilter}
                        closeRef={closeFilterMenu}
                      />
                    )}
                  </>
                }
              >
                {loading && (
                  <div role="status" aria-live="polite" className="oms-loading-state">
                    <Loader2 className="oms-icon oms-spin" /> Loading...
                  </div>
                )}

                {error && (
                  <div role="alert" className="oms-error-state">
                    Error: {error.message}
                  </div>
                )}
              </SearchPanel>
            </PopoverPrimitive.Content>
          </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
      </div>
    )
  },
)

ModelSelector.displayName = 'ModelSelector'
