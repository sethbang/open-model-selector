#!/usr/bin/env node
// Writes the perf datasets from the committed provider dataset
// (test-fixtures/dataset/*.json):
//
//   perf/results/data-<n>.json         n = 300, 1000, 3000
//   perf/results/data-<n>-nodesc.json  the same rows with `description` removed
//
// Rows stay raw (provider shape). The harness page normalizes them with
// defaultModelNormalizer, so the datasetSha depends only on the fixtures and
// this script, not on normalizer changes.
//
// - Rows are deduped by id, in sorted file order, then shuffled with
//   mulberry32 (seed 42) so every size gets a real mix of providers and types.
// - Sizes past the deduped count cycle the shuffled list, with `~k` appended to
//   `id` and ` #k` to `name` (when the row has one) on the k-th repeat.
// - Deprecation dates are clamped to 1999 (already past when captured) or 2101
//   (still ahead when captured), so past/future status never flips with the clock.
//
// Prints the datasetSha (sha1 over every written file, in a fixed order).
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../..')
const fixturesDir = path.join(repoRoot, 'test-fixtures/dataset')
export const DATA_DIR = path.join(repoRoot, 'perf/results')
export const DATA_SIZES = [300, 1000, 3000]
export const DATA_VARIANTS = ['full', 'nodesc']

const SEED = 42
const PAST_DATE = '1999-01-01T00:00:00.000Z'
const FUTURE_DATE = '2101-01-01T00:00:00.000Z'

export const dataFileName = (n, data = 'full') =>
  data === 'full' ? `data-${n}.json` : `data-${n}-${data}.json`

/** Every generated file name, in the order the sha covers them. */
export const dataFileNames = () =>
  DATA_SIZES.flatMap((n) => DATA_VARIANTS.map((d) => dataFileName(n, d)))

/** sha1 over the generated files (name, then bytes), in `dataFileNames()` order. */
export function datasetSha(dir = DATA_DIR) {
  const hash = createHash('sha1')
  for (const name of dataFileNames()) {
    hash.update(name)
    hash.update(readFileSync(path.join(dir, name)))
  }
  return hash.digest('hex')
}

/** mulberry32: small, fast, seedable 32-bit PRNG. Returns floats in [0, 1). */
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const byCodeUnit = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/** Clamps a deprecation date relative to the capture time of its file. */
function clampDeprecation(dep, capturedAt) {
  if (!dep || typeof dep !== 'object' || typeof dep.date !== 'string') return dep
  const past = Date.parse(dep.date) <= Date.parse(capturedAt)
  const date = past ? PAST_DATE : FUTURE_DATE
  const out = { ...dep, date }
  if ('removesAt' in out) out.removesAt = date
  return out
}

/** Clamps a top-level date with the same rule: a string to PAST_DATE or FUTURE_DATE, an
 *  epoch-ms number to their ms values. Anything else (null, empty) passes through. */
function clampDateField(v, capturedAt) {
  const cutoff = Date.parse(capturedAt)
  if (typeof v === 'string' && v) return Date.parse(v) <= cutoff ? PAST_DATE : FUTURE_DATE
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
    return Date.parse(v <= cutoff ? PAST_DATE : FUTURE_DATE)
  }
  return v
}

// OpenAI's shutdown_date, OpenRouter's expiration_date and Vercel's deprecated_at (epoch ms).
const DATE_FIELDS = ['shutdown_date', 'expiration_date', 'deprecated_at']

function loadBaseRows() {
  const seen = new Set()
  const rows = []
  const files = readdirSync(fixturesDir)
    .filter((f) => f.endsWith('.json'))
    .sort(byCodeUnit)
  for (const file of files) {
    const { capturedAt, data } = JSON.parse(readFileSync(path.join(fixturesDir, file), 'utf8'))
    if (!capturedAt || Number.isNaN(Date.parse(capturedAt))) {
      throw new Error(`${file}: missing or invalid capturedAt`)
    }
    for (const raw of data) {
      const id = raw.id || raw.model_id
      if (typeof id !== 'string' || !id || seen.has(id)) continue
      seen.add(id)
      const row = { ...raw }
      if (row.deprecation) row.deprecation = clampDeprecation(row.deprecation, capturedAt)
      for (const field of DATE_FIELDS) {
        if (field in row) row[field] = clampDateField(row[field], capturedAt)
      }
      if (row.model_spec?.deprecation) {
        row.model_spec = {
          ...row.model_spec,
          deprecation: clampDeprecation(row.model_spec.deprecation, capturedAt),
        }
      }
      rows.push(row)
    }
  }
  return rows
}

function shuffle(rows, rand) {
  const out = [...rows]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function cycle(rows, n) {
  const out = []
  for (let i = 0; i < n; i++) {
    const base = rows[i % rows.length]
    const k = Math.floor(i / rows.length)
    if (k === 0) {
      out.push(base)
      continue
    }
    const row = { ...base }
    if (row.id) row.id = `${row.id}~${k}`
    else row.model_id = `${row.model_id}~${k}`
    if (typeof row.name === 'string' && row.name) row.name = `${row.name} #${k}`
    if (typeof row.model_spec?.name === 'string' && row.model_spec.name) {
      row.model_spec = { ...row.model_spec, name: `${row.model_spec.name} #${k}` }
    }
    out.push(row)
  }
  return out
}

function withoutDescription(row) {
  const out = { ...row }
  delete out.description
  if (out.model_spec && 'description' in out.model_spec) {
    out.model_spec = { ...out.model_spec }
    delete out.model_spec.description
  }
  return out
}

export function makeDatasets() {
  const base = shuffle(loadBaseRows(), mulberry32(SEED))
  mkdirSync(DATA_DIR, { recursive: true })
  for (const n of DATA_SIZES) {
    const rows = cycle(base, n)
    writeFileSync(path.join(DATA_DIR, dataFileName(n)), JSON.stringify(rows) + '\n')
    writeFileSync(
      path.join(DATA_DIR, dataFileName(n, 'nodesc')),
      JSON.stringify(rows.map(withoutDescription)) + '\n',
    )
  }
  return { baseCount: base.length, sha: datasetSha() }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { baseCount, sha } = makeDatasets()
  console.log(
    `wrote ${dataFileNames().length} files to ${path.relative(process.cwd(), DATA_DIR)} ` +
      `(${baseCount} unique models, cycled to ${DATA_SIZES.join('/')})`,
  )
  console.log(`datasetSha ${sha}`)
}
