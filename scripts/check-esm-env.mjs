// Proves the published build loads where no `process` global exists (a browser
// importing dist/ without a bundler), and that the dev/production switch still
// follows a bundler's `process.env.NODE_ENV` replacement.
//
// Requires `dist/` (run `npm run build` first). Uses the esbuild that the build
// toolchain already installs.
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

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

// Peer dependencies are replaced by one CommonJS stub: a callable Proxy that
// returns itself for every property access, call and construction, so
// `forwardRef(...)`, `memo(...)`, `createContext(...)` and named imports all
// evaluate at import time. Its prototype is itself, so esbuild's ESM interop
// wrapper (an object created from the module's prototype) still forwards
// every named import to the stub.
const STUB = `
const handler = {
  get(_t, key) {
    if (key === '__esModule') return false
    if (key === Symbol.toPrimitive) return () => ''
    if (key === 'then') return undefined
    return stub
  },
  apply: () => stub,
  construct: () => stub,
  getPrototypeOf: () => stub,
}
const stub = new Proxy(function () {}, handler)
module.exports = stub
`

const PEERS = /^(react|react-dom|react\/jsx-runtime|react\/jsx-dev-runtime|cmdk|@radix-ui\/.*)$/

const stubPeers = {
  name: 'stub-peers',
  setup(b) {
    b.onResolve({ filter: PEERS }, (args) => ({ path: args.path, namespace: 'peer-stub' }))
    b.onLoad({ filter: /.*/, namespace: 'peer-stub' }, () => ({ contents: STUB, loader: 'js' }))
  },
}

// No `process` here, deliberately.
const sandbox = () => ({ console, setTimeout, clearTimeout, queueMicrotask })

async function bundle(options) {
  const result = await build({
    bundle: true,
    format: 'iife',
    platform: 'neutral',
    write: false,
    logLevel: 'silent',
    plugins: [stubPeers],
    ...options,
  })
  return result.outputFiles[0].text
}

// 1 + 2. Each ESM entry evaluates with no `process` global.
for (const file of ['index.js', 'utils.js']) {
  const label = `dist/${file} imports without a process global`
  try {
    const code = await bundle({ entryPoints: [path.join(dist, file)] })
    vm.runInNewContext(code, sandbox(), { filename: `dist/${file}` })
    pass(label)
  } catch (err) {
    fail(`${label}: ${describe(err)}`)
  }
}

// 3. `process.env.NODE_ENV` appears only inside the `isDev` helper, at most once per file.
const READ = /process\.env\.NODE_ENV/g
const HELPER = /try\s*\{\s*return\s+process\.env\.NODE_ENV\s*!==\s*["']production["']/g
const builtFiles = fs
  .readdirSync(dist)
  .filter((f) => /\.(c?js)$/.test(f))
  .sort()
for (const required of ['index.js', 'index.cjs', 'utils.js', 'utils.cjs']) {
  if (!builtFiles.includes(required)) fail(`dist/${required} is missing`)
}
for (const file of builtFiles) {
  const src = fs.readFileSync(path.join(dist, file), 'utf8')
  const reads = (src.match(READ) || []).length
  const inHelper = (src.match(HELPER) || []).length
  const label = `dist/${file} reads process.env.NODE_ENV only in the isDev helper (${reads})`
  if (reads > 1 || reads !== inHelper) fail(label)
  else pass(label)
}

// 4. A bundler that replaces `process.env.NODE_ENV` still controls `isDev`,
//    even though `process` itself stays undefined at runtime.
for (const [nodeEnv, expected] of [
  ['development', true],
  ['production', false],
]) {
  const label = `isDev is ${expected} when a bundler defines NODE_ENV=${nodeEnv}`
  try {
    const code = await bundle({
      stdin: {
        contents: `import { isDev } from './src/utils/env'\nglobalThis.__isDev = isDev\n`,
        resolveDir: root,
        loader: 'ts',
      },
      define: { 'process.env.NODE_ENV': JSON.stringify(nodeEnv) },
    })
    const ctx = sandbox()
    vm.runInNewContext(code, ctx)
    if (ctx.__isDev === expected) pass(label)
    else fail(`${label}: got ${ctx.__isDev}`)
  } catch (err) {
    fail(`${label}: ${describe(err)}`)
  }
}

if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) failed.`)
  process.exit(1)
}
console.log('\nAll ESM environment checks passed.')
