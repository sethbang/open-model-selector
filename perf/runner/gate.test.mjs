// Unit tests for the count gate. Run with `node --test perf/runner/gate.test.mjs`.
// Not picked up by Vitest (its projects only include src/** and scripts/**).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildBudgets, gate, scenarioKey } from './gate.mjs'

const SHA = 'abc123'

/** Five identical guard iterations of first open at n = 1000, plus timings that vary. */
function result({
  rowRenders = 1000,
  commits = 6,
  openMs = 120,
  sha = SHA,
  react = '19.3.1',
} = {}) {
  const runs = []
  for (let iteration = 0; iteration < 5; iteration++) {
    runs.push({
      scenario: 'open',
      n: 1000,
      variant: 'full',
      iteration,
      metrics: {
        openMs: openMs + iteration,
        readyMs: openMs + 50 + iteration,
        actualMs: 40 + iteration,
        commits,
        rowRenders,
        mountedRows: 1000,
        domNodes: 14344,
      },
    })
  }
  return { env: { react, datasetSha: sha }, runs }
}

const budgets = {
  datasetSha: SHA,
  react19: {
    'open@1000': { commits: 6, rowRenders: 1000, mountedRows: 1000, domNodes: 14344 },
  },
}

test('scenarioKey encodes scenario, harness variant, data variant and n', () => {
  assert.equal(scenarioKey({ scenario: 'open', variant: 'full', n: 300 }), 'open@300')
  assert.equal(
    scenarioKey({ scenario: 'open', variant: 'noTooltip', n: 300 }),
    'open.noTooltip@300',
  )
  assert.equal(
    scenarioKey({ scenario: 'typeDesc', variant: 'full', data: 'nodesc', n: 1000 }),
    'typeDesc.nodesc@1000',
  )
  assert.equal(
    scenarioKey({ scenario: 'typeDesc', variant: 'full', data: 'full', n: 1000 }),
    'typeDesc@1000',
  )
})

test('counts within budget pass with no failures or notices', () => {
  const out = gate(result(), budgets, { reportOnly: false })
  assert.deepEqual(out.failures, [])
  assert.deepEqual(out.notices, [])
})

test('a count over its budget gives exactly one failure naming scenario.metric', () => {
  const out = gate(result({ rowRenders: 1001 }), budgets, { reportOnly: false })
  assert.equal(out.failures.length, 1)
  assert.match(out.failures[0], /open@1000\.rowRenders/)
  assert.match(out.failures[0], /1001/)
})

test('a count more than 15% under its budget gives a notice with the re-baseline command', () => {
  const out = gate(result({ rowRenders: 800 }), budgets, { reportOnly: false })
  assert.deepEqual(out.failures, [])
  assert.equal(out.notices.length, 1)
  assert.match(out.notices[0], /open@1000\.rowRenders/)
  assert.match(out.notices[0], /npm run perf:baseline/)
})

test('a count at most 15% under its budget gives no notice', () => {
  const out = gate(result({ rowRenders: 850 }), budgets, { reportOnly: false })
  assert.deepEqual(out.failures, [])
  assert.deepEqual(out.notices, [])
})

test('reportOnly turns every failure into a notice', () => {
  const out = gate(result({ rowRenders: 1001, commits: 9 }), budgets, { reportOnly: true })
  assert.deepEqual(out.failures, [])
  assert.equal(out.notices.length, 2)
  assert.ok(out.notices.some((n) => n.includes('open@1000.rowRenders')))
  assert.ok(out.notices.some((n) => n.includes('open@1000.commits')))
})

test('a datasetSha mismatch gives the single failure "re-baseline required"', () => {
  const out = gate(result({ rowRenders: 5000, sha: 'other' }), budgets, { reportOnly: false })
  assert.deepEqual(out.failures, ['re-baseline required'])
})

test('a datasetSha mismatch in reportOnly mode is a notice', () => {
  const out = gate(result({ sha: 'other' }), budgets, { reportOnly: true })
  assert.deepEqual(out.failures, [])
  assert.ok(out.notices.some((n) => n.includes('re-baseline required')))
})

test('ms metrics never produce a failure, even with an ms budget present', () => {
  const withMs = {
    ...budgets,
    react19: { 'open@1000': { ...budgets.react19['open@1000'], openMs: 1, actualMs: 1 } },
  }
  const out = gate(result({ openMs: 5000 }), withMs, { reportOnly: false })
  assert.deepEqual(out.failures, [])
})

test('ms values appear in the markdown', () => {
  const out = gate(result({ openMs: 120 }), budgets, { reportOnly: false })
  assert.match(out.markdown, /openMs/)
  assert.match(out.markdown, /122\.0/) // median of 120..124
})

test('the markdown always shows the count table, even on a datasetSha mismatch', () => {
  const out = gate(result({ sha: 'other' }), budgets, { reportOnly: false })
  assert.match(out.markdown, /re-baseline required/)
  assert.match(out.markdown, /open@1000/)
  assert.match(out.markdown, /rowRenders/)
})

test('a count that differs between iterations is compared at its maximum', () => {
  const r = result()
  r.runs[3].metrics.rowRenders = 1002
  const out = gate(r, budgets, { reportOnly: false })
  assert.equal(out.failures.length, 1)
  assert.match(out.failures[0], /open@1000\.rowRenders: 1002/)
})

test('a measured scenario with no budget fails when enforced', () => {
  const out = gate(result(), { datasetSha: SHA, react19: {} }, { reportOnly: false })
  assert.equal(out.failures.length, 1)
  assert.match(out.failures[0], /open@1000: no budget/)
})

test('a measured scenario with no budget is a notice in reportOnly mode', () => {
  const out = gate(result(), { datasetSha: SHA, react19: {} }, { reportOnly: true })
  assert.deepEqual(out.failures, [])
  assert.ok(out.notices.some((n) => n.includes('open@1000') && n.includes('no budget')))
})

const withMissingMetric = (r) => {
  for (const run of r.runs) delete run.metrics.domNodes
  return r
}

test('a budgeted metric missing from the results fails when enforced', () => {
  const out = gate(withMissingMetric(result()), budgets, { reportOnly: false })
  assert.equal(out.failures.length, 1)
  assert.match(out.failures[0], /open@1000\.domNodes: not measured/)
})

test('a budgeted metric missing from the results is a notice in reportOnly mode', () => {
  const out = gate(withMissingMetric(result()), budgets, { reportOnly: true })
  assert.deepEqual(out.failures, [])
  assert.ok(out.notices.some((n) => n.includes('open@1000.domNodes: not measured')))
})

const withUnmeasured = {
  ...budgets,
  react19: {
    ...budgets.react19,
    'typeShort@1000': { commits: 5 },
    'open@3000': { commits: 6 },
  },
}

test('a budgeted scenario that was not measured fails when its n was measured', () => {
  const out = gate(result(), withUnmeasured, { reportOnly: false })
  assert.equal(out.failures.length, 1)
  assert.match(out.failures[0], /typeShort@1000: budgeted but not measured/)
})

test('a budgeted scenario that was not measured is a notice in reportOnly mode', () => {
  const out = gate(result(), withUnmeasured, { reportOnly: true })
  assert.deepEqual(out.failures, [])
  assert.ok(out.notices.some((n) => n.includes('typeShort@1000: budgeted but not measured')))
})

test('budgets for sizes that were not run (an --n subset) are ignored', () => {
  const out = gate(result(), withUnmeasured, { reportOnly: false })
  assert.ok(!out.failures.some((f) => f.includes('open@3000')))
  assert.ok(!out.notices.some((n) => n.includes('open@3000')))
})

test('results from another React major are not gated', () => {
  const out = gate(result({ rowRenders: 5000, react: '18.3.1' }), budgets, { reportOnly: false })
  assert.deepEqual(out.failures, [])
  assert.ok(out.notices.some((n) => n.includes('React 19')))
})

test('buildBudgets records the median of each count per scenario and the datasetSha', () => {
  const r = result()
  r.runs[0].metrics.commits = 7
  r.runs[1].metrics.commits = 7
  const b = buildBudgets(r)
  assert.equal(b.datasetSha, SHA)
  assert.deepEqual(b.react19['open@1000'], {
    commits: 6,
    rowRenders: 1000,
    mountedRows: 1000,
    domNodes: 14344,
  })
  assert.equal(b.react19['open@1000'].openMs, undefined)
})

test('buildBudgets refuses results from another React major', () => {
  assert.throws(() => buildBudgets(result({ react: '18.3.1' })), /React 19/)
})
