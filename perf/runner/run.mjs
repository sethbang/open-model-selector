#!/usr/bin/env node
// Drives the production-built perf harness (perf/harness) with Playwright.
//
//   node perf/runner/run.mjs --mode guard|profile [--n 300,1000,3000]
//     [--iterations k] [--throttle rate] [--variants full,noTooltip]
//     [--out file] [--report-only]
//
// Build the harness first: `npm run perf:build`. See perf/README.md.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../..')
const resultsDir = path.join(repoRoot, 'perf/results')
const datasetDir = path.join(repoRoot, 'test-fixtures/dataset')

const READY_TIMEOUT_MS = 10_000
// The search-result announcer commits once, 300 ms after the list settles.
// Let it land before measuring the next scenario so it is not attributed there.
const SETTLE_MS = 350
const VARIANTS = ['full', 'noTooltip']
const COUNT_METRICS = ['commits', 'rowRenders', 'mountedRows', 'domNodes']

// ---- CLI --------------------------------------------------------------------

function parseArgs(argv) {
  const args = { reportOnly: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const value = () => {
      const v = argv[++i]
      if (v === undefined) throw new Error(`${a} needs a value`)
      return v
    }
    if (a === '--mode') args.mode = value()
    else if (a === '--n') args.n = value()
    else if (a === '--iterations') args.iterations = value()
    else if (a === '--throttle') args.throttle = value()
    else if (a === '--variants') args.variants = value()
    else if (a === '--out') args.out = value()
    else if (a === '--report-only') args.reportOnly = true
    else if (a === '--help' || a === '-h') args.help = true
    else throw new Error(`unknown argument: ${a}`)
  }
  return args
}

function resolveOptions(args) {
  const mode = args.mode ?? 'guard'
  if (mode !== 'guard' && mode !== 'profile') throw new Error(`--mode must be guard or profile`)
  const profile = mode === 'profile'
  const ns = (args.n ?? '300,1000,3000').split(',').map((s) => {
    const n = Number(s)
    if (!Number.isInteger(n) || n <= 0) throw new Error(`bad --n entry: ${s}`)
    return n
  })
  const iterations = Number(args.iterations ?? (profile ? 10 : 5))
  const throttle = Number(args.throttle ?? (profile ? 4 : 1))
  const variants = (args.variants ?? (profile ? 'full,noTooltip' : 'full')).split(',')
  for (const v of variants) if (!VARIANTS.includes(v)) throw new Error(`unknown variant: ${v}`)
  if (!(iterations >= 1)) throw new Error('--iterations must be >= 1')
  if (!(throttle >= 1)) throw new Error('--throttle must be >= 1')
  const out = path.resolve(args.out ?? path.join(resultsDir, `${mode}.json`))
  return { mode, ns, iterations, throttle, variants, out, reportOnly: args.reportOnly }
}

// ---- Static server for the built harness ------------------------------------

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.map': 'application/json',
  '.json': 'application/json',
}

function serve(variants) {
  for (const v of variants) {
    if (!existsSync(path.join(resultsDir, `harness-${v}`, 'index.html'))) {
      throw new Error(`perf/results/harness-${v} is missing; run \`npm run perf:build\` first`)
    }
  }
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const [, variant, ...rest] = url.pathname.split('/')
    const base = path.join(resultsDir, `harness-${variant}`)
    const file = path.normalize(path.join(base, rest.join('/') || 'index.html'))
    if (!VARIANTS.includes(variant) || !file.startsWith(base + path.sep) || !existsSync(file)) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' })
    res.end(readFileSync(file))
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}

// ---- In-page measurement helpers (serialized into the page) ------------------

/**
 * Clicks the trigger and waits for readiness: `[role=listbox]` present and the
 * `[role=option]` count unchanged between two frames, then two consecutive
 * frames with no DOM mutation. Rejects after `timeoutMs`.
 */
function pageOpenAndWait(timeoutMs) {
  return new Promise((resolve, reject) => {
    const trigger = document.querySelector('button[role="combobox"]')
    if (!trigger) return reject(new Error('trigger not found'))
    let mutated = false
    const observer = new MutationObserver(() => {
      mutated = true
    })
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    })
    const t0 = performance.now()
    trigger.click()
    const clickMs = performance.now() - t0
    let firstSeenMs = null
    let prevCount = -1
    let quietFrames = 0
    const tick = () => {
      const now = performance.now()
      if (now - t0 > timeoutMs) {
        observer.disconnect()
        return reject(new Error(`not ready after ${timeoutMs} ms`))
      }
      const listbox = document.querySelector('[role="listbox"]')
      const count = document.querySelectorAll('[role="option"]').length
      if (listbox && count > 0 && firstSeenMs === null) firstSeenMs = now - t0
      const stable = listbox !== null && count > 0 && count === prevCount
      prevCount = count
      if (stable && !mutated) quietFrames++
      else quietFrames = 0
      mutated = false
      if (quietFrames >= 2) {
        observer.disconnect()
        return resolve({ clickMs, openMs: firstSeenMs, readyMs: now - t0 })
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

// ---- Scenarios ----------------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function snapshot(page) {
  return page.evaluate(() => window.__perf.snapshot())
}

/** One page lifetime: warm-up cycle, then every scenario once. Returns runs. */
async function runPage(page, { n, variant }) {
  // Warm-up (discarded): mount, open, settle, unmount.
  await page.evaluate(({ n, variant }) => window.__perf.mount({ n, variant }), { n, variant })
  await page.evaluate(pageOpenAndWait, READY_TIMEOUT_MS)
  await sleep(SETTLE_MS)
  await page.evaluate(() => window.__perf.unmount())

  const out = []
  const record = (scenario, metrics) => out.push({ scenario, n, variant, metrics })

  // mount: popover closed.
  await page.evaluate(() => window.__perf.resetCounters())
  const mountMs = await page.evaluate(
    async ({ n, variant }) => {
      const t0 = performance.now()
      await window.__perf.mount({ n, variant })
      return performance.now() - t0
    },
    { n, variant },
  )
  record('mount', { mountMs, ...(await snapshot(page)) })
  const profilingActive = await page.evaluate(() => window.__perf.profilingActive)

  // firstOpen: click the trigger until readiness.
  await sleep(SETTLE_MS)
  await page.evaluate(() => window.__perf.resetCounters())
  const open = await page.evaluate(pageOpenAndWait, READY_TIMEOUT_MS)
  record('firstOpen', { ...open, ...(await snapshot(page)) })

  // rerender: parent re-renders with fresh inline callbacks, popover open.
  await sleep(SETTLE_MS)
  for (const [scenario, stable] of [
    ['rerender', false],
    ['rerenderStable', true],
  ]) {
    await page.evaluate(() => window.__perf.resetCounters())
    const rerenderMs = await page.evaluate((stable) => {
      const t0 = performance.now()
      window.__perf.rerender({ stable })
      return performance.now() - t0
    }, stable)
    record(scenario, { rerenderMs, ...(await snapshot(page)) })
    await sleep(SETTLE_MS)
  }

  await page.evaluate(() => window.__perf.unmount())
  return { runs: out, profilingActive }
}

// ---- Environment ------------------------------------------------------------

function datasetSha() {
  const hash = createHash('sha256')
  for (const f of readdirSync(datasetDir)
    .filter((f) => f.endsWith('.json'))
    .sort()) {
    hash.update(f)
    hash.update(readFileSync(path.join(datasetDir, f)))
  }
  return hash.digest('hex')
}

function harnessStamp(variant) {
  return statSync(path.join(resultsDir, `harness-${variant}`, 'index.html')).mtime.toISOString()
}

// ---- Reporting --------------------------------------------------------------

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function summarize(runs) {
  const groups = new Map()
  for (const r of runs) {
    const key = `${r.scenario}|${r.variant}|${r.n}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(r.metrics)
  }
  const rows = []
  for (const [key, list] of groups) {
    const [scenario, variant, n] = key.split('|')
    const metrics = {}
    for (const name of Object.keys(list[0])) {
      const values = list.map((m) => m[name])
      const isCount = COUNT_METRICS.includes(name)
      metrics[name] = isCount
        ? new Set(values).size === 1
          ? `${values[0]}`
          : `VARIES ${Math.min(...values)}..${Math.max(...values)}`
        : `${median(values).toFixed(1)} (${Math.min(...values).toFixed(1)}..${Math.max(...values).toFixed(1)})`
    }
    rows.push({ scenario, variant, n: Number(n), metrics })
  }
  return rows
}

function checks(runs, profilingActive) {
  const failures = []
  if (!profilingActive) failures.push('profilingActive is false: <Profiler> never fired')
  for (const r of runs) {
    const m = r.metrics
    const at = `${r.scenario} ${r.variant} n=${r.n} #${r.iteration}`
    if (r.scenario === 'mount' && m.rowRenders !== 0)
      failures.push(`${at}: rowRenders ${m.rowRenders} != 0 with the popover closed`)
    if (r.scenario === 'firstOpen' && !(m.rowRenders > 0))
      failures.push(`${at}: rowRenders is 0; the row counter is not wired in`)
    if (r.scenario === 'firstOpen' && m.mountedRows !== r.n)
      failures.push(`${at}: mountedRows ${m.mountedRows} != n`)
    if (r.scenario === 'rerenderStable' && m.rowRenders !== 0)
      failures.push(`${at}: rowRenders ${m.rowRenders} != 0 with identical props`)
  }
  for (const row of summarize(runs)) {
    for (const name of COUNT_METRICS) {
      const v = row.metrics[name]
      if (typeof v === 'string' && v.startsWith('VARIES')) {
        failures.push(`${row.scenario} ${row.variant} n=${row.n}: ${name} not deterministic (${v})`)
      }
    }
  }
  return failures
}

// ---- Main -------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    console.log(
      readFileSync(fileURLToPath(import.meta.url), 'utf8')
        .split('\n')
        .slice(1, 8)
        .join('\n'),
    )
    return
  }
  const opts = resolveOptions(args)
  const server = await serve(opts.variants)
  const port = server.address().port
  const browser = await chromium.launch()
  const chromiumVersion = browser.version()
  const started = Date.now()
  const runs = []
  const iterationWallMs = []
  let react = null
  let profilingActive = true
  try {
    for (let iteration = 0; iteration < opts.iterations; iteration++) {
      const iterStart = Date.now()
      // Interleave variants and sizes inside each iteration so drift spreads evenly.
      for (const variant of opts.variants) {
        for (const n of opts.ns) {
          const context = await browser.newContext({
            viewport: { width: 1280, height: 800 },
            reducedMotion: 'reduce',
          })
          const page = await context.newPage()
          const errors = []
          page.on('pageerror', (e) => errors.push(e))
          const cdp = await context.newCDPSession(page)
          await cdp.send('Emulation.setCPUThrottlingRate', { rate: opts.throttle })
          await page.goto(`http://127.0.0.1:${port}/${variant}/`)
          await page.waitForFunction(() => window.__perf !== undefined)
          // Park the pointer so no row tooltip opens by accident.
          await page.mouse.move(0, 0)
          react ??= await page.evaluate(() => window.__perf.react)
          const result = await runPage(page, { n, variant })
          if (errors.length) throw errors[0]
          profilingActive &&= result.profilingActive
          for (const r of result.runs) runs.push({ ...r, iteration })
          await context.close()
        }
      }
      iterationWallMs.push(Date.now() - iterStart)
      process.stderr.write(
        `iteration ${iteration + 1}/${opts.iterations}: ${iterationWallMs.at(-1)} ms\n`,
      )
    }
  } finally {
    await browser.close().catch(() => {})
    server.close()
  }

  const result = {
    env: {
      react,
      chromium: chromiumVersion,
      node: process.version,
      os: `${os.platform()} ${os.release()} ${os.arch()} (${os.cpus()[0]?.model ?? 'unknown cpu'})`,
      throttle: opts.throttle,
      datasetSha: datasetSha(),
      profilingActive,
      harnessBuiltAt: Object.fromEntries(opts.variants.map((v) => [v, harnessStamp(v)])),
      iterationWallMs,
    },
    runs: runs.map(({ scenario, n, variant, iteration, metrics }) => ({
      scenario,
      n,
      variant,
      iteration,
      metrics,
    })),
  }
  mkdirSync(path.dirname(opts.out), { recursive: true })
  writeFileSync(opts.out, JSON.stringify(result, null, 2) + '\n')

  console.log(
    `${opts.mode}: react ${react}, chromium ${chromiumVersion}, throttle ${opts.throttle}x, ` +
      `${opts.iterations} iteration(s), profilingActive=${profilingActive}, ` +
      `${((Date.now() - started) / 1000).toFixed(1)} s total`,
  )
  for (const row of summarize(runs)) {
    const parts = Object.entries(row.metrics).map(([k, v]) => `${k}=${v}`)
    console.log(
      `  ${row.scenario.padEnd(15)} ${row.variant.padEnd(9)} n=${String(row.n).padEnd(5)} ${parts.join('  ')}`,
    )
  }
  console.log(`wrote ${path.relative(process.cwd(), opts.out)}`)

  const failures = opts.mode === 'guard' ? checks(runs, profilingActive) : []
  if (failures.length) {
    console.error(`\n${failures.length} check(s) failed:`)
    for (const f of failures) console.error(`  - ${f}`)
    if (!opts.reportOnly) process.exitCode = 1
  }
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
