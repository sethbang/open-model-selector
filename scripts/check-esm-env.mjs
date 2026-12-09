// Guards how the published build treats `process.env.NODE_ENV`, in three directions:
//
// 1. Unbundled, with no `process` global (a browser importing dist/ directly):
//    importing and rendering does not throw, and no dev warning fires.
// 2. Bundled with NODE_ENV=development (`process` still undefined at runtime,
//    as in a Vite dev build): the dev warning fires.
// 3. Bundled with NODE_ENV=production and minified: the dev warning strings are
//    absent from the output, so dead-code removal keeps working.
//
// Also checks that every `process.env.NODE_ENV` read in dist/ sits inside the
// try/catch guard. Requires `dist/` (run `npm run build` first).
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { findUnguardedWarnings } from './esm-guard.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')

const failures = []
const fail = (msg) => {
  failures.push(msg)
  console.error(`FAIL ${msg}`)
}
const pass = (msg) => console.log(`ok   ${msg}`)
const describe = (err) => (err && err.name ? `${err.name}: ${err.message}` : String(err))

if (!fs.existsSync(dist)) {
  console.error('dist/ not found. Run `npm run build` first.')
  process.exit(1)
}

/** Every dev-only warning in the library. Each must vanish from a production bundle. */
const DEV_WARNINGS = [
  'no `onChange` prop was provided',
  'rendered with no `models` and no `baseUrl`',
  'models that could not be normalized',
  ' models could be normalized.',
  'the response body is not JSON',
]
const RENDER_WARNING = DEV_WARNINGS[1]

// Third-party packages (React and the peers) are loaded as their development
// builds with NODE_ENV fixed in their own source. That stands in for a browser
// loading React from an ESM CDN, and leaves dist/ untouched, so only the
// library's own reads meet the missing `process` global.
const fixDependencyEnv = {
  name: 'fix-dependency-env',
  setup(b) {
    b.onLoad({ filter: /[\\/]node_modules[\\/].*\.(c?js|mjs)$/ }, async (args) => {
      const src = await fs.promises.readFile(args.path, 'utf8')
      return { contents: src.replace(/process\.env\.NODE_ENV/g, '"development"'), loader: 'js' }
    })
  },
}

// The consumer: render a ModelSelector with no models and no baseUrl, which is
// the configuration that triggers the render-time dev warning.
const CONSUMER = `
import * as React from 'react'
import { renderToString } from 'react-dom/server'
import { ModelSelector } from './dist/index.js'
import * as utils from './dist/utils.js'
globalThis.__html = renderToString(React.createElement(ModelSelector, { models: [] }))
globalThis.__utils = Object.keys(utils).length
`

async function bundleConsumer(options) {
  const result = await build({
    stdin: { contents: CONSUMER, resolveDir: root, loader: 'js' },
    bundle: true,
    format: 'iife',
    // 'neutral' with browser resolution: unlike 'browser', it does not define
    // process.env.NODE_ENV on its own, so direction 1 stays unbundled.
    platform: 'neutral',
    mainFields: ['browser', 'module', 'main'],
    conditions: ['browser'],
    write: false,
    logLevel: 'silent',
    ...options,
  })
  return result.outputFiles[0].text
}

/** Runs a bundle with no `process` global and records console.warn calls. */
function run(code) {
  const warnings = []
  const sandboxConsole = {
    ...console,
    warn: (...args) => warnings.push(args.map(String).join(' ')),
    error: () => {},
  }
  const context = {
    console: sandboxConsole,
    setTimeout,
    clearTimeout,
    queueMicrotask,
    TextEncoder,
    TextDecoder,
    MessageChannel,
  }
  vm.runInNewContext(code, context, { filename: 'consumer.js' })
  return { context, warnings }
}

const warned = (warnings, text) => warnings.some((w) => w.includes(text))

// Direction 1: unbundled, no `process`.
{
  const label = 'unbundled without process: dist/ imports and renders without throwing'
  try {
    const code = await bundleConsumer({ plugins: [fixDependencyEnv] })
    const { context, warnings } = run(code)
    if (typeof context.__html !== 'string' || context.__utils === 0) {
      fail(`${label}: the consumer did not finish`)
    } else if (warned(warnings, RENDER_WARNING)) {
      fail(`${label}: a dev warning fired, expected production behaviour`)
    } else {
      pass(label)
    }
  } catch (err) {
    fail(`${label}: ${describe(err)}`)
  }
}

// Direction 2: bundled for development, `process` still undefined at runtime.
{
  const label = 'bundled with NODE_ENV=development: the dev warning fires'
  try {
    const code = await bundleConsumer({
      define: { 'process.env.NODE_ENV': '"development"' },
    })
    const { warnings } = run(code)
    const missing = DEV_WARNINGS.filter((w) => !code.includes(w))
    if (!warned(warnings, RENDER_WARNING)) fail(`${label}: no warning was logged`)
    else if (missing.length > 0) fail(`${label}: strings missing from the bundle: ${missing}`)
    else pass(label)
  } catch (err) {
    fail(`${label}: ${describe(err)}`)
  }
}

// Direction 3: bundled for production and minified.
{
  const label = 'bundled with NODE_ENV=production and minified: dev warning strings are absent'
  try {
    const code = await bundleConsumer({
      define: { 'process.env.NODE_ENV': '"production"' },
      minify: true,
    })
    const present = DEV_WARNINGS.filter((w) => code.includes(w))
    const { warnings } = run(code)
    if (present.length > 0) fail(`${label}: still present: ${present.join(' | ')}`)
    else if (warnings.length > 0) fail(`${label}: warnings fired: ${warnings[0]}`)
    else pass(`${label} (${Buffer.byteLength(code)} bytes)`)
  } catch (err) {
    fail(`${label}: ${describe(err)}`)
  }
}

// Every `process.env.NODE_ENV` read in dist/ sits inside the try/catch guard.
const READ = /process\.env\.NODE_ENV/g
const GUARDED = /try\s*\{\s*if\s*\(\s*process\.env\.NODE_ENV\s*!==\s*["']production["']\s*\)/g
const builtFiles = fs
  .readdirSync(dist)
  .filter((f) => /\.c?js$/.test(f))
  .sort()
for (const required of ['index.js', 'index.cjs', 'utils.js', 'utils.cjs']) {
  if (!builtFiles.includes(required)) fail(`dist/${required} is missing`)
}
for (const file of builtFiles) {
  const src = fs.readFileSync(path.join(dist, file), 'utf8')
  const reads = (src.match(READ) || []).length
  const guarded = (src.match(GUARDED) || []).length
  const label = `dist/${file}: ${reads} process.env.NODE_ENV read(s), all inside the guard`
  if (reads !== guarded) fail(`${label} (only ${guarded} guarded)`)
  else pass(label)
}

// Every dev warning string sits inside the guard, wherever it is thrown from (useModels too).
for (const file of ['index.js', 'index.cjs']) {
  const label = `dist/${file}: every dev warning sits inside the NODE_ENV guard`
  if (!builtFiles.includes(file)) continue
  const src = fs.readFileSync(path.join(dist, file), 'utf8')
  const unguarded = findUnguardedWarnings(src, DEV_WARNINGS)
  if (unguarded.length > 0) fail(`${label}: unguarded: ${unguarded.join(' | ')}`)
  else pass(label)
}

if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) failed.`)
  process.exit(1)
}
console.log('\nAll ESM environment checks passed.')
// React's scheduler leaves a MessagePort open inside the sandbox; exit explicitly.
process.exit(0)
