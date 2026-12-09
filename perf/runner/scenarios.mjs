// Scenario definitions for perf/runner/run.mjs.
//
// Every scenario mounts its own <ModelSelector>, measures one interaction and
// unmounts, so scenarios don't depend on each other's state. Elements are
// found by role and accessible name only (never cmdk's data attributes), so
// the scenarios keep working if the list implementation changes.

/** Default per-scenario timeout for readiness, in ms. */
export const DEFAULT_TIMEOUT_MS = 10_000
// The search-result announcer commits once, 300 ms after the list settles.
// Let it land before the next measurement so it is not attributed there.
export const SETTLE_MS = 350
// After a key press, counters are read only once no React commit has happened
// for this long. A keystroke can schedule a commit that lands after the list
// looks settled without touching the DOM, and the announcer commits 300 ms
// after a count change; both belong to the keystroke.
export const COMMIT_QUIET_MS = 350

const SEARCH_INPUT = { role: 'combobox', name: 'Search models' }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

// ---- In-page helpers (serialized into the page by page.evaluate) -------------

/**
 * Clicks the trigger and waits for readiness: `[role=listbox]` present with at
 * least one `[role=option]` (not all n: above 100 matches only a window
 * mounts), the option count unchanged between two frames, then two
 * consecutive frames with no DOM mutation. Rejects after `timeoutMs`.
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

/**
 * Arms a one-shot readiness wait that starts at the next `keydown` anywhere in
 * the document. The promise is left on `window.__perfKey`. Readiness is the
 * same as for opening, except that zero options is a valid settled state (a
 * query can match nothing). Resolves with the time from keydown to readiness
 * and the number of matching rows (model rows, from the listbox's `data-oms-count`).
 */
function pageArmKey(timeoutMs) {
  window.__perfKey = new Promise((resolve, reject) => {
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
    const giveUp = setTimeout(() => {
      observer.disconnect()
      reject(new Error(`not ready ${timeoutMs} ms after the key press`))
    }, timeoutMs)
    let t0 = 0
    let prevCount = -1
    let quietFrames = 0
    // One rule for "model rows" in the page and the runner: see countMountedRows
    // in perf/harness/main.tsx.
    const matchedRows = () => window.__perf.countRows()
    const tick = () => {
      const listbox = document.querySelector('[role="listbox"]')
      const count = document.querySelectorAll('[role="option"]').length
      const stable = listbox !== null && count === prevCount
      prevCount = count
      if (stable && !mutated) quietFrames++
      else quietFrames = 0
      mutated = false
      if (quietFrames >= 2) {
        clearTimeout(giveUp)
        observer.disconnect()
        return resolve({ keyMs: performance.now() - t0, matchedRows: matchedRows() })
      }
      requestAnimationFrame(tick)
    }
    document.addEventListener(
      'keydown',
      () => {
        t0 = performance.now()
        requestAnimationFrame(tick)
      },
      { capture: true, once: true },
    )
  })
}

/**
 * Resolves once the Profiler commit count has not changed for `quietMs`.
 * Rejects after `timeoutMs`.
 */
function pageCommitsQuiet({ quietMs, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const t0 = performance.now()
    let last = window.__perf.snapshot().commits
    let since = t0
    const poll = () => {
      const now = performance.now()
      const commits = window.__perf.snapshot().commits
      if (commits !== last) {
        last = commits
        since = now
      }
      if (now - since >= quietMs) return resolve()
      if (now - t0 > timeoutMs) {
        return reject(new Error(`commits still changing ${timeoutMs} ms after the key press`))
      }
      setTimeout(poll, 25)
    }
    setTimeout(poll, 25)
  })
}

/**
 * `[index, unsized]`: the selected option's index among all matching rows (-1
 * if none), and how many groups before it had no mounted option to read a
 * size from. Rows outside the window are not mounted, so this counts by group:
 * each earlier group's `aria-setsize`, plus the selected option's
 * `aria-posinset`. An unsized group counts 0, so two indexes compare only when
 * their `unsized` counts match.
 */
function pageSelectedIndex() {
  let before = 0
  let unsized = 0
  for (const group of document.querySelectorAll('[role="listbox"] [role="group"]')) {
    const selected = group.querySelector('[role="option"][aria-selected="true"]')
    if (selected) return [before + Number(selected.getAttribute('aria-posinset')) - 1, unsized]
    const option = group.querySelector('[role="option"]')
    // The unlabelled group holds the system-default row alone.
    if (option) before += Number(option.getAttribute('aria-setsize'))
    else if (!group.hasAttribute('aria-label')) before += 1
    else unsized++
  }
  return [-1, unsized]
}

// ---- Shared steps ------------------------------------------------------------

const snapshot = (page) => page.evaluate(() => window.__perf.snapshot())
const reset = (page) => page.evaluate(() => window.__perf.resetCounters())

async function mount(page, { n, variant, data = 'full' }) {
  await page.evaluate((opts) => window.__perf.mount(opts), { n, variant, data })
}

const unmount = (page) => page.evaluate(() => window.__perf.unmount())

/** Mount, open, wait for readiness and settle. */
async function mountOpen(page, ctx) {
  await mount(page, ctx)
  await page.evaluate(pageOpenAndWait, ctx.timeoutMs)
  await sleep(SETTLE_MS)
}

/**
 * Presses each key with a real (CDP) key event into the focused search input.
 * Per key: reset counters, press, wait for readiness, wait until commits stop
 * for COMMIT_QUIET_MS, snapshot.
 */
async function pressKeys(page, keys, { timeoutMs }) {
  const input = page.getByRole(SEARCH_INPUT.role, { name: SEARCH_INPUT.name, exact: true })
  const focused = await input.evaluate((el) => el === document.activeElement)
  if (!focused) throw new Error('the search input does not have focus after opening')
  const keystrokes = []
  for (const key of keys) {
    await reset(page)
    await page.evaluate(pageArmKey, timeoutMs)
    await page.keyboard.press(key)
    const { keyMs, matchedRows } = await page.evaluate(() => window.__perfKey)
    await page.evaluate(pageCommitsQuiet, { quietMs: COMMIT_QUIET_MS, timeoutMs })
    const snap = await snapshot(page)
    keystrokes.push({ key, keyMs, matchedRows, ...snap })
  }
  const value = await input.inputValue()
  return { keystrokes, value }
}

/** Per-keystroke runs folded into one metrics record. Counts are summed over the keys. */
function keystrokeMetrics(keystrokes) {
  const sum = (name) => keystrokes.reduce((acc, k) => acc + k[name], 0)
  const last = keystrokes.at(-1)
  return {
    keyMs: median(keystrokes.map((k) => k.keyMs)),
    maxKeyMs: Math.max(...keystrokes.map((k) => k.keyMs)),
    actualMs: sum('actualMs'),
    commits: sum('commits'),
    rowRenders: sum('rowRenders'),
    mountedRows: last.mountedRows,
    domNodes: last.domNodes,
    matchedRows: last.matchedRows,
  }
}

const compactKeystrokes = (keystrokes) =>
  keystrokes.map(({ key, keyMs, actualMs, commits, rowRenders, matchedRows }) => ({
    key,
    keyMs: Number(keyMs.toFixed(2)),
    actualMs: Number(actualMs.toFixed(2)),
    commits,
    rowRenders,
    matchedRows,
  }))

// ---- Scenarios ---------------------------------------------------------------

/** First open: click the trigger until readiness. */
async function open(page, ctx) {
  const checks = []
  await reset(page)
  const mountMs = await page.evaluate(
    async (opts) => {
      const t0 = performance.now()
      await window.__perf.mount(opts)
      return performance.now() - t0
    },
    { n: ctx.n, variant: ctx.variant, data: ctx.data },
  )
  const mounted = await snapshot(page)
  if (mounted.rowRenders !== 0) {
    checks.push(`rowRenders ${mounted.rowRenders} != 0 after mount with the popover closed`)
  }
  await sleep(SETTLE_MS)
  await reset(page)
  const timing = await page.evaluate(pageOpenAndWait, ctx.timeoutMs)
  const snap = await snapshot(page)
  if (!(snap.rowRenders > 0)) checks.push('rowRenders is 0; the row counter is not wired in')
  if (snap.mountedRows !== ctx.n) checks.push(`mountedRows ${snap.mountedRows} != n`)
  await sleep(SETTLE_MS)
  await unmount(page)
  return { metrics: { mountMs, ...timing, ...snap }, checks }
}

/** Popover open, then three parent re-renders with fresh inline callbacks. */
async function rerender(page, ctx) {
  await mountOpen(page, ctx)
  const calls = []
  for (let i = 0; i < 3; i++) {
    await reset(page)
    const rerenderMs = await page.evaluate(() => {
      const t0 = performance.now()
      window.__perf.rerender()
      return performance.now() - t0
    })
    calls.push({ rerenderMs, ...(await snapshot(page)) })
    await sleep(SETTLE_MS)
  }
  await unmount(page)
  const checks = []
  if (new Set(calls.map((c) => c.rowRenders)).size > 1) {
    checks.push(`rowRenders differs between re-renders: ${calls.map((c) => c.rowRenders)}`)
  }
  return {
    metrics: {
      rerenderMs: median(calls.map((c) => c.rerenderMs)),
      actualMs: median(calls.map((c) => c.actualMs)),
      commits: Math.max(...calls.map((c) => c.commits)),
      rowRenders: Math.max(...calls.map((c) => c.rowRenders)),
      mountedRows: calls.at(-1).mountedRows,
      domNodes: calls.at(-1).domNodes,
    },
    checks,
  }
}

/** Control for the row counter: a re-render with identical props must render no rows. */
async function rerenderStable(page, ctx) {
  await mountOpen(page, ctx)
  await page.evaluate(() => window.__perf.rerender())
  await sleep(SETTLE_MS)
  await reset(page)
  const rerenderMs = await page.evaluate(() => {
    const t0 = performance.now()
    window.__perf.rerender({ stable: true })
    return performance.now() - t0
  })
  const snap = await snapshot(page)
  await sleep(SETTLE_MS)
  await unmount(page)
  const checks = []
  if (snap.rowRenders !== 0) checks.push(`rowRenders ${snap.rowRenders} != 0 with identical props`)
  return { metrics: { rerenderMs, ...snap }, checks }
}

/** Types `query` one key at a time into the search input. */
function typing(query) {
  return async (page, ctx) => {
    await mountOpen(page, ctx)
    const { keystrokes, value } = await pressKeys(page, [...query], ctx)
    await unmount(page)
    const metrics = keystrokeMetrics(keystrokes)
    const checks = []
    if (value !== query) checks.push(`search input holds "${value}", expected "${query}"`)
    if (metrics.matchedRows >= ctx.n) checks.push(`typing "${query}" filtered nothing`)
    if (ctx.data === 'full' && metrics.matchedRows === 0) {
      checks.push(`"${query}" matches no rows; the scenario measures an empty list`)
    }
    return { metrics, keystrokes: compactKeystrokes(keystrokes), checks }
  }
}

/** Popover open, then 20 × ArrowDown in the search input. */
async function arrowNav(page, ctx) {
  const presses = 20
  await mountOpen(page, ctx)
  const [before, unsizedBefore] = await page.evaluate(pageSelectedIndex)
  const { keystrokes } = await pressKeys(page, Array(presses).fill('ArrowDown'), ctx)
  const [after, unsizedAfter] = await page.evaluate(pageSelectedIndex)
  await unmount(page)
  const metrics = keystrokeMetrics(keystrokes)
  delete metrics.matchedRows
  const checks = []
  if (unsizedBefore !== unsizedAfter) {
    checks.push(`a group before the selection was not mounted at one end; step count unchecked`)
  } else if (after - before !== presses) {
    checks.push(`selection moved from option ${before} to ${after}, expected ${presses} steps`)
  }
  return { metrics, keystrokes: compactKeystrokes(keystrokes), checks }
}

/**
 * Scenario table. `ns` and `variants` say where each runs; `data` lists the
 * dataset variants (default `full` only). `timeoutMs` bounds each readiness
 * wait (per key for typing scenarios).
 */
export const SCENARIOS = [
  { id: 'open', ns: [300, 1000, 3000], variants: ['full', 'noTooltip'], run: open },
  { id: 'typeShort', ns: [300, 1000, 3000], variants: ['full'], run: typing('gpt') },
  {
    id: 'typeDesc',
    ns: [300, 1000],
    variants: ['full'],
    data: ['full', 'nodesc'],
    timeoutMs: 30_000,
    run: typing('reasoning model'),
  },
  { id: 'rerender', ns: [300, 1000, 3000], variants: ['full'], run: rerender },
  { id: 'rerenderStable', ns: [300, 1000, 3000], variants: ['full'], run: rerenderStable },
  { id: 'arrowNav', ns: [1000], variants: ['full'], run: arrowNav },
].map((s) => ({ data: ['full'], timeoutMs: DEFAULT_TIMEOUT_MS, ...s }))

/** Discarded warm-up on a fresh page: mount, open, settle, unmount. */
export async function warmUp(page, { n, variant }) {
  await mountOpen(page, { n, variant, data: 'full', timeoutMs: DEFAULT_TIMEOUT_MS })
  await unmount(page)
}
