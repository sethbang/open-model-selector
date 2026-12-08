// Production build of the perf harness page. Never served by the dev server:
// the dev JSX transform targets `jsxDEV`, which production React does not ship.
//
//   PERF_VARIANT=full|noTooltip vite build --config perf/harness/vite.config.ts
//
// Output goes to perf/results/harness-<variant>/ (gitignored).
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Alias, type Plugin } from 'vite'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../..')
const require = createRequire(import.meta.url)

const VARIANTS = ['full', 'noTooltip'] as const
type Variant = (typeof VARIANTS)[number]

const variant = (process.env.PERF_VARIANT ?? 'full') as Variant
if (!VARIANTS.includes(variant)) {
  throw new Error(`PERF_VARIANT must be one of ${VARIANTS.join(', ')}; got "${variant}"`)
}

const reactDomVersion: string = require(
  path.join(repoRoot, 'node_modules/react-dom/package.json'),
).version
const reactMajor = Number(reactDomVersion.split('.')[0])

/**
 * Swap react-dom for its profiling build so <Profiler onRender> fires in production.
 *
 * React 19: alias only the exact `react-dom/client` specifier. The profiling
 * bundle itself imports bare `react-dom`, so aliasing that too would make it
 * import itself.
 *
 * React 18: `react-dom/client` is a thin re-export of bare `react-dom`, and the
 * profiling bundle is a complete react-dom that does not import `react-dom`.
 * Alias both specifiers so the page holds one react-dom copy (portals and
 * `flushSync` from Radix must reach the same renderer as `createRoot`).
 */
const profilingAliases: Alias[] =
  reactMajor >= 19
    ? [{ find: /^react-dom\/client$/, replacement: 'react-dom/profiling' }]
    : [
        { find: /^react-dom\/client$/, replacement: 'react-dom/profiling' },
        { find: /^react-dom$/, replacement: 'react-dom/profiling' },
      ]

const MODEL_ITEM_FILE = path.join(repoRoot, 'src/components/model-item.tsx')
const ROW_COUNTER_ANCHOR = '}: ModelItemProps) {'

/**
 * Counts real row renders. Injects a counter call as the first statement of the
 * function passed to `React.memo` in model-item.tsx, so it runs only when the
 * memo comparator lets a render through. A wrapper around the exported memo
 * component would render on every parent render and always read n.
 */
function rowRenderCounter(): Plugin {
  return {
    name: 'perf-row-render-counter',
    enforce: 'pre',
    transform(code, id) {
      if (id.split('?')[0] !== MODEL_ITEM_FILE) return null
      const hits = code.split(ROW_COUNTER_ANCHOR).length - 1
      if (hits !== 1) {
        throw new Error(
          `perf-row-render-counter: expected exactly one "${ROW_COUNTER_ANCHOR}" in model-item.tsx, found ${hits}. ` +
            'The ModelItem signature changed; update the anchor so rowRenders keeps counting renders inside the memo boundary.',
        )
      }
      return {
        code: code.replace(
          ROW_COUNTER_ANCHOR,
          `${ROW_COUNTER_ANCHOR}\n  ;(globalThis as any).__perfRowRender?.()`,
        ),
        map: null,
      }
    },
  }
}

/** `noTooltip` variant: ModelItem imports a passthrough instead of the real tooltip. */
function tooltipPassthrough(): Plugin {
  const stub = path.join(here, 'stubs/tooltip-passthrough.tsx')
  return {
    name: 'perf-tooltip-passthrough',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './model-tooltip' && importer?.split('?')[0] === MODEL_ITEM_FILE) return stub
      return null
    },
  }
}

export default defineConfig({
  root: here,
  base: './',
  mode: 'production',
  logLevel: 'warn',
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    __PERF_VARIANT__: JSON.stringify(variant),
  },
  // Vite 8 transforms .tsx with Oxc out of the box; pin the automatic runtime
  // explicitly. No @vitejs/plugin-react needed (no HMR, no Fast Refresh).
  oxc: { jsx: { runtime: 'automatic', importSource: 'react' } },
  resolve: { alias: profilingAliases },
  plugins: [rowRenderCounter(), ...(variant === 'noTooltip' ? [tooltipPassthrough()] : [])],
  build: {
    outDir: path.join(repoRoot, 'perf/results', `harness-${variant}`),
    emptyOutDir: true,
    minify: false,
    sourcemap: true,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 10_000,
    rolldownOptions: {
      onwarn(warning, warn) {
        // Every client module carries "use client"; meaningless in a page bundle.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE') return
        warn(warning)
      },
    },
  },
})
