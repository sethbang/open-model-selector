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

export interface PerfSnapshot {
  commits: number
  actualMs: number
  rowRenders: number
  mountedRows: number
  domNodes: number
}

export interface PerfApi {
  mount(opts: { n: number; variant: Variant; props?: Partial<ModelSelectorProps> }): Promise<void>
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
  readonly profilingActive: boolean
  readonly variant: Variant
  readonly react: string
  readonly datasetBaseCount: number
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

interface DatasetFile {
  provider: string
  data: Record<string, unknown>[]
}

const files = import.meta.glob<DatasetFile>('../../test-fixtures/dataset/*.json', {
  eager: true,
  import: 'default',
})

/** Every committed dataset row, normalized, deduped by id, in file then row order. */
const baseModels: AnyModel[] = (() => {
  const seen = new Set<string>()
  const out: AnyModel[] = []
  for (const key of Object.keys(files).sort()) {
    for (const raw of files[key].data) {
      const model = defaultModelNormalizer(raw)
      if (!model.id || seen.has(model.id)) continue
      seen.add(model.id)
      out.push(model)
    }
  }
  return out
})()

const modelCache = new Map<number, AnyModel[]>()

/** First n models, cycling the base set with `~k` id and ` #k` name suffixes past its end. */
function modelsFor(n: number): AnyModel[] {
  const cached = modelCache.get(n)
  if (cached) return cached
  const out: AnyModel[] = []
  for (let i = 0; i < n; i++) {
    const base = baseModels[i % baseModels.length]
    const cycle = Math.floor(i / baseModels.length)
    out.push(
      cycle === 0 ? base : { ...base, id: `${base.id}~${cycle}`, name: `${base.name} #${cycle}` },
    )
  }
  modelCache.set(n, out)
  return out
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

function countMountedRows(): number {
  // Rows rendered by ModelItem; the system-default item is not one.
  return document.querySelectorAll('[cmdk-item]:not([data-value="system_default"])').length
}

const api: PerfApi = {
  async mount({ n, variant, props = {} }) {
    if (variant !== __PERF_VARIANT__) {
      throw new Error(
        `__perf.mount: page was built for variant "${__PERF_VARIANT__}", asked for "${variant}"`,
      )
    }
    api.unmount()
    localStorage.clear()
    mountSeq++
    current = { models: modelsFor(n), props, storageKey: `oms-perf-${mountSeq}` }
    root = createRoot(container)
    renderTree(freshCallbacks())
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
  snapshot() {
    return {
      commits,
      actualMs,
      rowRenders,
      mountedRows: countMountedRows(),
      domNodes: document.getElementsByTagName('*').length,
    }
  },
  get profilingActive() {
    return profilerFired
  },
  variant: __PERF_VARIANT__,
  react: React.version,
  datasetBaseCount: baseModels.length,
}

window.__perf = api
