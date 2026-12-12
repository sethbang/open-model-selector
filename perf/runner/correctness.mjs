#!/usr/bin/env node
// Scroll-correctness check for the windowed list, in a real browser.
//
//   node perf/runner/correctness.mjs [--browser chromium|webkit|firefox] [--n 300,1000,3000]
//
// Build first: `npm run build && npm run perf:data && npm run perf:build`. Drives the production
// harness page (perf/harness) through `window.__perf`, like perf/runner/run.mjs.
//
// For each n, with no consumer CSS, with a consumer restyle of row padding (from
// the start, and injected after the list is open), and with the popover widened
// from 320 to 480 px after it is open:
//  - End, Home, End leave the expected option active and fully inside the
//    listbox (0.5 px tolerance), and `aria-activedescendant` resolves to it;
//  - ArrowUp x40 from End moves the active option up one row at a time, each
//    fully visible;
//  - remounted with a `value` near the end (the 20th row from it), opening
//    leaves that option active, fully inside the listbox and named by
//    `aria-activedescendant`, before any key; in the accessibility tree
//    (Playwright's `ariaSnapshot`), no option's name contains "favorites" (a
//    star's label) and the value's option is named "<name> …current…".
// The expected option comes from the mounted catalog, never from the windowed
// DOM: End is the last row, Home the system-default row.
//
// Exits non-zero on any failure and prints a table. CI runs Chromium (perf.yml);
// WebKit and Firefox are run by hand before each release (perf/README.md).
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, firefox, webkit } from 'playwright'

const here = path.dirname(fileURLToPath(import.meta.url))
const resultsDir = path.resolve(here, '../results')

// The library's own deprecation test (built `dist`), so the expected order and
// the component cannot drift apart. `npm run build` first.
const { isDeprecated } = await import('open-model-selector/utils').catch((e) => {
  throw new Error(
    `open-model-selector/utils is not built; run \`npm run build\` first (${e.message})`,
  )
})

const BROWSERS = { chromium, webkit, firefox }
const VARIANT = 'full'
const TOLERANCE = 0.5
const ARROW_UPS = 40
/** Opening with `value` set to this many rows from the end. */
const VALUE_FROM_END = 20
const SETTLE_TIMEOUT_MS = 500
const SYSTEM_VALUE = 'system_default'
// Raised specificity, as in src/components/list-keyboard.stories.tsx: a bare
// `[data-oms-item]` rule loses to the library's own padding.
const RESTYLE_CSS = '.oms-popover-content [data-oms-item][data-oms-item]{padding:14px 12px}'
const widthCss = (px) => `.oms-popover-content{width:${px}px}`
const WIDTH_BEFORE = 320
const WIDTH_AFTER = 480

// ---- CLI --------------------------------------------------------------------

function parseArgs(argv) {
  const args = { browser: 'chromium', n: '300,1000,3000' }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a !== '--browser' && a !== '--n') throw new Error(`unknown argument: ${a}`)
    const v = argv[++i]
    if (v === undefined) throw new Error(`${a} needs a value`)
    args[a.slice(2)] = v
  }
  if (!(args.browser in BROWSERS)) {
    throw new Error(`--browser must be one of ${Object.keys(BROWSERS).join(', ')}`)
  }
  args.ns = args.n.split(',').map((s) => {
    const n = Number(s)
    if (!Number.isInteger(n) || n <= 0) throw new Error(`bad --n entry: ${s}`)
    return n
  })
  return args
}

// ---- Static server for the built harness and the datasets ---------------------

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.map': 'application/json',
  '.json': 'application/json',
}

function serve() {
  const base = path.join(resultsDir, `harness-${VARIANT}`)
  if (!existsSync(path.join(base, 'index.html'))) {
    throw new Error(`perf/results/harness-${VARIANT} is missing; run \`npm run perf:build\` first`)
  }
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const [, top, ...rest] = url.pathname.split('/')
    let file = null
    if (top === 'data' && rest.length === 1 && /^data-\d+(-nodesc)?\.json$/.test(rest[0])) {
      file = path.join(resultsDir, rest[0])
    } else if (top === VARIANT) {
      const candidate = path.normalize(path.join(base, rest.join('/') || 'index.html'))
      if (candidate.startsWith(base + path.sep)) file = candidate
    }
    if (!file || !existsSync(file)) return void res.writeHead(404).end()
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' })
    res.end(readFileSync(file))
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)))
}

// ---- In-page helpers (serialized into the page by page.evaluate) --------------

/**
 * Row order the component shows with no favourites: by name (the catalog's
 * `name`, falling back to the id; no further tiebreak), models whose
 * deprecation date is past last, the system-default row first. Computed in the
 * page so `localeCompare` is the browser's own, as the component's is.
 * `pastIds` comes from the library's own `isDeprecated`, evaluated in Node.
 */
function pageExpectedOrder([systemValue, pastIds]) {
  const past = new Set(pastIds)
  const models = window.__perf.catalog()
  models.sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id))
  const live = models.filter((m) => !past.has(m.id))
  const old = models.filter((m) => past.has(m.id))
  return [systemValue, ...[...live, ...old].map((m) => m.id)]
}

/**
 * Waits until the active option's id and in-view result are the same on two
 * consecutive frames (the window may re-apply its scroll for several passes),
 * or `timeoutMs` passes; returns the last state either way.
 */
function pageSettledActive([tolerance, timeoutMs]) {
  const sample = () => {
    const input = document.querySelector('input[role="combobox"]')
    const list = document.querySelector('[role="listbox"][data-oms-list]')
    const id = input?.getAttribute('aria-activedescendant') ?? ''
    const option = id ? document.getElementById(id) : null
    const result = {
      activeId: id,
      resolves: !!option && option.getAttribute('role') === 'option',
      value: option?.getAttribute('data-oms-value') ?? null,
      selected: option?.getAttribute('aria-selected') === 'true',
      inView: false,
      overBy: null,
    }
    if (!option || !list) return result
    const lr = list.getBoundingClientRect()
    const r = option.getBoundingClientRect()
    const top = lr.top + list.clientTop
    const bottom = top + list.clientHeight
    const over = Math.max(top - r.top, r.bottom - bottom, 0)
    result.inView = r.top >= top - tolerance && r.bottom <= bottom + tolerance
    result.overBy = Math.round(over * 10) / 10
    return result
  }
  const key = (x) => `${x.activeId}|${x.resolves}|${x.inView}|${x.overBy}`
  return new Promise((resolve) => {
    const t0 = performance.now()
    let prev = null
    const tick = () => {
      const cur = sample()
      if (prev !== null && key(prev) === key(cur)) return resolve(cur)
      if (performance.now() - t0 > timeoutMs) return resolve(cur)
      prev = cur
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

function pageFramesAfter([frames, ms]) {
  return new Promise((resolve) => {
    let n = 0
    const tick = () => {
      if (++n < frames) return requestAnimationFrame(tick)
      setTimeout(resolve, ms)
    }
    requestAnimationFrame(tick)
  })
}

function pageOptionPadding() {
  const option = document.querySelector('[role="option"][data-oms-item]')
  if (!option) return null
  const s = window.getComputedStyle(option)
  return { top: s.paddingTop, bottom: s.paddingBottom }
}

const pageListboxWidth = () =>
  document.querySelector('[role="listbox"][data-oms-list]')?.getBoundingClientRect().width ?? 0

// ---- Driver -----------------------------------------------------------------

const settle = (page) => page.evaluate(pageFramesAfter, [5, 150])
const settleStep = (page) => page.evaluate(pageFramesAfter, [3, 30])

/** One verdict for the active option: right row, selected, resolves, fully in view. */
function verdict(state, expected) {
  const problems = []
  if (!state.resolves) problems.push(`aria-activedescendant "${state.activeId}" does not resolve`)
  else if (state.value !== expected) problems.push(`active ${state.value}, expected ${expected}`)
  if (state.resolves && !state.selected) problems.push('active option is not aria-selected')
  if (state.resolves && !state.inView)
    problems.push(`not fully visible (over by ${state.overBy}px)`)
  return problems
}

async function pressAndCheck(page, key, expected, quick = false) {
  await page.keyboard.press(key)
  await (quick ? settleStep(page) : settle(page))
  return verdict(await page.evaluate(pageSettledActive, [TOLERANCE, SETTLE_TIMEOUT_MS]), expected)
}

/**
 * Option names as the browser's accessibility tree gives them (Playwright's
 * `ariaSnapshot` of the listbox): none may hold a star's label, and the
 * option of `value` must start with its model name and say "current".
 */
async function optionNameProblems(page, value) {
  const problems = []
  const name = (await page.evaluate(() => window.__perf.catalog())).find(
    (m) => m.id === value,
  )?.name
  const snapshot = await page.locator('[role="listbox"][data-oms-list]').ariaSnapshot()
  // A line is `- option "<name>"`, YAML-quoted as `- 'option "<name>"'` when the
  // name holds a `:` (then a `'` in it is doubled).
  const names = [...snapshot.matchAll(/^\s*- ('?)option "((?:[^"\\]|\\.)*)"/gm)].map((m) =>
    (m[1] ? m[2].replaceAll("''", "'") : m[2]).replace(/\\(.)/g, '$1'),
  )
  if (!names.length) problems.push('no option in the aria snapshot')
  const starred = names.filter((n) => n.includes('favorites'))
  if (starred.length) problems.push(`option name holds a star label: "${starred[0]}"`)
  const current = names.filter((n) => n.includes('current'))
  if (current.length !== 1 || !name || !current[0].startsWith(name)) {
    problems.push(
      `current option names ${JSON.stringify(current)}, expected one starting "${name}"`,
    )
  }
  return problems
}

async function runCase(browser, baseUrl, n, scenario) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const failures = { end: [], home: [], end2: [], up: [], value: [], setup: [] }
  try {
    await page.goto(`${baseUrl}/${VARIANT}/`)
    await page.waitForFunction(() => window.__perf !== undefined)
    // Keep the pointer off the popover so hover cannot activate a row.
    await page.mouse.move(0, 0)
    if (scenario === 'restyle') await page.addStyleTag({ content: RESTYLE_CSS })
    const widthStyle =
      scenario === 'width' ? await page.addStyleTag({ content: widthCss(WIDTH_BEFORE) }) : null

    await page.evaluate((n) => window.__perf.mount({ n, variant: 'full' }), n)
    await page.click('button[role="combobox"]')
    await page.waitForSelector('[role="listbox"][data-oms-list] [role="option"]')
    await settle(page)

    const now = Date.now()
    const pastIds = (await page.evaluate(() => window.__perf.catalog()))
      .filter((m) => m.deprecationDate && isDeprecated(m.deprecationDate, now))
      .map((m) => m.id)
    const expected = await page.evaluate(pageExpectedOrder, [SYSTEM_VALUE, pastIds])
    if (expected.length !== n + 1) {
      failures.setup.push(`catalog has ${expected.length - 1} models, expected ${n}`)
    }
    const count = await page.evaluate(() =>
      document.querySelector('[role="listbox"][data-oms-list]')?.getAttribute('data-oms-count'),
    )
    if (Number(count) !== n) failures.setup.push(`data-oms-count is ${count}, expected ${n}`)
    if (n > 100) {
      const mounted = await page.locator('[role="option"][data-oms-item]').count()
      const spacers = await page.locator('[data-oms-spacer]').count()
      if (spacers === 0) failures.setup.push('list is not windowed (no [data-oms-spacer])')
      if (mounted > n / 2) {
        failures.setup.push(`list is not windowed (${mounted} of ${n} options mounted)`)
      }
    }

    if (scenario === 'late-restyle') {
      await page.addStyleTag({ content: RESTYLE_CSS })
      await settle(page)
    }
    if (scenario === 'restyle' || scenario === 'late-restyle') {
      // A rule that does not apply would make this a plain run; fail instead.
      const pad = await page.evaluate(pageOptionPadding)
      if (pad?.top !== '14px' || pad?.bottom !== '14px') {
        failures.setup.push(`restyle not applied: padding ${pad?.top} / ${pad?.bottom}, not 14px`)
      }
    }
    if (scenario === 'width') {
      const before = await page.evaluate(pageListboxWidth)
      await widthStyle.evaluate((el, css) => (el.textContent = css), widthCss(WIDTH_AFTER))
      await settle(page)
      const after = await page.evaluate(pageListboxWidth)
      if (!(after - before > 100)) {
        failures.setup.push(`width change not applied: listbox ${before}px -> ${after}px`)
      }
    }

    await page.focus('input[role="combobox"]')
    const first = expected[0]
    const last = expected.at(-1)
    failures.end = await pressAndCheck(page, 'End', last)
    failures.home = await pressAndCheck(page, 'Home', first)
    failures.end2 = await pressAndCheck(page, 'End', last)
    for (let k = 1; k <= ARROW_UPS; k++) {
      const problems = await pressAndCheck(page, 'ArrowUp', expected.at(-1 - k), true)
      if (problems.length) {
        failures.up.push(`ArrowUp ${k}: ${problems.join('; ')}`)
        break
      }
    }

    // Close, remount with a value near the end and reopen: the list opens on it.
    // The scenario's styles stay on the page.
    const value = expected.at(-VALUE_FROM_END)
    await page.keyboard.press('Escape')
    await page.evaluate(
      ([n, value]) => window.__perf.mount({ n, variant: 'full', props: { value } }),
      [n, value],
    )
    await page.click('button[role="combobox"]')
    await page.waitForSelector('[role="listbox"][data-oms-list] [role="option"]')
    await settle(page)
    failures.value = verdict(
      await page.evaluate(pageSettledActive, [TOLERANCE, SETTLE_TIMEOUT_MS]),
      value,
    )
    failures.value.push(...(await optionNameProblems(page, value)))
  } catch (e) {
    failures.setup.push(`threw: ${e.message}`)
  } finally {
    await context.close()
  }
  if (errors.length) failures.setup.push(`page error: ${errors[0]}`)
  return { n, scenario, failures }
}

// ---- Report -----------------------------------------------------------------

const cell = (problems) => (problems.length ? 'FAIL' : 'PASS')
const columns = [
  ['n', (r) => String(r.n)],
  ['case', (r) => r.scenario],
  ['setup', (r) => cell(r.failures.setup)],
  ['End', (r) => cell(r.failures.end)],
  ['Home', (r) => cell(r.failures.home)],
  ['End again', (r) => cell(r.failures.end2)],
  [`ArrowUp x${ARROW_UPS}`, (r) => cell(r.failures.up)],
  ['open on value', (r) => cell(r.failures.value)],
]

function table(results) {
  const rows = results.map((r) => columns.map(([, f]) => f(r)))
  const head = columns.map(([h]) => h)
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((row) => row[i].length)))
  const line = (cells) => `| ${cells.map((c, i) => c.padEnd(widths[i])).join(' | ')} |`
  return [
    line(head),
    `| ${widths.map((w) => '-'.repeat(w)).join(' | ')} |`,
    ...rows.map(line),
  ].join('\n')
}

const args = parseArgs(process.argv.slice(2))
const server = await serve()
const baseUrl = `http://127.0.0.1:${server.address().port}`
let browser
const results = []
try {
  browser = await BROWSERS[args.browser].launch()
  console.log(`browser: ${args.browser} ${browser.version()}`)
  for (const n of args.ns) {
    for (const scenario of ['plain', 'restyle', 'late-restyle', 'width']) {
      results.push(await runCase(browser, baseUrl, n, scenario))
    }
  }
} finally {
  await browser?.close()
  server.close()
}

console.log(table(results))
let failed = 0
for (const r of results) {
  for (const [step, problems] of Object.entries(r.failures)) {
    for (const p of problems) {
      failed++
      console.log(`FAIL n=${r.n} ${r.scenario} ${step}: ${p}`)
    }
  }
}
if (failed) {
  console.error(`${failed} failure${failed === 1 ? '' : 's'}`)
  process.exit(1)
}
console.log(`all ${results.length} cases passed`)
