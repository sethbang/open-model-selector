// Count gate for perf results. Pure: no I/O, so it is unit-tested with
// `node --test perf/runner/gate.test.mjs`.
//
// Only deterministic counts are gated. Timings (`*Ms`) go into the markdown
// table and never fail a run, whatever budgets.json contains.

/** Metrics that may be gated. Anything else is reported only. */
export const COUNT_METRICS = ['commits', 'rowRenders', 'mountedRows', 'domNodes']

/**
 * Counts shown next to the gated ones but never gated. `matchedRows` follows the
 * filter's semantics, so a change there is a behaviour change, not a cost.
 */
export const INFO_METRICS = ['matchedRows']

/** A count this far under budget prompts a re-baseline, so improvements get locked in. */
export const RATCHET = 0.15

/**
 * Flat DOM: `open@3000` may mount at most this many times the DOM nodes of
 * `open@300`. Above 100 matches the list renders a window, so its DOM must not
 * grow with n. Needs no budget and applies on every React major.
 */
export const FLAT_DOM_RATIO = 1.5

const REBASELINE = 'npm run perf:baseline'

/**
 * Budget key for a run: `<scenario>[.<harness variant>][.<data variant>]@<n>`,
 * leaving out the default `full` of each. For example `open@1000`,
 * `open.noTooltip@300`, `typeDesc.nodesc@1000`.
 */
export function scenarioKey({ scenario, variant = 'full', data = 'full', n }) {
  let key = scenario
  if (variant !== 'full') key += `.${variant}`
  if (data !== 'full') key += `.${data}`
  return `${key}@${n}`
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

const reactMajor = (version) => Number(String(version ?? '').split('.')[0])

/** Groups runs by scenario key: Map<key, Record<metric, number[]>>, in first-seen order. */
function groupRuns(runs) {
  const groups = new Map()
  for (const run of runs) {
    const key = scenarioKey(run)
    if (!groups.has(key)) groups.set(key, {})
    const g = groups.get(key)
    for (const [name, value] of Object.entries(run.metrics)) {
      if (typeof value !== 'number') continue
      ;(g[name] ??= []).push(value)
    }
  }
  return groups
}

/**
 * Budgets from a guard result: the median of each count metric per scenario
 * key. Counts are deterministic, so the median is the value every run saw
 * unless one run was disturbed.
 */
export function buildBudgets(result) {
  if (reactMajor(result.env.react) !== 19) {
    throw new Error(
      `budgets are recorded on React 19 only; these results are from React ${result.env.react}`,
    )
  }
  const react19 = {}
  for (const [key, metrics] of groupRuns(result.runs)) {
    const entry = {}
    for (const name of COUNT_METRICS) {
      if (metrics[name]) entry[name] = median(metrics[name])
    }
    if (Object.keys(entry).length) react19[key] = entry
  }
  return { datasetSha: result.env.datasetSha, react19 }
}

const fmtMs = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  return `${median(s).toFixed(1)} (${s[0].toFixed(1)}..${s.at(-1).toFixed(1)})`
}

/**
 * Compares a guard result with budgets.
 *
 * - A count over budget fails, naming `<scenario key>.<metric>`.
 * - Missing budget data fails: a measured scenario or count with no budget, a
 *   budgeted count that was not measured, or a budgeted scenario that did not
 *   run at a size that was run.
 * - A count more than 15% under budget gives a notice to re-baseline.
 * - A datasetSha mismatch gives the single failure `re-baseline required`.
 * - `reportOnly` turns every failure into a notice.
 * - Results from a React major other than 19 are reported, not gated.
 *
 * @returns {{ failures: string[], notices: string[], markdown: string }}
 */
export function gate(result, budgets, { reportOnly }) {
  const failures = []
  const notices = []
  const groups = groupRuns(result.runs)
  const table = budgets.react19 ?? {}

  const major = reactMajor(result.env.react)
  const shaMatches = result.env.datasetSha === budgets.datasetSha
  const gated = major === 19 && shaMatches

  if (major !== 19) {
    notices.push(
      `count budgets cover React 19 only; React ${result.env.react} results are reported, not gated`,
    )
  } else if (!shaMatches) {
    failures.push('re-baseline required')
  }

  const countRows = []
  const msRows = []
  for (const [key, metrics] of groups) {
    const budget = table[key]
    if (gated && !budget) {
      failures.push(`${key}: no budget recorded; run \`${REBASELINE}\` to add one`)
    }
    for (const name of COUNT_METRICS) {
      const values = metrics[name]
      const limit = budget?.[name]
      if (!values) {
        if (limit !== undefined) {
          if (gated) failures.push(`${key}.${name}: not measured, but budgeted at ${limit}`)
          countRows.push(`| ${key} | ${name} | – | ${limit} | not measured |`)
        }
        continue
      }
      const value = Math.max(...values)
      let status = 'no budget'
      if (budget && limit === undefined && gated) {
        failures.push(`${key}.${name}: no budget recorded; run \`${REBASELINE}\` to add one`)
      }
      if (limit !== undefined) {
        status = 'ok'
        if (value > limit) {
          status = 'over'
          if (gated) failures.push(`${key}.${name}: ${value} > budget ${limit}`)
        } else if (value < limit * (1 - RATCHET)) {
          status = 'under'
          if (gated) {
            const pct = (((limit - value) / limit) * 100).toFixed(0)
            notices.push(
              `${key}.${name}: ${value} is ${pct}% under budget ${limit}; lock it in with \`${REBASELINE}\``,
            )
          }
        }
      }
      const spread = new Set(values).size > 1 ? ` (varies ${Math.min(...values)}..${value})` : ''
      countRows.push(`| ${key} | ${name} | ${value}${spread} | ${limit ?? '–'} | ${status} |`)
    }
    for (const name of INFO_METRICS) {
      const values = metrics[name]
      if (values) countRows.push(`| ${key} | ${name} | ${Math.max(...values)} | – | info |`)
    }
    for (const [name, values] of Object.entries(metrics)) {
      if (!name.endsWith('Ms')) continue
      msRows.push(`| ${key} | ${name} | ${fmtMs(values)} |`)
    }
  }

  // A budgeted scenario that did not run is a failure, but only for the sizes
  // that were run, so a local `--n 300` run is not held to the n = 3000 budgets.
  const measuredNs = new Set(result.runs.map((r) => r.n))
  for (const [key, entry] of Object.entries(table)) {
    const n = Number(key.slice(key.lastIndexOf('@') + 1))
    if (groups.has(key) || !measuredNs.has(n)) continue
    if (gated) failures.push(`${key}: budgeted but not measured`)
    for (const [name, limit] of Object.entries(entry)) {
      if (COUNT_METRICS.includes(name)) {
        countRows.push(`| ${key} | ${name} | – | ${limit} | not measured |`)
      }
    }
  }

  const small = groups.get('open@300')?.domNodes
  const large = groups.get('open@3000')?.domNodes
  if (small && large && Math.max(...large) > FLAT_DOM_RATIO * Math.max(...small)) {
    failures.push(
      `open@3000.domNodes: ${Math.max(...large)} > ${FLAT_DOM_RATIO} × open@300 (${Math.max(...small)})`,
    )
  }

  const finalFailures = reportOnly ? [] : failures
  const finalNotices = reportOnly
    ? [...failures.map((f) => `report-only: ${f}`), ...notices]
    : notices

  const env = result.env
  const lines = [
    '## Perf guard',
    '',
    `React ${env.react ?? '?'} · Chromium ${env.chromium ?? '?'} · Node ${env.node ?? '?'} · ` +
      `throttle ${env.throttle ?? '?'}× · dataset \`${String(env.datasetSha ?? '?').slice(0, 12)}\` ` +
      `(budgets \`${String(budgets.datasetSha ?? '?').slice(0, 12)}\`)`,
    '',
    `Count gates: **${reportOnly ? 'report-only' : 'enforced'}**. Timings are reported, never gated.`,
    '',
  ]
  if (finalFailures.length) {
    lines.push('### Failures', '', ...finalFailures.map((f) => `- ${f}`), '')
  }
  if (finalNotices.length) {
    lines.push('### Notices', '', ...finalNotices.map((f) => `- ${f}`), '')
  }
  lines.push(
    '### Counts',
    '',
    '| Scenario | Metric | Value | Budget | Status |',
    '| --- | --- | --- | --- | --- |',
    ...countRows,
    '',
    '### Timings (median, min..max; report only)',
    '',
    '| Scenario | Metric | ms |',
    '| --- | --- | --- |',
    ...msRows,
    '',
  )

  return { failures: finalFailures, notices: finalNotices, markdown: lines.join('\n') }
}
