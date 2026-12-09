// Bundle-size budget for the published files.
//
//   node scripts/check-size.cjs            check dist/ against perf/size-budget.json
//   node scripts/check-size.cjs --update   rewrite perf/size-budget.json from dist/
//
// Measures every dist/*.{js,cjs,css} file gzipped (level 9) and brotli-compressed
// (quality 11). Exits 1 when a file is over budget + max(3%, 512 B) in either
// encoding, when a file has no budget entry (or a budgeted file is missing),
// or when dist/utils.js or dist/utils.cjs imports React or carries a "use client"
// directive: `open-model-selector/utils` must stay safe to import from a React
// Server Component.
//
// A budget entry may also carry `minGzipCap`: a hard cap, with no slack, on the
// minified gzip size of that file (see min-gzip.cjs). It is a human decision, so
// --update keeps the existing cap and never raises it.
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const { minGzipSize, capFailure } = require('./min-gzip.cjs')

const root = path.resolve(__dirname, '..')
const dist = path.join(root, 'dist')
const budgetFile = path.join(root, 'perf/size-budget.json')
const update = process.argv.includes('--update')

const SLACK_RATIO = 0.03
const SLACK_MIN_BYTES = 512
// Static (`from "react"`), side-effect (`import "react"`), dynamic
// (`import("react")`) and CommonJS (`require("react")`) imports, with optional
// spaces so minified output is caught too. Also matches react-dom and friends.
const REACT_IMPORT =
  /from\s*["']react|\bimport\s*["']react|\bimport\(\s*["']react|require\(\s*["']react/
// A "use client" directive (either quote style) as a statement: at the start of
// the file or of a line, after optional whitespace, with an optional semicolon.
const USE_CLIENT = /(^|\n)\s*["']use client["']\s*;?/
// Only the utils entry files are inspected. tsup emits no shared chunks for
// them today; if splitting starts producing chunk files, inspect those too.
const RSC_SAFE = ['utils.js', 'utils.cjs']

if (!fs.existsSync(dist)) {
  console.error('dist/ is missing; run `npm run build` first')
  process.exit(1)
}

const files = fs
  .readdirSync(dist)
  .filter((f) => /\.(js|cjs|css)$/.test(f))
  .sort()

const sizes = {}
for (const f of files) {
  const buf = fs.readFileSync(path.join(dist, f))
  sizes[f] = {
    raw: buf.length,
    gzip: zlib.gzipSync(buf, { level: 9 }).length,
    brotli: zlib.brotliCompressSync(buf, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
    }).length,
  }
}

const failures = []
const capped = {}
for (const f of RSC_SAFE) {
  const file = path.join(dist, f)
  if (fs.existsSync(file) && REACT_IMPORT.test(fs.readFileSync(file, 'utf8'))) {
    failures.push(`dist/${f} imports react; the utils entry must stay free of React`)
  }
  if (fs.existsSync(file) && USE_CLIENT.test(fs.readFileSync(file, 'utf8'))) {
    failures.push(
      `dist/${f} contains a "use client" directive; the utils entry must stay usable from Server Components`,
    )
  }
}

const allowance = (budget) => budget + Math.max(Math.ceil(budget * SLACK_RATIO), SLACK_MIN_BYTES)

if (update) {
  fs.mkdirSync(path.dirname(budgetFile), { recursive: true })
  const previous = fs.existsSync(budgetFile) ? JSON.parse(fs.readFileSync(budgetFile, 'utf8')) : {}
  const out = {}
  for (const f of files) {
    out[f] = { gzip: sizes[f].gzip, brotli: sizes[f].brotli }
    // Keep the human-set cap fields as they are.
    for (const key of ['minGzipCap', 'minGzipCapNote']) {
      if (previous[f]?.[key] !== undefined) out[f][key] = previous[f][key]
    }
  }
  fs.writeFileSync(budgetFile, JSON.stringify(out, null, 2) + '\n')
  console.log(`wrote ${path.relative(process.cwd(), budgetFile)}`)
} else {
  if (!fs.existsSync(budgetFile)) {
    console.error(`${path.relative(root, budgetFile)} is missing; run with --update`)
    process.exit(1)
  }
  const budget = JSON.parse(fs.readFileSync(budgetFile, 'utf8'))
  for (const f of files) {
    if (!budget[f]) {
      failures.push(`dist/${f} has no size budget; run \`npm run perf:size -- --update\``)
      continue
    }
    for (const enc of ['gzip', 'brotli']) {
      const limit = allowance(budget[f][enc])
      if (sizes[f][enc] > limit) {
        failures.push(
          `dist/${f} ${enc} ${sizes[f][enc]} B > ${limit} B (budget ${budget[f][enc]} B + slack)`,
        )
      }
    }
  }
  for (const f of files) {
    const cap = budget[f]?.minGzipCap
    if (cap === undefined) continue
    capped[f] = { measured: minGzipSize(fs.readFileSync(path.join(dist, f), 'utf8')), cap }
    const failure = capFailure(f, capped[f].measured, cap)
    if (failure) failures.push(failure)
  }
  for (const f of Object.keys(budget)) {
    if (!sizes[f]) failures.push(`dist/${f} is in the size budget but was not built`)
  }
}

const pad = (s, w) => String(s).padStart(w)
console.log(`${'file'.padEnd(12)} ${pad('raw', 8)} ${pad('gzip', 8)} ${pad('brotli', 8)}`)
for (const f of files) {
  const s = sizes[f]
  console.log(`${f.padEnd(12)} ${pad(s.raw, 8)} ${pad(s.gzip, 8)} ${pad(s.brotli, 8)}`)
}

for (const [f, { measured, cap }] of Object.entries(capped)) {
  console.log(`\n${f} minified gzip ${measured} B (cap ${cap} B)`)
}

if (failures.length) {
  console.error(`\n${failures.length} size check(s) failed:`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exitCode = 1
} else if (!update) {
  console.log('\nall files within budget')
}
