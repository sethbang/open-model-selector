#!/usr/bin/env node
// Drives the production-built perf harness (perf/harness) with Playwright.
//
//   node perf/runner/run.mjs --mode guard|profile|baseline [--n 300,1000,3000]
//     [--iterations k] [--throttle rate] [--variants full,noTooltip]
//     [--out file] [--budgets file] [--from result.json] [--report-only]
//
// Build first: `npm run perf:data && npm run perf:build`. See perf/README.md.
import {
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
  mkdirSync,
  appendFileSync,
} from 'node:fs'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { DATA_DIR, dataFileNames, datasetSha } from '../data/make-dataset.mjs'
import { buildBudgets, COUNT_METRICS, gate, scenarioKey } from './gate.mjs'
import { SCENARIOS, warmUp } from './scenarios.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../..')
const resultsDir = path.join(repoRoot, 'perf/results')
const defaultBudgets = path.join(repoRoot, 'perf/budgets.json')

const VARIANTS = ['full', 'noTooltip']
const MODES = ['guard', 'profile', 'baseline']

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
    else if (a === '--budgets') args.budgets = value()
    else if (a === '--from') args.from = value()
    else if (a === '--report-only') args.reportOnly = true
    else if (a === '--help' || a === '-h') args.help = true
    else throw new Error(`unknown argument: ${a}`)
  }
  return args
}

function resolveOptions(args) {
  const mode = args.mode ?? 'guard'
  if (!MODES.includes(mode)) throw new Error(`--mode must be one of ${MODES.join(', ')}`)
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
  if (!profile && variants.some((v) => v !== 'full')) {
    throw new Error(
      `--mode ${mode} only supports --variants full (the budgets cover variant full); use --mode profile to compare noTooltip`,
    )
  }
  if (!(iterations >= 1)) throw new Error('--iterations must be >= 1')
  if (!(throttle >= 1)) throw new Error('--throttle must be >= 1')
  if (!profile && throttle !== 1) {
    throw new Error(`--mode ${mode} gates counts from an unthrottled run; drop --throttle`)
  }
  const out = path.resolve(
    args.out ?? path.join(resultsDir, `${mode === 'baseline' ? 'guard' : mode}.json`),
  )
  // Count gates are enforced unless PERF_COUNT_GATES=report or --report-only.
  const gatesEnv = process.env.PERF_COUNT_GATES || 'enforce'
  if (!['enforce', 'report'].includes(gatesEnv)) {
    throw new Error(`PERF_COUNT_GATES must be "enforce" or "report", got "${gatesEnv}"`)
  }
  return {
    mode,
    ns,
    iterations,
    throttle,
    variants,
    out,
    budgets: path.resolve(args.budgets ?? defaultBudgets),
    from: args.from && path.resolve(args.from),
    reportOnly: args.reportOnly,
    countGatesReportOnly: args.reportOnly || gatesEnv === 'report',
  }
}

// ---- Static server for the built harness and the datasets --------------------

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
  const dataFiles = new Set(dataFileNames())
  for (const f of dataFiles) {
    if (!existsSync(path.join(DATA_DIR, f))) {
      throw new Error(`perf/results/${f} is missing; run \`npm run perf:data\` first`)
    }
  }
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const [, top, ...rest] = url.pathname.split('/')
    let file = null
    if (top === 'data' && rest.length === 1 && dataFiles.has(rest[0])) {
      file = path.join(DATA_DIR, rest[0])
    } else if (VARIANTS.includes(top)) {
      const base = path.join(resultsDir, `harness-${top}`)
      const candidate = path.normalize(path.join(base, rest.join('/') || 'index.html'))
      if (candidate.startsWith(base + path.sep)) file = candidate
    }
    if (!file || !existsSync(file)) {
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

// ---- Measurement ------------------------------------------------------------

/** Every scenario that applies to (variant, n), each on its own mount. */
async function runPage(page, { n, variant }) {
  await warmUp(page, { n, variant })
  const runs = []
  const checks = []
  for (const scenario of SCENARIOS) {
    if (!scenario.variants.includes(variant) || !scenario.ns.includes(n)) continue
    for (const data of scenario.data) {
      const ctx = { n, variant, data, timeoutMs: scenario.timeoutMs }
      let out
      try {
        out = await scenario.run(page, ctx)
      } catch (err) {
        // Record the failure as a self-check instead of aborting the whole run.
        // The page state is unknown after a throw, so skip this page's other scenarios.
        const key = scenarioKey({ scenario: scenario.id, n, variant, data })
        checks.push(`${key}: ${err?.message ?? err}`)
        return { runs, checks, profilingActive: null }
      }
      const run = { scenario: scenario.id, n, variant, data, metrics: out.metrics }
      if (out.keystrokes) run.keystrokes = out.keystrokes
      runs.push(run)
      for (const c of out.checks) checks.push(`${scenarioKey(run)}: ${c}`)
    }
  }
  const profilingActive = await page.evaluate(() => window.__perf.profilingActive)
  return { runs, checks, profilingActive }
}

async function measure(opts) {
  const server = await serve(opts.variants)
  const port = server.address().port
  const browser = await chromium.launch()
  const chromiumVersion = browser.version()
  const runs = []
  const checks = []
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
          const errors = []
          try {
            const page = await context.newPage()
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
            // null: a scenario threw before the flag could be read; already a self-check.
            if (result.profilingActive !== null) profilingActive &&= result.profilingActive
            for (const r of result.runs) runs.push({ ...r, iteration })
            for (const c of result.checks) checks.push(`#${iteration} ${c}`)
          } catch (err) {
            checks.push(`#${iteration} ${variant}@${n}: ${err?.message ?? err}`)
            for (const e of errors.filter((x) => x !== err))
              checks.push(`#${iteration} ${variant}@${n}: page error: ${e.message}`)
          } finally {
            await context.close().catch(() => {})
          }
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
  if (!profilingActive) checks.unshift('profilingActive is false: <Profiler> never fired')

  const result = {
    env: {
      react,
      chromium: chromiumVersion,
      node: process.version,
      os: `${os.platform()} ${os.release()} ${os.arch()} (${os.cpus()[0]?.model ?? 'unknown cpu'})`,
      throttle: opts.throttle,
      datasetSha: datasetSha(),
      profilingActive,
      harnessBuiltAt: Object.fromEntries(
        opts.variants.map((v) => [
          v,
          statSync(path.join(resultsDir, `harness-${v}`, 'index.html')).mtime.toISOString(),
        ]),
      ),
      iterationWallMs,
    },
    runs: runs.map(({ scenario, n, variant, data, iteration, metrics, keystrokes }) => ({
      scenario,
      n,
      variant,
      ...(data !== 'full' && { data }),
      iteration,
      metrics,
      ...(keystrokes && { keystrokes }),
    })),
  }
  return { result, checks }
}

// ---- Reporting --------------------------------------------------------------

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Per scenario key: counts as one value (or VARIES), timings as median (min..max). */
function summarize(runs) {
  const groups = new Map()
  for (const r of runs) {
    const key = scenarioKey(r)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(r.metrics)
  }
  const rows = []
  for (const [key, list] of groups) {
    const metrics = {}
    for (const name of Object.keys(list[0])) {
      const values = list.map((m) => m[name])
      metrics[name] = name.endsWith('Ms')
        ? `${median(values).toFixed(1)} (${Math.min(...values).toFixed(1)}..${Math.max(...values).toFixed(1)})`
        : new Set(values).size === 1
          ? `${values[0]}`
          : `VARIES ${Math.min(...values)}..${Math.max(...values)}`
    }
    rows.push({ key, metrics })
  }
  return rows
}

/** Count metrics that differ between iterations. */
function nondeterministic(runs) {
  const out = []
  for (const row of summarize(runs)) {
    for (const name of COUNT_METRICS) {
      const v = row.metrics[name]
      if (typeof v === 'string' && v.startsWith('VARIES')) {
        out.push(`${row.key}: ${name} not deterministic (${v})`)
      }
    }
  }
  return out
}

function printSummary(result, label) {
  const env = result.env
  console.log(
    `${label}: react ${env.react}, chromium ${env.chromium}, throttle ${env.throttle}x, ` +
      `${env.iterationWallMs?.length ?? '?'} iteration(s), profilingActive=${env.profilingActive}`,
  )
  for (const row of summarize(result.runs)) {
    const parts = Object.entries(row.metrics).map(([k, v]) => `${k}=${v}`)
    console.log(`  ${row.key.padEnd(22)} ${parts.join('  ')}`)
  }
}

const inActions = process.env.GITHUB_ACTIONS === 'true'
const annotate = (level, msg) => (inActions ? `::${level}::${msg}` : `${level}: ${msg}`)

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
  const started = Date.now()

  let result
  let checks = []
  if (opts.from) {
    if (opts.mode !== 'baseline') throw new Error('--from only applies to --mode baseline')
    result = JSON.parse(readFileSync(opts.from, 'utf8'))
  } else {
    ;({ result, checks } = await measure(opts))
    mkdirSync(path.dirname(opts.out), { recursive: true })
    writeFileSync(opts.out, JSON.stringify(result, null, 2) + '\n')
    printSummary(result, opts.mode)
    const secs = ((Date.now() - started) / 1000).toFixed(1)
    console.log(`wrote ${path.relative(process.cwd(), opts.out)} in ${secs} s`)
  }

  let failed = false
  // Wiring self-checks: when one fails, the numbers can't be trusted.
  if (checks.length) {
    console.error(`\n${checks.length} self-check(s) failed:`)
    for (const c of checks) console.error(`  - ${c}`)
    if (!opts.reportOnly) failed = true
  }
  // A count must repeat exactly between iterations before it can be gated.
  const unstable = opts.mode === 'profile' ? [] : nondeterministic(result.runs)
  for (const u of unstable)
    console.error(annotate(opts.countGatesReportOnly ? 'notice' : 'error', u))
  if (unstable.length && !opts.countGatesReportOnly) failed = true

  if (opts.mode === 'baseline') {
    if (failed) {
      console.error('\nbudgets not written: fix the failures above first')
      process.exitCode = 1
      return
    }
    const budgets = buildBudgets(result)
    const env = result.env
    const out = {
      datasetSha: budgets.datasetSha,
      recorded: {
        react: env.react,
        chromium: env.chromium,
        node: env.node,
        os: env.os,
        iterations: env.iterationWallMs?.length,
      },
      react19: budgets.react19,
    }
    writeFileSync(opts.budgets, JSON.stringify(out, null, 2) + '\n')
    console.log(`wrote ${path.relative(process.cwd(), opts.budgets)}`)
  } else if (opts.mode === 'guard') {
    if (!existsSync(opts.budgets)) {
      throw new Error(
        `${path.relative(process.cwd(), opts.budgets)} is missing; run \`npm run perf:baseline\``,
      )
    }
    const budgets = JSON.parse(readFileSync(opts.budgets, 'utf8'))
    const verdict = gate(result, budgets, { reportOnly: opts.countGatesReportOnly })
    const summaryFile = opts.out.replace(/\.json$/, '') + '-summary.md'
    writeFileSync(summaryFile, verdict.markdown)
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, verdict.markdown + '\n')
    }
    console.log(`\nwrote ${path.relative(process.cwd(), summaryFile)}`)
    for (const n of verdict.notices) console.log(annotate('notice', n))
    for (const f of verdict.failures) console.error(annotate('error', f))
    if (verdict.failures.length) failed = true
    console.log(
      `count gates ${opts.countGatesReportOnly ? 'report-only' : 'enforced'}: ` +
        `${verdict.failures.length} failure(s), ${verdict.notices.length} notice(s)`,
    )
  }
  if (failed) process.exitCode = 1
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
