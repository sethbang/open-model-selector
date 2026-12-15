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
//    star's label) or reads " ,", the value's option is named "<name> …current…",
//    and in the DOM every part of every option's label is separated.
// The expected option comes from the mounted catalog, never from the windowed
// DOM: End is the last row, Home the system-default row.
//
// At n = 3000, two Tab cases (MIGRATION.md#tab-stop). Tab is Alt+Tab in WebKit,
// whose plain Tab skips buttons on macOS:
//  - tab-entry: `scrollTop` to the middle (about row 1500), hover a row there,
//    then Tab from the search input past the toolbar. Focus is on the hovered
//    (active) row's star, the star and its row lie inside the listbox, and `scrollTop`
//    moved by less than one viewport;
//  - tab-entry-wheel: Home, ArrowDown x3, then wheel far down with the pointer
//    resting in the listbox's padding, over no row, then Tab. Focus is on the active row's star, scrolled back into
//    view. Then End, `scrollTop` 0, Tab: the last row's star, in view. Then
//    Home (the system row, which has no star), wheel, Tab: focus leaves the list;
//  - star-keys: Home, ArrowDown x4, Tab to the row's star, Enter favourites it:
//    focus follows the star into Favorites and it is the only tabbable star.
//    ArrowDown then returns focus to the search input and moves the active row;
//  - sort-tab: sort newest first, Home, ArrowDown x3, sort back to name order
//    (the active row stays and moves far below; the list does not scroll; the
//    row must be out of view), then Tab: the active row's star, its row in view;
//  - star-click: a row clipped at the bottom edge, the pointer on the visible
//    top of its star, a mouse click: the model is favourited, the popover stays
//    open and nothing is selected (focus from a click must not scroll the list);
//  - star-tap: the same with a finger, at the bottom and the top edge, on a row
//    that is already active (a tap focuses after pointerup). On Chromium also a
//    tap that moves 1 px, on a row that is not active until that move.
//
// At n = 3000, open-while-loading (MIGRATION.md#open-on-value): mounted with
// `models=[]` and `value` on row 2000, opened at once (only the system row is
// there, and it is active), then the models arrive 500 ms after the mount. That
// row is active, fully inside the listbox and named by `aria-activedescendant`.
//
// filter-menu, at the smallest n (MIGRATION.md#filter-menu): on the type filter
// chip, Enter opens the menu on the checked item, ArrowDown moves to the next
// item, Escape closes only the menu (the popover stays open, focus on the chip).
// Space opens on the checked item and ArrowUp on the last; the arrows wrap at
// both ends and Home jumps to the first item; Space on an item selects it.
// Enter (on the checked item), End, Enter then selects the last type. With a
// model row highlighted, Enter on the chip and Tab closes the menu and focuses
// that row's star; Enter on the chip and Shift+Tab closes the menu and focuses
// the chip. Exactly one item has tabIndex 0 at each step.
//
// keyboard-tooltip, at the smallest n (MIGRATION.md#keyboard-tooltip): see
// runKeyboardTooltipCase. The active row shows its tooltip 500 ms after the last
// key, beside it and named by its option's aria-describedby; never between keys,
// one at a time with hover, past the fold, not after a wheel; Escape closes all.
//
// tooltip-focus, at the smallest n: see runTooltipFocusCase. The keyboard tooltip
// hides when focus leaves the search input (Tab, a sort, a type filter), and an
// arrow key on a focused star shows it again after the pause.
//
// held-key, at the smallest n: see runHeldKeyCase. Holding ArrowDown shows no
// tooltip, however late the first repeat comes; one shows after the release.
//
// option-names, once (MIGRATION.md#option-names): see runNamesCase. Hand-written
// specimens; every part of each label and of the keyboard tooltip is separated,
// and on Chromium the native names and the tooltip's description are pinned. A
// host rule `.host span { font-size: 16px !important }` leaves every separator zero-size.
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
 * Spoken parts that meet with no separator text between them, under each
 * element `selector` matches (MIGRATION.md#option-names). A part is the text of
 * one element (adjacent text nodes of one element are one part); separator
 * text is text inside `.oms-sep`; a grid label's colon separates it from its
 * value. aria-hidden and unrendered text is skipped.
 * Structural, so real names ("DeepSeek", "gpt4") never trip it.
 */
function pageUnseparated(selector) {
  const problems = []
  for (const root of document.querySelectorAll(selector)) {
    let prev = null
    const walker = document.createTreeWalker(root, window.NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement
      if (el.closest('[aria-hidden="true"]') || !el.checkVisibility()) continue
      if (el.closest('.oms-sep')) {
        if (prev) prev.sep = true
      } else if (n.data.trim()) {
        if (prev && prev.el === el && !prev.sep) prev.text += n.data
        else {
          if (prev && !prev.sep && !prev.text.trim().endsWith(':')) {
            problems.push(`"${prev.text.trim()}" meets "${n.data.trim()}" with no separator`)
          }
          prev = { el, text: n.data, sep: false }
        }
      }
    }
  }
  return problems
}

/** The names of the options in the listbox, from Playwright's `ariaSnapshot`. */
async function snapshotNames(page) {
  const snapshot = await page.locator('[role="listbox"][data-oms-list]').ariaSnapshot()
  // A line is `- option "<name>"`, YAML-quoted as `- 'option "<name>"'` when the
  // name holds a `:` (then a `'` in it is doubled).
  return [...snapshot.matchAll(/^\s*- ('?)option "((?:[^"\\]|\\.)*)"/gm)].map((m) =>
    (m[1] ? m[2].replaceAll("''", "'") : m[2]).replace(/\\(.)/g, '$1'),
  )
}

/**
 * Option names as the browser's accessibility tree gives them (Playwright's
 * `ariaSnapshot` of the listbox): none may hold a star's label or read " ,",
 * and the option of `value` must start with its model name and say "current".
 * In the DOM, every part of every option's label is separated (`pageUnseparated`).
 */
async function optionNameProblems(page, value) {
  const problems = []
  const name = (await page.evaluate(() => window.__perf.catalog())).find(
    (m) => m.id === value,
  )?.name
  const names = await snapshotNames(page)
  if (!names.length) problems.push('no option in the aria snapshot')
  const starred = names.filter((n) => n.includes('favorites'))
  if (starred.length) problems.push(`option name holds a star label: "${starred[0]}"`)
  const spaced = names.filter((n) => n.includes(' ,'))
  if (spaced.length) problems.push(`option name reads " ,": "${spaced[0]}"`)
  const current = names.filter((n) => n.includes('current'))
  if (current.length !== 1 || !name || !current[0].startsWith(name)) {
    problems.push(
      `current option names ${JSON.stringify(current)}, expected one starting "${name}"`,
    )
  }
  const unseparated = await page.evaluate(pageUnseparated, '[role="option"] [id$="-l"]')
  if (unseparated.length) {
    problems.push(`${unseparated.length} unseparated label parts, first: ${unseparated[0]}`)
  }
  return problems
}

/**
 * A new page with `n` models mounted and the list open, the pointer at (0, 0)
 * so hover cannot activate a row. `beforeMount(page)` runs before the mount
 * (consumer styles); `props` go to the selector, `contextOptions` to the
 * browser context. Returns the page, its context (close it), the page errors
 * seen so far and later, and the expected row order.
 */
async function openList(
  browser,
  baseUrl,
  n,
  beforeMount = async () => {},
  props = {},
  contextOptions = {},
) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
    ...contextOptions,
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    await page.goto(`${baseUrl}/${VARIANT}/`)
    await page.waitForFunction(() => window.__perf !== undefined)
    await page.mouse.move(0, 0)
    await beforeMount(page)
    await page.evaluate(
      ([n, props]) => window.__perf.mount({ n, variant: 'full', props }),
      [n, props],
    )
    await page.click('button[role="combobox"]')
    await page.waitForSelector('[role="listbox"][data-oms-list] [role="option"]')
    await settle(page)
    const now = Date.now()
    const pastIds = (await page.evaluate(() => window.__perf.catalog()))
      .filter((m) => m.deprecationDate && isDeprecated(m.deprecationDate, now))
      .map((m) => m.id)
    const expected = await page.evaluate(pageExpectedOrder, [SYSTEM_VALUE, pastIds])
    return { context, page, errors, expected }
  } catch (e) {
    await context.close()
    throw e
  }
}

async function runCase(browser, baseUrl, n, scenario) {
  const failures = { end: [], home: [], end2: [], up: [], value: [], setup: [] }
  let opened
  try {
    let widthStyle = null
    opened = await openList(browser, baseUrl, n, async (page) => {
      if (scenario === 'restyle') await page.addStyleTag({ content: RESTYLE_CSS })
      if (scenario === 'width') {
        widthStyle = await page.addStyleTag({ content: widthCss(WIDTH_BEFORE) })
      }
    })
    const { page, expected } = opened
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
    await opened?.context.close()
  }
  if (opened?.errors.length) failures.setup.push(`page error: ${opened.errors[0]}`)
  return { n, scenario, failures }
}

// ---- Tab into the list (n = 3000) -----------------------------------------------

const TAB_N = 3000
/** Most Tab presses from the search input past the toolbar (Sort, type chip). */
const MAX_TABS = 5

/** The focused element: its star's row value, its box against the listbox's, and the scroll. */
function pageFocusState() {
  const list = document.querySelector('[role="listbox"][data-oms-list]')
  const el = document.activeElement
  const star = el?.classList.contains('oms-star-btn') ? el : null
  const lr = list?.getBoundingClientRect()
  const r = star?.getBoundingClientRect()
  const top = lr ? lr.top + list.clientTop : 0
  const option = star?.closest('[role="option"]')
  const or = option?.getBoundingClientRect()
  const inside = (b) => !!b && b.top >= top - 0.5 && b.bottom <= top + list.clientHeight + 0.5
  return {
    star: !!star,
    inList: !!list && list.contains(el),
    inToolbar: !!el?.closest('.oms-search-container'),
    value: option?.getAttribute('data-oms-value') ?? null,
    starInside: inside(r),
    rowInside: inside(or),
    scrollTop: list?.scrollTop ?? 0,
    viewport: list?.clientHeight ?? 0,
  }
}

/** The active option: its value and whether it lies inside the listbox. */
function pageActiveState() {
  const list = document.querySelector('[role="listbox"][data-oms-list]')
  const input = document.querySelector('input[role="combobox"]')
  const option = document.getElementById(input?.getAttribute('aria-activedescendant') ?? '')
  const lr = list.getBoundingClientRect()
  const r = option?.getBoundingClientRect()
  const top = lr.top + list.clientTop
  return {
    value: option?.getAttribute('data-oms-value') ?? null,
    inView: !!r && r.bottom > top && r.top < top + list.clientHeight,
    scrollTop: list.scrollTop,
  }
}

/** The tabbable stars (`tabindex="0"`), and the focused element's row value and group. */
function pageStarStops() {
  const list = document.querySelector('[role="listbox"][data-oms-list]')
  const stops = list.querySelectorAll('.oms-star-btn[tabindex="0"]')
  const el = document.activeElement
  return {
    stops: stops.length,
    stopFocused: stops.length === 1 && stops[0] === el,
    value: el?.closest('[role="option"]')?.getAttribute('data-oms-value') ?? null,
    group: el?.closest('[role="group"]')?.getAttribute('aria-label') ?? null,
  }
}

/** Tab from the search input until focus is on a star or leaves the toolbar. */
async function tabIntoList(page, tabKey) {
  await page.focus('input[role="combobox"]')
  let state
  for (let k = 0; k < MAX_TABS; k++) {
    await page.keyboard.press(tabKey)
    await settle(page)
    state = await page.evaluate(pageFocusState)
    if (state.star || !state.inToolbar) break
  }
  return state
}

/** The listbox's middle, in page coordinates. */
const listCenter = (page) =>
  page.evaluate(() => {
    const r = document.querySelector('[role="listbox"][data-oms-list]').getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, width: r.width }
  })

async function runTabCase(browser, baseUrl, scenario, tabKey) {
  const failures = { setup: [], tab: [] }
  let opened
  try {
    // star-keys: no onToggleFavorite, so the selector keeps the favourites
    // itself and a favourited row moves to Favorites (the harness's own
    // callback only records the id).
    opened = await openList(
      browser,
      baseUrl,
      TAB_N,
      undefined,
      scenario === 'star-keys' || scenario === 'star-click' ? { onToggleFavorite: undefined } : {},
    )
    const { page, expected } = opened

    if (scenario === 'star-click') {
      // A row clipped at the listbox's bottom edge with only the top of its
      // star showing: the pointer moves onto the star (the row becomes active)
      // and clicks it. A scroll between mousedown and mouseup would move the
      // star from under the pointer, and the click would land on the option.
      const spot = await page.evaluate(() => {
        const list = document.querySelector('[role="listbox"][data-oms-list]')
        const lr = list.getBoundingClientRect()
        const bottom = lr.top + list.clientTop + list.clientHeight
        // The first mounted row whose star is below the edge (in the overscan).
        const option = [...list.querySelectorAll('[role="option"][data-oms-item]')].find(
          (o) => (o.querySelector('.oms-star-btn')?.getBoundingClientRect().top ?? 0) > bottom,
        )
        const star = option.querySelector('.oms-star-btn')
        // Show only the top 4px of the star.
        list.scrollTop += star.getBoundingClientRect().top + 4 - bottom
        const r = star.getBoundingClientRect()
        const or = option.getBoundingClientRect()
        return {
          value: option.getAttribute('data-oms-value'),
          x: r.left + r.width / 2,
          y: r.top + 2,
          clipped: or.bottom > bottom + 0.5 && r.top < bottom && r.bottom > bottom,
        }
      })
      await settle(page)
      if (!spot.clipped) failures.setup.push(`row ${spot.value} is not clipped at the bottom edge`)
      await page.mouse.move(spot.x, spot.y)
      await settle(page)
      const before = await page.evaluate(pageActiveState)
      if (before.value !== spot.value) {
        failures.setup.push(`hover: active ${before.value}, expected ${spot.value}`)
      }
      const under = await page.evaluate(
        ({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.oms-star-btn'),
        spot,
      )
      if (!under) failures.setup.push('the pointer is not over the star before the click')
      await page.mouse.click(spot.x, spot.y)
      await settle(page)
      const after = await page.evaluate((value) => {
        const fav = document.querySelector('[role="group"][aria-label="Favorites"]')
        return {
          open: !!document.querySelector('[role="listbox"][data-oms-list]'),
          favourited: !!fav?.querySelector(
            `[role="option"][data-oms-value="${window.CSS.escape(value)}"]`,
          ),
          // The harness's onChange records the selected id on #root.
          lastChange: document.getElementById('root')?.dataset.lastChange ?? null,
        }
      }, spot.value)
      if (!after.open) failures.tab.push('the click closed the popover')
      if (after.lastChange) failures.tab.push(`the click selected ${after.lastChange}`)
      if (!after.favourited) failures.tab.push(`${spot.value} is not in Favorites after the click`)
    } else if (scenario === 'star-keys') {
      // ArrowDown to a model row, Tab to its star, Enter favourites it.
      await page.focus('input[role="combobox"]')
      await page.keyboard.press('Home')
      for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowDown')
      await settle(page)
      const target = expected[4]
      const state = await tabIntoList(page, tabKey)
      if (!state.star || state.value !== target) {
        failures.tab.push(
          `Tab: focus on ${state.star ? `the star of ${state.value}` : 'no star'}, expected ${target}`,
        )
      } else {
        await page.keyboard.press('Enter')
        await settle(page)
        const after = await page.evaluate(pageStarStops)
        if (after.group !== 'Favorites' || after.value !== target) {
          failures.tab.push(
            `Enter: focus on ${after.value} in ${after.group}, expected ${target} in Favorites`,
          )
        }
        if (after.stops !== 1 || !after.stopFocused) {
          failures.tab.push(`Enter: ${after.stops} tabbable stars, focused: ${after.stopFocused}`)
        }
        // ArrowDown from the star: focus returns to the input, the active row moves on.
        await page.keyboard.press('ArrowDown')
        await settle(page)
        const inputFocused = await page.evaluate(
          () => document.activeElement === document.querySelector('input[role="combobox"]'),
        )
        const active = await page.evaluate(pageActiveState)
        if (!inputFocused)
          failures.tab.push('ArrowDown on the star: focus is not on the search input')
        if (active.value !== expected[1]) {
          failures.tab.push(
            `ArrowDown on the star: active ${active.value}, expected ${expected[1]}`,
          )
        }
      }
    } else if (scenario === 'sort-tab') {
      // Sort newest first, highlight a row near the top there, then sort back
      // to name order by keyboard: the active row stays active and moves to its
      // name position, far below, while the list does not scroll. Then Tab.
      const sortBy = async () => {
        await page.focus('.oms-sort-btn')
        await page.keyboard.press('Enter')
        await settle(page)
      }
      await sortBy()
      await page.focus('input[role="combobox"]')
      await page.keyboard.press('Home')
      for (let k = 0; k < 3; k++) await page.keyboard.press('ArrowDown')
      await settle(page)
      const target = (await page.evaluate(pageActiveState)).value
      await sortBy()
      const active = await page.evaluate(pageActiveState)
      if (!target || active.value !== target) {
        failures.setup.push(`after the sort: active ${active.value}, expected ${target}`)
      }
      const byName = await page.evaluate(
        () => document.querySelector('.oms-sort-btn')?.getAttribute('aria-pressed') === 'false',
      )
      if (!byName) failures.setup.push('the sort did not return to name order')
      if (active.inView) {
        failures.setup.push(
          'active row still in view after the sort: the case cannot prove the focus scroll',
        )
      }
      const state = await tabIntoList(page, tabKey)
      if (!state.star) failures.tab.push(`Tab did not reach a star (in list: ${state.inList})`)
      else {
        if (state.value !== target) failures.tab.push(`star of ${state.value}, expected ${target}`)
        if (!state.rowInside) failures.tab.push("the active row's star is focused out of view")
      }
    } else if (scenario === 'tab-entry') {
      // Scroll to the middle, then hover the row under the listbox's middle.
      await page.evaluate(() => {
        const list = document.querySelector('[role="listbox"][data-oms-list]')
        list.scrollTop = list.scrollHeight / 2
      })
      await settle(page)
      const c = await listCenter(page)
      await page.mouse.move(c.x, c.y - 5)
      await page.mouse.move(c.x, c.y)
      await settle(page)
      const hovered = await page.evaluate(
        ({ x, y }) =>
          document
            .elementFromPoint(x, y)
            ?.closest('[role="option"]')
            ?.getAttribute('data-oms-value'),
        c,
      )
      const active = await page.evaluate(pageActiveState)
      if (!hovered || active.value !== hovered) {
        failures.setup.push(`hover: active ${active.value}, hovered ${hovered}`)
      }
      if (active.scrollTop < 1000)
        failures.setup.push(`scrollTop ${active.scrollTop}: not scrolled`)
      const state = await tabIntoList(page, tabKey)
      if (!state.star) failures.tab.push(`Tab did not reach a star (in list: ${state.inList})`)
      else {
        if (state.value !== hovered)
          failures.tab.push(`star of ${state.value}, expected ${hovered}`)
        if (!state.starInside) failures.tab.push('focused star is outside the listbox')
        if (!state.rowInside) failures.tab.push("focused star's row is outside the listbox")
        const moved = Math.abs(state.scrollTop - active.scrollTop)
        if (!(moved < state.viewport)) {
          failures.tab.push(`scrollTop moved ${moved}px, one viewport is ${state.viewport}px`)
        }
      }
    } else {
      // The pointer rests in the listbox's left padding (8px), over the list but
      // over no row, so the wheel scrolls the list and no row moves under the
      // pointer (WebKit re-activates the row under a still pointer after a scroll).
      const c = await listCenter(page)
      await page.mouse.move(c.x - c.width / 2 + 3, c.y)
      await page.focus('input[role="combobox"]')
      await page.keyboard.press('Home')
      for (let k = 0; k < 3; k++) await page.keyboard.press('ArrowDown')
      await settle(page)
      const wheelFar = async () => {
        for (let k = 0; k < 12; k++) await page.mouse.wheel(0, 4000)
        await settle(page)
        return page.evaluate(pageActiveState)
      }
      let active = await wheelFar()
      if (active.value !== expected[3]) {
        failures.setup.push(`after the wheel: active ${active.value}, expected ${expected[3]}`)
      }
      if (active.inView || active.scrollTop < 5000) {
        failures.setup.push(
          `wheel did not move the active row out of view (scrollTop ${active.scrollTop})`,
        )
      }
      let state = await tabIntoList(page, tabKey)
      if (!state.star) failures.tab.push(`Tab did not reach a star (in list: ${state.inList})`)
      else {
        if (state.value !== expected[3]) {
          failures.tab.push(`star of ${state.value}, expected ${expected[3]}`)
        }
        if (!state.rowInside) failures.tab.push("the active row's star is focused out of view")
      }

      // Far down: End, then back to the top, then Tab. The last row sits below
      // thousands of unmeasured rows; its star still comes into view.
      await page.focus('input[role="combobox"]')
      await page.keyboard.press('End')
      await settle(page)
      await page.evaluate(() => {
        document.querySelector('[role="listbox"][data-oms-list]').scrollTop = 0
      })
      await settle(page)
      active = await page.evaluate(pageActiveState)
      if (active.value !== expected.at(-1) || active.inView) {
        failures.setup.push(
          `after End and scrollTop 0: active ${active.value} (in view ${active.inView})`,
        )
      }
      state = await tabIntoList(page, tabKey)
      if (!state.star)
        failures.tab.push(`far row: Tab did not reach a star (in list: ${state.inList})`)
      else {
        if (state.value !== expected.at(-1)) {
          failures.tab.push(`far row: star of ${state.value}, expected ${expected.at(-1)}`)
        }
        if (!state.rowInside)
          failures.tab.push("far row: the active row's star is focused out of view")
      }

      // The system row has no star: Tab leaves the list.
      await page.focus('input[role="combobox"]')
      await page.keyboard.press('Home')
      await settle(page)
      active = await wheelFar()
      if (active.value !== SYSTEM_VALUE) {
        failures.setup.push(
          `after Home and the wheel: active ${active.value}, expected the system row`,
        )
      }
      state = await tabIntoList(page, tabKey)
      if (state.star || state.inList) {
        failures.tab.push(
          `system row active: Tab focused ${state.star ? `the star of ${state.value}` : 'the list'}`,
        )
      }
    }
  } catch (e) {
    failures.setup.push(`threw: ${e.message}`)
  } finally {
    await opened?.context.close()
  }
  if (opened?.errors.length) failures.setup.push(`page error: ${opened.errors[0]}`)
  return { n: TAB_N, scenario, failures }
}

/** How much of the star shows at the list's edge. With 4 px, Chromium sends the tap outside the list. */
const TAP_VISIBLE_PX = 10

/**
 * Puts a star across the listbox's `edge` with `TAP_VISIBLE_PX` showing: the
 * active row's, or (`active` false) another's. Returns where to tap and whether
 * the setup holds (it crosses the edge, the point hits it, the row's state).
 */
async function pageClipStar({ edge, active, px }) {
  const list = document.querySelector('[role="listbox"][data-oms-list]')
  const top = list.getBoundingClientRect().top + list.clientTop
  const bottom = top + list.clientHeight
  const option = [...list.querySelectorAll('[role="option"][data-oms-item]')].find(
    (o) =>
      o.querySelector('.oms-star-btn') &&
      (o.getAttribute('aria-selected') === 'true') === active &&
      o.getBoundingClientRect().top > top + 60,
  )
  const value = option.getAttribute('data-oms-value')
  const star = () =>
    list.querySelector(
      `[role="option"][data-oms-value="${window.CSS.escape(value)}"] .oms-star-btn`,
    )
  // Repeated: the window measures rows as they mount, which can shift them.
  for (let k = 0; k < 3; k++) {
    const r = star().getBoundingClientRect()
    list.scrollTop += edge === 'bottom' ? r.top + px - bottom : r.bottom - px - top
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  const r = star().getBoundingClientRect()
  const x = r.left + r.width / 2
  const y = edge === 'bottom' ? r.top + px / 2 : r.bottom - px / 2
  return {
    value,
    x,
    y,
    crosses:
      edge === 'bottom' ? r.top < bottom && r.bottom > bottom : r.top < top && r.bottom > top,
    hit: document.elementFromPoint(x, y)?.closest('.oms-star-btn') === star(),
    active: star().closest('[role="option"]').getAttribute('aria-selected') === 'true',
  }
}

/**
 * star-tap: a tap on a clipped star stars the model; it neither selects it nor
 * closes the popover. On touch the browser sends mousedown, and so focus, after
 * pointerup, so a scroll on that focus would put the option under the click.
 * The host keeps the favourites here, so the row stays where it is.
 */
async function runStarTapCase(browser, baseUrl, browserName) {
  const failures = { setup: [], tab: [] }
  const cases = ['bottom', 'top'].flatMap((edge) => [
    { edge, active: true },
    // CDP touch events: a tap whose finger moves makes the row active itself.
    ...(browserName === 'chromium' ? [{ edge, active: false, move: 1 }] : []),
  ])
  for (const { edge, active, move } of cases) {
    const step = `${edge} edge, ${move ? `${move} px move` : 'active row'}`
    let opened
    try {
      opened = await openList(browser, baseUrl, TAB_N, undefined, {}, { hasTouch: true })
      const { page } = opened
      await page.focus('input[role="combobox"]')
      for (let k = 0; k < 30; k++) await page.keyboard.press('ArrowDown')
      await settle(page)
      const spot = await page.evaluate(pageClipStar, { edge, active, px: TAP_VISIBLE_PX })
      if (!spot.crosses || !spot.hit || spot.active !== active) {
        failures.setup.push(
          `${step}: crosses ${spot.crosses}, point on the star ${spot.hit}, active ${spot.active}`,
        )
      }
      if (move) {
        const cdp = await page.context().newCDPSession(page)
        const touch = (type, touchPoints) =>
          cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
        await touch('touchStart', [{ x: spot.x, y: spot.y }])
        await touch('touchMove', [{ x: spot.x, y: spot.y + move }])
        await touch('touchEnd', [])
      } else await page.touchscreen.tap(spot.x, spot.y)
      await settle(page)
      const after = await page.evaluate(() => {
        // The harness's callbacks record the last ids on #root.
        const { lastChange = null, lastFavorite = null } = document.getElementById('root').dataset
        const open = !!document.querySelector('[role="listbox"][data-oms-list]')
        return { open, lastChange, lastFavorite }
      })
      if (!after.open) failures.tab.push(`${step}: the tap closed the popover`)
      if (after.lastChange) failures.tab.push(`${step}: the tap selected ${after.lastChange}`)
      if (after.lastFavorite !== spot.value) {
        failures.tab.push(`${step}: starred ${after.lastFavorite}, expected ${spot.value}`)
      }
    } catch (e) {
      failures.setup.push(`${step}: threw: ${e.message}`)
    } finally {
      await opened?.context.close()
    }
    if (opened?.errors.length) failures.setup.push(`${step}: page error: ${opened.errors[0]}`)
  }
  return { n: TAB_N, scenario: 'star-tap', failures }
}

// ---- Open while the models load (n = 3000) ---------------------------------------

const LOADING_N = 3000
const LOADING_ROW = 2000
const LOADING_DELAY_MS = 500

async function runLoadingCase(browser, baseUrl) {
  const failures = { setup: [], value: [] }
  let opened
  try {
    // A first mount only to learn the row order and pick the value.
    opened = await openList(browser, baseUrl, LOADING_N)
    const { page, expected } = opened
    const value = expected[LOADING_ROW]
    await page.keyboard.press('Escape')
    await page.evaluate(
      ([n, value, delayMs]) =>
        window.__perf.mount({ n, variant: 'full', props: { value }, delayMs }),
      [LOADING_N, value, LOADING_DELAY_MS],
    )
    await page.click('button[role="combobox"]')
    await page.waitForSelector('[role="listbox"][data-oms-list] [role="option"]')
    // Opened before the models arrive: no model rows yet, the system row active.
    // A late click would make this a plain open on a value; fail instead.
    const before = await page.evaluate(() => ({
      count: document
        .querySelector('[role="listbox"][data-oms-list]')
        ?.getAttribute('data-oms-count'),
      active: document
        .getElementById(
          document.querySelector('input[role="combobox"]')?.getAttribute('aria-activedescendant') ??
            '',
        )
        ?.getAttribute('data-oms-value'),
    }))
    if (before.count !== '0' || before.active !== SYSTEM_VALUE) {
      failures.setup.push(
        `before the models arrive: data-oms-count ${before.count}, active ${before.active}`,
      )
    }
    await page.waitForFunction(
      (n) =>
        document
          .querySelector('[role="listbox"][data-oms-list]')
          ?.getAttribute('data-oms-count') === String(n),
      LOADING_N,
      { timeout: LOADING_DELAY_MS + 5000 },
    )
    await settle(page)
    failures.value = verdict(
      await page.evaluate(pageSettledActive, [TOLERANCE, SETTLE_TIMEOUT_MS]),
      value,
    )
  } catch (e) {
    failures.setup.push(`threw: ${e.message}`)
  } finally {
    await opened?.context.close()
  }
  if (opened?.errors.length) failures.setup.push(`page error: ${opened.errors[0]}`)
  return { n: LOADING_N, scenario: 'open-while-loading', failures }
}

// ---- Type filter menu (MIGRATION.md#filter-menu) ----------------------------------

/** The type filter chip and its menu: focus, the checked item and the Tab stops. */
function pageMenuState() {
  const chip = document.querySelector('.oms-typefilter-btn')
  const items = [...document.querySelectorAll('[role="menu"] [role="menuitemradio"]')]
  const el = document.activeElement
  return {
    chip: !!chip,
    label: chip?.getAttribute('aria-label') ?? null,
    expanded: chip?.getAttribute('aria-expanded') ?? null,
    menu: !!document.querySelector('[role="menu"]'),
    open: !!document.querySelector('[role="listbox"][data-oms-list]'),
    onChip: !!chip && el === chip,
    onStar: !!el?.classList.contains('oms-star-btn') && !!el.closest('[role="listbox"]'),
    active: document
      .getElementById(
        document.querySelector('input[role="combobox"]')?.getAttribute('aria-activedescendant') ??
          '',
      )
      ?.getAttribute('data-oms-value'),
    focus: items.indexOf(el),
    checked: items.findIndex((i) => i.getAttribute('aria-checked') === 'true'),
    count: items.length,
    lastText: items.at(-1)?.textContent ?? null,
    secondText: items[1]?.textContent ?? null,
    stops: items.filter((i) => i.tabIndex === 0).length,
  }
}

/**
 * filter-menu: focus the chip, Enter opens the menu on the checked item,
 * ArrowDown moves to the next item, Escape closes only the menu (the popover
 * stays open, focus on the chip). Space opens on the checked item, ArrowUp on
 * the last; the arrows wrap, Home jumps to item 0, Space on an item selects it.
 * Then Enter, End, Enter selects the last type.
 * Then Enter, Tab closes the menu and focuses the active row's star; Enter,
 * Shift+Tab closes it and focuses the chip.
 */
async function runFilterMenuCase(browser, baseUrl, n, tabKey) {
  const failures = { setup: [], menu: [] }
  let opened
  try {
    opened = await openList(browser, baseUrl, n)
    const { page } = opened
    const state = () => page.evaluate(pageMenuState)
    const press = async (key) => {
      await page.keyboard.press(key)
      await settle(page)
      return state()
    }
    const menuOn = (s, focus, step) => {
      if (!s.menu || s.expanded !== 'true') {
        failures.menu.push(`${step}: menu not open (aria-expanded ${s.expanded})`)
      } else if (s.focus !== focus) {
        failures.menu.push(`${step}: focus on item ${s.focus}, expected ${focus}`)
      }
      if (s.menu && s.stops !== 1) failures.menu.push(`${step}: ${s.stops} items with tabIndex 0`)
    }
    const menuClosed = (s, step, onChip = true) => {
      if (!s.open) failures.menu.push(`${step}: the popover closed`)
      if (s.menu || s.expanded !== 'false') failures.menu.push(`${step}: menu still open`)
      if (onChip && !s.onChip) failures.menu.push(`${step}: focus is not on the chip`)
    }

    let s = await state()
    if (!s.chip || s.menu || s.label !== 'Filter: All types') {
      failures.setup.push(`chip ${s.chip}, menu ${s.menu}, label ${s.label}`)
    }
    await page.focus('.oms-typefilter-btn')
    s = await press('Enter')
    if (s.count < 3 || s.checked !== 0) {
      failures.setup.push(`${s.count} items, checked ${s.checked}: expected 3+, the first checked`)
    }
    const lastText = s.lastText
    const lastItem = s.count - 1
    menuOn(s, 0, 'Enter')
    menuOn(await press('ArrowDown'), 1, 'ArrowDown')
    menuClosed(await press('Escape'), 'Escape')

    // Space opens on the checked item; ArrowUp on the chip opens on the last.
    menuOn(await press('Space'), 0, 'Space on the chip')
    menuClosed(await press('Escape'), 'Escape after Space')
    menuOn(await press('ArrowUp'), lastItem, 'ArrowUp on the chip')
    // Arrows wrap at both ends; Home jumps to the first item.
    menuOn(await press('ArrowDown'), 0, 'ArrowDown on the last item')
    menuOn(await press('ArrowUp'), lastItem, 'ArrowUp on the first item')
    menuOn(await press('Home'), 0, 'Home')
    // Space on an item selects it, closes the menu and focuses the chip.
    const secondText = (await press('ArrowDown')).secondText
    s = await press('Space')
    menuClosed(s, 'Space on item 1')
    if (s.label !== `Filter: ${secondText}`) {
      failures.menu.push(`Space on item 1: chip label ${s.label}, expected Filter: ${secondText}`)
    }

    s = await press('Enter')
    menuOn(s, 1, 'Enter again (item 1 checked)')
    menuOn(await press('End'), lastItem, 'End')
    s = await press('Enter')
    menuClosed(s, 'Enter on the last item')
    if (s.label !== `Filter: ${lastText}`) {
      failures.menu.push(
        `Enter on the last item: chip label ${s.label}, expected Filter: ${lastText}`,
      )
    }

    // A model row active (the filter change made the system row active; it
    // has no star), so Tab from the chip has a stop inside the popover.
    await page.focus('input[role="combobox"]')
    s = await press('ArrowDown')
    if (!s.active || s.active === SYSTEM_VALUE) failures.setup.push(`active row ${s.active}`)
    await page.focus('.oms-typefilter-btn')
    s = await press('Enter')
    menuOn(s, lastItem, 'Enter on the chip (last type checked)')
    s = await press(tabKey)
    menuClosed(s, tabKey, false)
    if (!s.onStar) failures.menu.push(`${tabKey}: focus is not on the active row's star`)

    await page.focus('.oms-typefilter-btn')
    menuOn(await press('Enter'), lastItem, 'Enter on the chip again')
    menuClosed(await press(`Shift+${tabKey}`), `Shift+${tabKey}`)
  } catch (e) {
    failures.setup.push(`threw: ${e.message}`)
  } finally {
    await opened?.context.close()
  }
  if (opened?.errors.length) failures.setup.push(`page error: ${opened.errors[0]}`)
  return { n, scenario: 'filter-menu', failures }
}

// ---- Keyboard tooltip (MIGRATION.md#keyboard-tooltip) -----------------------------

/** Past the 500 ms keyboard delay, with room for a slow engine. */
const TOOLTIP_WAIT_MS = 700
/** Well inside the 500 ms delay: a pause between keystrokes. */
const KEY_GAP_MS = 300

/**
 * The tooltips on screen and the active option: whether there is exactly one,
 * its title, whether it sits beside the active row's name (right or left of it,
 * overlapping it vertically), and the option's `aria-describedby`.
 */
function pageTooltipState() {
  const tips = [...document.querySelectorAll('[role="tooltip"].oms-hover-content')]
  const input = document.querySelector('input[role="combobox"]')
  const option = document.getElementById(input?.getAttribute('aria-activedescendant') ?? '')
  const trigger = option?.querySelector('.oms-tooltip-trigger')
  const list = document.querySelector('[role="listbox"][data-oms-list]')
  const tip = tips[0]
  const t = tip?.getBoundingClientRect()
  const r = trigger?.getBoundingClientRect()
  const lr = list?.getBoundingClientRect()
  return {
    open: !!list,
    count: tips.length,
    title: tip?.querySelector('h4')?.textContent ?? null,
    active: option?.getAttribute('data-oms-value') ?? null,
    // The name's first text node: a spoken separator may follow it.
    activeName: option?.querySelector('.oms-item-name-text')?.firstChild?.textContent ?? null,
    describedBy: option?.getAttribute('aria-describedby') ?? null,
    tipId: tip?.id ?? null,
    beside:
      !!t &&
      !!r &&
      t.width > 0 &&
      t.height > 0 &&
      (t.left >= r.right - 0.5 || t.right <= r.left + 0.5) &&
      t.top < r.bottom &&
      t.bottom > r.top,
    rowInList: !!r && !!lr && r.top >= lr.top - 0.5 && r.bottom <= lr.bottom + 0.5,
    scrollTop: list?.scrollTop ?? 0,
  }
}

/** The boxes of the tooltips on screen. */
const tooltipBoxes = () =>
  [...document.querySelectorAll('[role="tooltip"].oms-hover-content')].map((t) => {
    const r = t.getBoundingClientRect()
    return { x: r.left, y: r.top, width: r.width, height: r.height }
  })

/**
 * keyboard-tooltip: ArrowDown x3 shows nothing at once, then (after 700 ms)
 * one tooltip beside the active row, named by the option's `aria-describedby`.
 * The next ArrowDown hides it within 50 ms. Fast arrowing (keys 300 ms apart)
 * shows none until the pause, then one, for the row it stopped on. Typing in
 * search while one is pending shows none between keystrokes, then one for the
 * active row. With the pointer resting on a row (its hover tooltip shown),
 * arrowing away shows exactly one tooltip, the active row's. With the pointer
 * parked on the search input, End scrolls the list and the last row still gets
 * its tooltip. A wheel over the list while one is pending cancels it. One
 * Escape closes the popover and the tooltip.
 */
async function runKeyboardTooltipCase(browser, baseUrl, n) {
  const failures = { setup: [], tooltip: [] }
  let opened
  try {
    opened = await openList(browser, baseUrl, n)
    const { page, expected } = opened
    const state = () => page.evaluate(pageTooltipState)
    const wait = (ms) => page.waitForTimeout(ms)
    const fail = (step, msg) => failures.tooltip.push(`${step}: ${msg}`)
    /** No tooltip on screen, and the active option is described by none. */
    const none = (s, step) => {
      if (s.count !== 0) fail(step, `${s.count} tooltip(s) ("${s.title}"), expected none`)
      if (s.describedBy) fail(step, `active option has aria-describedby ${s.describedBy}`)
    }
    /** Exactly one tooltip, the active row's, beside it and describing it. */
    const one = (s, step, value) => {
      if (value && s.active !== value)
        failures.setup.push(`${step}: active ${s.active}, expected ${value}`)
      if (s.count !== 1) return fail(step, `${s.count} tooltips, expected one`)
      if (s.title !== s.activeName)
        fail(step, `tooltip for "${s.title}", active row "${s.activeName}"`)
      if (!s.beside) fail(step, 'tooltip is not beside the active row')
      if (!s.tipId || s.describedBy !== s.tipId) {
        fail(step, `aria-describedby ${s.describedBy}, tooltip id ${s.tipId}`)
      }
    }
    await page.focus('input[role="combobox"]')

    // ArrowDown x3: nothing at once, one tooltip after the pause.
    for (let k = 0; k < 3; k++) await page.keyboard.press('ArrowDown')
    let s = await state()
    if (s.active !== expected[3]) failures.setup.push(`ArrowDown x3: active ${s.active}`)
    none(s, 'ArrowDown x3, at once')
    await wait(TOOLTIP_WAIT_MS)
    one(await state(), 'ArrowDown x3, after the pause', expected[3])

    // The next key hides it at once.
    await page.keyboard.press('ArrowDown')
    try {
      await page.waitForFunction(
        () => !document.querySelector('[role="tooltip"].oms-hover-content'),
        undefined,
        { timeout: 50, polling: 'raf' },
      )
    } catch {
      fail('ArrowDown', 'tooltip still shown 50 ms after the key')
    }
    none(await state(), 'ArrowDown')

    // Fast arrowing: none between keys, one for the row it stopped on.
    for (let k = 0; k < 5; k++) {
      await wait(KEY_GAP_MS)
      await page.keyboard.press('ArrowDown')
      none(await state(), `fast ArrowDown ${k + 1}`)
    }
    await wait(TOOLTIP_WAIT_MS)
    one(await state(), 'fast arrowing, after the pause', expected[9])

    // Typing while one is pending: none between keystrokes.
    await page.keyboard.press('ArrowUp')
    const typed = (await state()).activeName.slice(0, 3)
    for (const ch of typed) {
      await wait(KEY_GAP_MS)
      await page.keyboard.type(ch)
      none(await state(), `typing "${ch}"`)
    }
    await wait(TOOLTIP_WAIT_MS)
    one(await state(), `typing "${typed}", after the pause`)
    // With every match mounted (100 or fewer), the next key's rows and the
    // tooltip's removal reach the DOM together, so no frame shows the new
    // highlight with the old tooltip.
    const late = page.evaluate(
      () =>
        new Promise((resolve) => {
          const list = document.querySelector('[role="listbox"][data-oms-list]')
          const observer = new MutationObserver(() => {
            observer.disconnect()
            resolve({
              count: Number(list.getAttribute('data-oms-count')),
              tips: document.querySelectorAll('[role="tooltip"].oms-hover-content').length,
            })
          })
          observer.observe(list, { subtree: true, attributeFilter: ['aria-selected'] })
          setTimeout(() => resolve({ count: 0, tips: 0 }), 2000) // the key moved nothing
        }),
    )
    await settleStep(page)
    await page.keyboard.press('ArrowDown')
    const { count, tips } = await late
    if (!(count > 1 && count <= 100)) failures.setup.push(`typing "${typed}": ${count} matches`)
    if (tips) fail('ArrowDown with every match mounted', 'the old tooltip outlives the new rows')
    // Clearing the search makes the system row (no tooltip) active.
    await page.fill('input[role="combobox"]', '')
    await page.keyboard.press('ArrowDown')
    await wait(TOOLTIP_WAIT_MS)
    one(await state(), 'cleared search, ArrowDown', expected[1])

    // Hover, then a key: one tooltip, the keyboard's.
    const rested = await page.evaluate(() => {
      const r = document
        .querySelectorAll('[role="listbox"][data-oms-list] [role="option"] .oms-tooltip-trigger')[1]
        .getBoundingClientRect()
      return { x: r.left + Math.min(20, r.width / 2), y: r.top + r.height / 2 }
    })
    await page.mouse.move(rested.x, rested.y)
    await wait(TOOLTIP_WAIT_MS)
    s = await state()
    if (s.count !== 1) failures.setup.push(`hover: ${s.count} tooltips, expected one`)
    const hoveredTitle = s.title
    const top = s.scrollTop
    await page.keyboard.press('ArrowDown')
    await wait(TOOLTIP_WAIT_MS)
    s = await state()
    if (s.scrollTop !== top) failures.setup.push(`hover, then a key: the list scrolled`)
    if (s.activeName === hoveredTitle) {
      failures.setup.push('hover, then a key: still on the hovered row')
    }
    one(s, 'hover, then a key')

    // Pointer resting on the hover tooltip itself, then keys: one tooltip,
    // the keyboard's. The pointer leaves the row first, so it enters it again.
    const inputBox = await page.locator('input[role="combobox"]').boundingBox()
    await page.mouse.move(inputBox.x + inputBox.width / 2, inputBox.y + inputBox.height / 2)
    await page.mouse.move(rested.x, rested.y)
    await wait(TOOLTIP_WAIT_MS)
    const boxes = await page.evaluate(tooltipBoxes)
    const tipBox = boxes.length === 1 ? boxes[0] : null
    if (!tipBox) failures.setup.push(`resting on the tooltip: ${boxes.length} hover tooltips`)
    else {
      await page.mouse.move(tipBox.x + 10, tipBox.y + 10)
      await wait(KEY_GAP_MS)
      s = await state()
      const onTip = await page.evaluate(
        ([x, y]) => !!document.elementFromPoint(x, y)?.closest('[role="tooltip"]'),
        [tipBox.x + 10, tipBox.y + 10],
      )
      if (s.count !== 1 || !onTip) {
        failures.setup.push(`resting on the tooltip: ${s.count} tooltips, pointer on it ${onTip}`)
      }
      const before = s.scrollTop
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowDown')
      await wait(TOOLTIP_WAIT_MS)
      s = await state()
      if (s.scrollTop !== before) failures.setup.push('resting on the tooltip: the list scrolled')
      one(s, 'resting on the hover tooltip, then keys')

      // Keys back to the row whose hover tooltip a key hid, with the pointer
      // waiting outside the panel: it shows for the keyboard and holds no
      // hover claim, so the pointer's return hides it, and the next hover
      // shows one tooltip.
      const outside = await page.evaluate(() => {
        const r = document.querySelector('[data-oms-root]').getBoundingClientRect()
        const x = r.right + 20 < window.innerWidth ? r.right + 10 : Math.max(2, r.left - 10)
        return { x, y: Math.max(2, r.top + 10) }
      })
      await page.mouse.move(outside.x, outside.y)
      const outsideOk = await page.evaluate(
        ([x, y]) => !document.elementFromPoint(x, y)?.closest('[data-oms-root], [role="tooltip"]'),
        [outside.x, outside.y],
      )
      if (!outsideOk) failures.setup.push('keys back: no point outside the panel')
      await page.keyboard.press('ArrowUp')
      await page.keyboard.press('ArrowUp')
      await wait(TOOLTIP_WAIT_MS)
      s = await state()
      if (s.activeName !== hoveredTitle) {
        failures.setup.push(`keys back: active "${s.activeName}", expected "${hoveredTitle}"`)
      }
      one(s, 'keys back to the row a key hid')
      await page.mouse.move(inputBox.x + inputBox.width / 2, inputBox.y + inputBox.height / 2)
      await wait(KEY_GAP_MS)
      none(await state(), 'keys back to the row a key hid, then the pointer')
      const other = await page.evaluate(() => {
        const r = document
          .querySelectorAll(
            '[role="listbox"][data-oms-list] [role="option"] .oms-tooltip-trigger',
          )[4]
          .getBoundingClientRect()
        return { x: r.left + Math.min(20, r.width / 2), y: r.top + r.height / 2 }
      })
      await page.mouse.move(other.x, other.y)
      await wait(TOOLTIP_WAIT_MS)
      s = await state()
      if (s.count !== 1) fail('then hover another row', `${s.count} tooltips, expected one`)
    }

    // Past the fold, with the pointer parked on the search input.
    await page.mouse.move(inputBox.x + inputBox.width / 2, inputBox.y + inputBox.height / 2)
    await page.keyboard.press('End')
    await wait(TOOLTIP_WAIT_MS)
    s = await state()
    if (!(s.scrollTop > top + 1000)) failures.setup.push(`End: scrollTop ${s.scrollTop}`)
    if (!s.rowInList) failures.setup.push('End: the last row is not inside the listbox')
    one(s, 'End (past the fold)', expected.at(-1))

    // A wheel over the list cancels a pending tooltip (pointer in the
    // listbox's left padding, over no row).
    const c = await listCenter(page)
    await page.mouse.move(c.x - c.width / 2 + 3, c.y)
    await page.keyboard.press('ArrowUp')
    const bottom = (await state()).scrollTop
    for (let k = 0; k < 3; k++) await page.mouse.wheel(0, -2000)
    await wait(TOOLTIP_WAIT_MS)
    s = await state()
    if (!(s.scrollTop < bottom - 1000)) {
      failures.setup.push(`wheel: scrollTop ${bottom} -> ${s.scrollTop}`)
    }
    none(s, 'wheel while pending')

    // A tooltip that appears under a parked pointer is still the keyboard's:
    // the next key hides it at once.
    await page.mouse.move(inputBox.x + inputBox.width / 2, inputBox.y + inputBox.height / 2)
    await page.keyboard.press('Home')
    await page.keyboard.press('ArrowDown')
    await wait(TOOLTIP_WAIT_MS)
    const parked = await page.evaluate(tooltipBoxes)
    const box = parked.length === 1 ? parked[0] : null
    if (!box) failures.setup.push(`under the pointer: ${parked.length} tooltips to park on`)
    else {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.keyboard.press('ArrowDown')
      await wait(TOOLTIP_WAIT_MS)
      s = await state()
      const p = await page.evaluate(
        ([x, y]) => !!document.elementFromPoint(x, y)?.closest('[role="tooltip"]'),
        [box.x + box.width / 2, box.y + box.height / 2],
      )
      if (!p) failures.setup.push('under the pointer: the tooltip is not under the pointer')
      one(s, 'under the pointer')
      await page.keyboard.press('ArrowDown')
      try {
        await page.waitForFunction(
          () => !document.querySelector('[role="tooltip"].oms-hover-content'),
          undefined,
          { timeout: 50, polling: 'raf' },
        )
      } catch {
        fail('under the pointer, ArrowDown', 'tooltip still shown 50 ms after the key')
      }
    }

    // One Escape closes the popover and the tooltip.
    await page.mouse.move(inputBox.x + inputBox.width / 2, inputBox.y + inputBox.height / 2)
    await page.keyboard.press('ArrowDown')
    await wait(TOOLTIP_WAIT_MS)
    one(await state(), 'before Escape')
    await page.keyboard.press('Escape')
    await settle(page)
    s = await state()
    if (s.open) fail('Escape', 'the popover is still open')
    if (s.count !== 0) fail('Escape', `${s.count} tooltip(s) still shown`)
  } catch (e) {
    failures.setup.push(`threw: ${e.message}`)
  } finally {
    await opened?.context.close()
  }
  if (opened?.errors.length) failures.setup.push(`page error: ${opened.errors[0]}`)
  return { n, scenario: 'keyboard-tooltip', failures }
}

/**
 * tooltip-focus: with the keyboard tooltip shown, Tab to the sort button hides
 * it, and Space there (the list re-sorts) shows none, also after the pause. With
 * it shown again, a type filter that removes the active row shows none for the
 * new first row (no system row, so that row is a model). Then ArrowDown on a
 * focused star returns focus to the input and shows one after the pause.
 */
async function runTooltipFocusCase(browser, baseUrl, n, tabKey) {
  const failures = { setup: [], tooltip: [] }
  let opened
  try {
    opened = await openList(browser, baseUrl, n, undefined, { showSystemDefault: false })
    const { page } = opened
    const state = () => page.evaluate(pageTooltipState)
    const none = async (step) => {
      const s = await state()
      if (s.count !== 0) {
        failures.tooltip.push(`${step}: ${s.count} tooltip(s) ("${s.title}"), expected none`)
      }
      if (s.describedBy) failures.tooltip.push(`${step}: the active option is still described`)
      return s
    }
    const one = async (step, problems) => {
      const s = await state()
      if (s.count !== 1 || s.title !== s.activeName || !s.beside || s.describedBy !== s.tipId) {
        problems.push(`${step}: ${s.count} tooltips ("${s.title}"), active "${s.activeName}"`)
      }
      return s
    }
    /** Highlights the fourth row from the search input and waits for its tooltip. */
    const highlight = async (step) => {
      await page.focus('input[role="combobox"]')
      await page.keyboard.press('Home')
      for (let k = 0; k < 3; k++) await page.keyboard.press('ArrowDown')
      await page.waitForTimeout(TOOLTIP_WAIT_MS)
      return one(step, failures.setup)
    }

    await highlight('ArrowDown x3')
    await page.keyboard.press(tabKey)
    await settle(page)
    const onSort = await page.evaluate(() => !!document.activeElement?.closest('.oms-sort-btn'))
    if (!onSort) failures.setup.push(`${tabKey}: focus is not on the sort button`)
    await none(tabKey)
    await page.keyboard.press('Space')
    await page.waitForTimeout(TOOLTIP_WAIT_MS)
    await none('Space on the sort button')

    // Filter by a type the active row does not have.
    const before = (await highlight('after the sort')).active
    await page.focus('.oms-typefilter-btn')
    await page.keyboard.press('Enter')
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(TOOLTIP_WAIT_MS)
    const after = (await none('a filter that removes the active row')).active
    if (!after || after === before) failures.setup.push(`filter: the active row stayed ${after}`)

    // From a star: focus returns to the input, so the tooltip shows again.
    await highlight('after the filter')
    const star = await tabIntoList(page, tabKey)
    if (!star.star) failures.setup.push(`${tabKey}: focus is not on a star`)
    await none(`${tabKey} to the star`)
    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(TOOLTIP_WAIT_MS)
    await one('ArrowDown on the star, after the pause', failures.tooltip)
  } catch (e) {
    failures.setup.push(`threw: ${e.message}`)
  } finally {
    await opened?.context.close()
  }
  if (opened?.errors.length) failures.setup.push(`page error: ${opened.errors[0]}`)
  return { n, scenario: 'tooltip-focus', failures }
}

/** Delay until the first repeat: longer than the tooltip's own 500 ms pause. */
const FIRST_REPEAT_MS = 700

/**
 * held-key: ArrowDown held with a first repeat after 700 ms, then 20 repeats.
 * A MutationObserver sees every tooltip, however short: none while the key is
 * down, then one for the active row after the release.
 */
async function runHeldKeyCase(browser, baseUrl, n) {
  const failures = { setup: [], tooltip: [] }
  let opened
  try {
    opened = await openList(browser, baseUrl, n)
    const { page } = opened
    await page.focus('input[role="combobox"]')
    await page.evaluate(() => {
      window.__tips = 0
      window.__repeats = 0
      document.addEventListener('keydown', (e) => (window.__repeats += +e.repeat), true)
      new MutationObserver((records) => {
        for (const r of records) {
          for (const node of r.addedNodes) window.__tips += +!!node.matches?.('[role="tooltip"]')
        }
      }).observe(document.body, { childList: true, subtree: true })
    })
    await page.keyboard.down('ArrowDown')
    await page.waitForTimeout(FIRST_REPEAT_MS)
    for (let k = 0; k < 20; k++) {
      await page.keyboard.down('ArrowDown')
      await page.waitForTimeout(33)
    }
    const held = await page.evaluate(() => [window.__tips, window.__repeats])
    await page.keyboard.up('ArrowDown')
    if (held[1] !== 20) failures.setup.push(`${held[1]} key repeats, expected 20`)
    if (held[0] !== 0) failures.tooltip.push(`${held[0]} tooltip(s) shown while the key was down`)
    await page.waitForTimeout(TOOLTIP_WAIT_MS)
    const s = await page.evaluate(pageTooltipState)
    if (s.count !== 1 || s.title !== s.activeName || !s.beside) {
      failures.tooltip.push(`release: ${s.count} tooltips ("${s.title}"), active "${s.activeName}"`)
    }
  } catch (e) {
    failures.setup.push(`threw: ${e.message}`)
  } finally {
    await opened?.context.close()
  }
  if (opened?.errors.length) failures.setup.push(`page error: ${opened.errors[0]}`)
  return { n, scenario: 'held-key', failures }
}

// ---- Option names (MIGRATION.md#option-names) ------------------------------------

/** Hand-written models (the selector's normalized shape), passed as `props.models`. */
const NAME_SPECIMENS = [
  {
    id: 'rich',
    name: 'Rich Model',
    type: 'text',
    provider: 'anthropic',
    created: 1700000000,
    is_favorite: false,
    context_length: 200000,
    capabilities: { supportsVision: true, optimizedForCode: true },
    pricing: { prompt: 0.0000025, completion: 0.00001 },
  },
  {
    id: 'flux',
    name: 'Flux Pro',
    type: 'image',
    provider: 'bfl',
    created: 1700000000,
    is_favorite: false,
    pricing: { generation: 0.04 },
  },
  {
    id: 'old',
    name: 'Deprecated Model',
    type: 'text',
    provider: 'acme',
    created: 1700000000,
    is_favorite: false,
    context_length: 32000,
    deprecation: { date: '2020-01-01' },
    pricing: { prompt: 0.0000025, completion: 0.00001 },
  },
  {
    id: 'bare',
    name: 'Bare Model',
    type: 'text',
    provider: '',
    created: 1700000000,
    is_favorite: false,
    pricing: { prompt: 0.0000025, completion: 0.00001 },
  },
]

/** Chromium's native names for the specimens (CDP `Accessibility.getFullAXTree`). */
const PINNED_NAMES = [
  'Rich Model, current, anthropic, 200k, Vision, Code',
  // The type badge's CSS (text-transform: uppercase) reaches the native name.
  'Flux Pro, IMAGE, bfl, $0.04',
  'Deprecated Model, Deprecated, acme, 32k',
  'Bare Model',
]
/** Chromium's native description of Rich Model's option while its keyboard tooltip shows. */
const PINNED_DESCRIPTION =
  'Vision, Code, 200k Context, anthropic, Input: $2.50 / 1M, Output: $10.00 / 1M'
/** The pause after the last key before the description is read. */
const DESCRIPTION_PAUSE_MS = 600

/** A host page rule that sizes every span inside it (the popover and tooltip portal to `body`). */
const HOST_SPAN_CSS = '.host span { font-size: 16px !important }'

/** Rendered `.oms-sep` elements, and those with a non-zero box (as "WxH \"text\""). */
function pageVisibleSeparators() {
  const seps = [...document.querySelectorAll('.oms-sep')].filter((el) => el.checkVisibility())
  const visible = seps
    .map((el) => [el.getBoundingClientRect(), el.textContent])
    .filter(([r]) => r.width > 0 || r.height > 0)
    .map(([r, t]) => `${r.width}x${r.height} "${t}"`)
  return { rendered: seps.length, visible }
}

/** Options in Chromium's native accessibility tree: name and description. */
async function nativeOptions(page) {
  const cdp = await page.context().newCDPSession(page)
  try {
    const { nodes } = await cdp.send('Accessibility.getFullAXTree')
    return nodes
      .filter((n) => n.role?.value === 'option')
      .map((n) => ({ name: n.name?.value ?? '', description: n.description?.value ?? '' }))
  } finally {
    await cdp.detach()
  }
}

/**
 * option-names, once per engine: the specimens, mounted with `value` on Rich
 * Model. Every part of every label and of the keyboard tooltip is separated,
 * and no name reads " ,". On Chromium, the native names are `PINNED_NAMES`,
 * and after arrowing to Rich Model and a 600 ms pause its option's native
 * description is `PINNED_DESCRIPTION` (the tooltip, without the model name).
 */
async function runNamesCase(browser, baseUrl, browserName) {
  const failures = { setup: [], names: [] }
  let opened
  try {
    opened = await openList(browser, baseUrl, 300, async () => {}, {
      models: NAME_SPECIMENS,
      value: 'rich',
    })
    const { page } = opened
    const names = await snapshotNames(page)
    for (const n of names.filter((n) => n.includes(' ,'))) {
      failures.names.push(`name reads " ,": "${n}"`)
    }
    for (const p of await page.evaluate(pageUnseparated, '[role="option"] [id$="-l"]')) {
      failures.names.push(`label: ${p}`)
    }
    if (browserName === 'chromium') {
      const native = (await nativeOptions(page)).map((o) => o.name)
      for (const pin of PINNED_NAMES) {
        if (!native.includes(pin)) {
          failures.names.push(`no native name "${pin}" (names: ${JSON.stringify(native)})`)
        }
      }
    }

    // Arrow to Rich Model, then pause: its keyboard tooltip describes it.
    await page.focus('input[role="combobox"]')
    await page.keyboard.press('Home')
    const active = () =>
      page.evaluate(() => {
        const input = document.querySelector('input[role="combobox"]')
        const id = input?.getAttribute('aria-activedescendant')
        return id ? document.getElementById(id)?.getAttribute('data-oms-value') : null
      })
    for (let k = 0; k < NAME_SPECIMENS.length + 1 && (await active()) !== 'rich'; k++) {
      await page.keyboard.press('ArrowDown')
    }
    if ((await active()) !== 'rich') failures.setup.push(`active ${await active()}, not rich`)
    await page.waitForTimeout(DESCRIPTION_PAUSE_MS)
    const tips = await page.locator('[role="tooltip"].oms-hover-content').count()
    if (tips !== 1) failures.setup.push(`${tips} tooltips after the pause, expected one`)
    for (const p of await page.evaluate(pageUnseparated, '[role="tooltip"].oms-hover-content')) {
      failures.names.push(`tooltip: ${p}`)
    }
    if (browserName === 'chromium') {
      const rich = (await nativeOptions(page)).find((o) => o.name.startsWith('Rich Model'))
      if (rich?.description !== PINNED_DESCRIPTION) {
        failures.names.push(
          `native description ${JSON.stringify(rich?.description)}, expected "${PINNED_DESCRIPTION}"`,
        )
      }
    }

    // A host rule that sizes every span (higher specificity, !important) must
    // not show the separators: each rendered one stays zero-size.
    await page.addStyleTag({ content: HOST_SPAN_CSS })
    await page.evaluate(() => document.body.classList.add('host'))
    await settle(page)
    const shown = await page.evaluate(pageVisibleSeparators)
    if (shown.rendered === 0) failures.setup.push('host rule: no separator rendered to measure')
    for (const box of shown.visible) failures.names.push(`host rule shows a separator: ${box}`)
  } catch (e) {
    failures.setup.push(`threw: ${e.message}`)
  } finally {
    await opened?.context.close()
  }
  if (opened?.errors.length) failures.setup.push(`page error: ${opened.errors[0]}`)
  return { n: NAME_SPECIMENS.length, scenario: 'option-names', failures }
}

// ---- Report -----------------------------------------------------------------

const cell = (problems) => (!problems ? '-' : problems.length ? 'FAIL' : 'PASS')
const columns = [
  ['n', (r) => String(r.n)],
  ['case', (r) => r.scenario],
  ['setup', (r) => cell(r.failures.setup)],
  ['End', (r) => cell(r.failures.end)],
  ['Home', (r) => cell(r.failures.home)],
  ['End again', (r) => cell(r.failures.end2)],
  [`ArrowUp x${ARROW_UPS}`, (r) => cell(r.failures.up)],
  ['open on value', (r) => cell(r.failures.value)],
  ['Tab', (r) => cell(r.failures.tab)],
  ['filter menu', (r) => cell(r.failures.menu)],
  ['tooltip', (r) => cell(r.failures.tooltip)],
  ['names', (r) => cell(r.failures.names)],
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
  const tabKey = args.browser === 'webkit' ? 'Alt+Tab' : 'Tab'
  if (args.ns.includes(TAB_N)) {
    for (const scenario of [
      'tab-entry',
      'tab-entry-wheel',
      'star-keys',
      'sort-tab',
      'star-click',
    ]) {
      results.push(await runTabCase(browser, baseUrl, scenario, tabKey))
    }
    results.push(await runStarTapCase(browser, baseUrl, args.browser))
  }
  if (args.ns.includes(LOADING_N)) results.push(await runLoadingCase(browser, baseUrl))
  results.push(await runFilterMenuCase(browser, baseUrl, Math.min(...args.ns), tabKey))
  results.push(await runKeyboardTooltipCase(browser, baseUrl, Math.min(...args.ns)))
  results.push(await runTooltipFocusCase(browser, baseUrl, Math.min(...args.ns), tabKey))
  results.push(await runHeldKeyCase(browser, baseUrl, Math.min(...args.ns)))
  results.push(await runNamesCase(browser, baseUrl, args.browser))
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
