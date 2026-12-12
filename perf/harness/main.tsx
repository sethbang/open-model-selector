// Perf harness page. Built for production by perf/harness/vite.config.ts and
// driven by perf/runner/run.mjs through `window.__perf`. Mounts with
// createRoot (no testing-library: production React has no `act`).
import React, { Profiler, type ProfilerOnRenderCallback } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { ModelSelector, type ModelSelectorProps } from '../../src/index'
import { defaultModelNormalizer } from '../../src/utils/index'
import type { AnyModel } from '../../src/types'
import '../../src/styles.css'

type Variant = 'full' | 'noTooltip'
type DataVariant = 'full' | 'nodesc'

export interface PerfSnapshot {
  commits: number
  actualMs: number
  rowRenders: number
  mountedRows: number
  domNodes: number
}

export interface PerfApi {
  /**
   * `data` picks the generated dataset: `full` (default) or `nodesc` (no descriptions).
   * With `delayMs`, the selector mounts with `models=[]` and the parent passes the
   * dataset `delayMs` later, as a consumer does while it loads them; `catalog()`
   * is empty until then. The promise resolves without waiting for that.
   */
  mount(opts: {
    n: number
    variant: Variant
    data?: DataVariant
    props?: Partial<ModelSelectorProps>
    delayMs?: number
  }): Promise<void>
  /**
   * Re-render the parent with an unchanged `models` array. By default the
   * parent passes fresh inline `onChange`/`onToggleFavorite` closures, as a
   * typical consumer does. `{ stable: true }` reuses the previous closures,
   * so every ModelItem prop is identical (the memo control case).
   */
  rerender(opts?: { stable?: boolean }): void
  unmount(): void
  resetCounters(): void
  snapshot(): PerfSnapshot
  /** Rendered model rows: `[role=option]` other than the system-default item. */
  countRows(): number
  /**
   * The mounted catalog as the component receives it (normalized, input order),
   * for the scroll-correctness check to derive the expected first and last row
   * without reading the windowed DOM. Empty when nothing is mounted.
   */
  catalog(): { id: string; name: string; deprecationDate: string | null }[]
  readonly profilingActive: boolean
  readonly variant: Variant
  readonly react: string
}

declare const __PERF_VARIANT__: Variant

declare global {
  interface Window {
    __perf: PerfApi
  }
  // Called by the line the harness build injects into ModelItem's render body.
  var __perfRowRender: (() => void) | undefined
}

// ---- Dataset ----------------------------------------------------------------

/**
 * Raw provider rows written by perf/data/make-dataset.mjs and served by the
 * runner at /data/. Normalized here, with the library's own normalizer.
 */
const modelCache = new Map<string, AnyModel[]>()

async function modelsFor(n: number, data: DataVariant): Promise<AnyModel[]> {
  const file = data === 'full' ? `data-${n}.json` : `data-${n}-${data}.json`
  const cached = modelCache.get(file)
  if (cached) return cached
  const res = await fetch(`../data/${file}`)
  if (!res.ok)
    throw new Error(`__perf: ${file} not served (${res.status}); run \`npm run perf:data\``)
  const rows = (await res.json()) as Record<string, unknown>[]
  const models = rows.map((raw) => defaultModelNormalizer(raw))
  if (models.length !== n)
    throw new Error(`__perf: ${file} has ${models.length} rows, expected ${n}`)
  modelCache.set(file, models)
  return models
}

// ---- Counters ---------------------------------------------------------------

let commits = 0
let actualMs = 0
let rowRenders = 0
let profilerFired = false

globalThis.__perfRowRender = () => {
  rowRenders++
}

const onRender: ProfilerOnRenderCallback = (_id, _phase, actualDuration) => {
  profilerFired = true
  commits++
  actualMs += actualDuration
}

// ---- Mounting ---------------------------------------------------------------

const container = document.getElementById('root')!
let root: Root | null = null
let current: { models: AnyModel[]; props: Partial<ModelSelectorProps>; storageKey: string } | null =
  null
let lastCallbacks: Pick<ModelSelectorProps, 'onChange' | 'onToggleFavorite'> | null = null
let mountSeq = 0

function freshCallbacks(): Pick<ModelSelectorProps, 'onChange' | 'onToggleFavorite'> {
  // Inline closures, new identity on every call: what a consumer writing
  // `onChange={(id) => setModel(id)}` passes on each render.
  return {
    onChange: (id) => {
      container.dataset.lastChange = id
    },
    onToggleFavorite: (id) => {
      container.dataset.lastFavorite = id
    },
  }
}

function renderTree(callbacks: Pick<ModelSelectorProps, 'onChange' | 'onToggleFavorite'>) {
  if (!root || !current) throw new Error('__perf: nothing mounted')
  lastCallbacks = callbacks
  const element = (
    <Profiler id="oms" onRender={onRender}>
      <ModelSelector
        models={current.models}
        storageKey={current.storageKey}
        {...callbacks}
        {...current.props}
      />
    </Profiler>
  )
  flushSync(() => root!.render(element))
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()))
}

/**
 * Matching model rows (the system-default row excluded), from the listbox's
 * `data-oms-count`. Above 100 matches only a window of them is mounted, so
 * counting `[role=option]` would measure the window; `domNodes` measures that.
 * 0 with the popover closed.
 */
function countMatchingRows(): number {
  return Number(document.querySelector('[role="listbox"]')?.getAttribute('data-oms-count') ?? 0)
}

const api: PerfApi = {
  async mount({ n, variant, data = 'full', props = {}, delayMs }) {
    if (variant !== __PERF_VARIANT__) {
      throw new Error(
        `__perf.mount: page was built for variant "${__PERF_VARIANT__}", asked for "${variant}"`,
      )
    }
    const models = await modelsFor(n, data)
    api.unmount()
    localStorage.clear()
    const seq = ++mountSeq
    current = {
      models: delayMs === undefined ? models : [],
      props,
      storageKey: `oms-perf-${seq}`,
    }
    root = createRoot(container)
    renderTree(freshCallbacks())
    if (delayMs !== undefined) {
      setTimeout(() => {
        // A later mount (or an unmount) replaced this one: leave it alone.
        if (seq !== mountSeq || !current) return
        current = { ...current, models }
        renderTree(freshCallbacks())
      }, delayMs)
    }
    await nextFrame()
  },
  rerender(opts = {}) {
    renderTree(opts.stable && lastCallbacks ? lastCallbacks : freshCallbacks())
  },
  unmount() {
    root?.unmount()
    root = null
    current = null
    lastCallbacks = null
  },
  resetCounters() {
    commits = 0
    actualMs = 0
    rowRenders = 0
  },
  countRows: countMatchingRows,
  catalog() {
    return (current?.models ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      deprecationDate: m.deprecation?.date ?? null,
    }))
  },
  snapshot() {
    return {
      commits,
      actualMs,
      rowRenders,
      mountedRows: countMatchingRows(),
      domNodes: document.getElementsByTagName('*').length,
    }
  },
  get profilingActive() {
    return profilerFired
  },
  variant: __PERF_VARIANT__,
  react: React.version,
}

window.__perf = api
