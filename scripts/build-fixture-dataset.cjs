#!/usr/bin/env node

/**
 * build-fixture-dataset.cjs
 *
 * Turns the raw (gitignored) provider captures in test-fixtures/providers/*.json
 * into a scrubbed, committed dataset in test-fixtures/dataset/<provider>.json.
 *
 * Flow: raw capture -> defaultResponseExtractor (from dist/utils.cjs) -> scrubModel
 *       -> assertNoSensitive (fail closed) -> sorted-by-id pretty JSON.
 *
 * Usage:
 *   npm run build && node scripts/build-fixture-dataset.cjs [--check]
 *
 * --check exits 1 if the output would change. If test-fixtures/providers/ is
 * absent (fresh clone), the CLI prints a notice and exits 0.
 */

const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const RAW_DIR = path.join(ROOT, 'test-fixtures', 'providers')
const OUT_DIR = path.join(ROOT, 'test-fixtures', 'dataset')

const PLACEHOLDER_EMAIL = 'user@example.com'

const EMAIL_RE = /\S+@\S+\.\S+/
const ID_PREFIX_RE = /^(user|org)-[A-Za-z0-9]{12,}$/
const DENY_PATTERNS = [
  EMAIL_RE,
  /(?<![A-Za-z0-9])(sk|pk)-[A-Za-z0-9_-]{10,}/,
  /Bearer\s+\S+/,
  /(?<![A-Za-z0-9])org-[A-Za-z0-9]{12,}/,
  /(?<![A-Za-z0-9])user-[A-Za-z0-9]{12,}/,
  // Fine-tuned model ids carry an account handle; only the placeholder forms may remain.
  /(?<![A-Za-z0-9])ft-(?!example-\d{4}(?:-\d{2}){5}(?![A-Za-z0-9]))/,
  /(?<![A-Za-z0-9])ft:(?![^:\s]+:example-org:)/,
]

// Legacy `<base>:ft-<handle>-<YYYY-MM-DD-HH-MM-SS>` and new `ft:<base>:<org>:<suffix>:<id>`.
const LEGACY_FT_RE = /:ft-.+?-(\d{4}(?:-\d{2}){5})(?![A-Za-z0-9])/g
const NEW_FT_RE = /(?<![A-Za-z0-9])ft:([^:\s]+):[^:\s]+:/g
const FT_FIELDS = ['id', 'root', 'parent', 'name']

function scrubFineTune(value) {
  return value.replace(LEGACY_FT_RE, ':ft-example-$1').replace(NEW_FT_RE, 'ft:$1:example-org:')
}

// Known account-ish fields that may carry personal identifiers.
const ACCOUNT_FIELDS = ['owned_by', 'organization', 'user', 'created_by']

function scrubString(value) {
  if (EMAIL_RE.test(value)) return PLACEHOLDER_EMAIL
  const m = /^(user|org)-/.exec(value)
  if (m && ID_PREFIX_RE.test(value)) return `${m[1]}-REDACTED`
  return value
}

function scrubPermission(perm) {
  if (Array.isArray(perm)) return perm.map(scrubPermission)
  if (perm && typeof perm === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(perm)) {
      out[k] =
        ['organization', 'user', 'created_by', 'owned_by'].includes(k) && typeof v === 'string'
          ? scrubString(v)
          : v
    }
    return out
  }
  return perm
}

/**
 * Returns a scrubbed deep copy of a raw model object. Only known account fields
 * are rewritten; everything else is left intact and verified by assertNoSensitive.
 */
function scrubModel(raw, provider) {
  void provider // reserved for per-provider rules
  const out = JSON.parse(JSON.stringify(raw))
  for (const f of ACCOUNT_FIELDS) {
    if (typeof out[f] === 'string') out[f] = scrubString(out[f])
  }
  for (const f of FT_FIELDS) {
    if (typeof out[f] === 'string') out[f] = scrubFineTune(out[f])
  }
  if (out.permission !== undefined) out.permission = scrubPermission(out.permission)
  return out
}

function assertNoSensitive(obj, p = '') {
  if (typeof obj === 'string') {
    if (obj === PLACEHOLDER_EMAIL || /^(user|org)-REDACTED$/.test(obj)) return
    for (const re of DENY_PATTERNS) {
      if (re.test(obj)) throw new Error(`sensitive value at ${p || '<root>'}`)
    }
    return
  }
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => assertNoSensitive(v, `${p}[${i}]`))
    return
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      assertNoSensitive(v, p ? `${p}.${k}` : k)
    }
  }
}

function countScrubs(raw, scrubbed, counts) {
  for (const f of ACCOUNT_FIELDS) {
    if (typeof raw[f] === 'string' && raw[f] !== scrubbed[f]) counts[f] = (counts[f] || 0) + 1
  }
}

function sortById(models) {
  return [...models].sort((a, b) => {
    const x = String(a.id ?? '')
    const y = String(b.id ?? '')
    return x < y ? -1 : x > y ? 1 : 0
  })
}

function main() {
  const check = process.argv.includes('--check')
  if (!fs.existsSync(RAW_DIR)) {
    console.log('no raw captures; dataset unchanged')
    return 0
  }
  const utilsPath = path.join(ROOT, 'dist', 'utils.cjs')
  if (!fs.existsSync(utilsPath)) {
    console.error('dist/utils.cjs not found; run `npm run build` first')
    return 1
  }
  const { defaultResponseExtractor } = require(utilsPath)

  const files = fs
    .readdirSync(RAW_DIR)
    .filter((f) => f.endsWith('.json') && f !== '_report.json' && !f.endsWith('.specimen.json'))
    .sort()

  fs.mkdirSync(OUT_DIR, { recursive: true })
  let changed = false
  for (const file of files) {
    const provider = file.replace(/\.json$/, '')
    const rawPath = path.join(RAW_DIR, file)
    const body = JSON.parse(fs.readFileSync(rawPath, 'utf-8'))
    const models = defaultResponseExtractor(body)
    const counts = {}
    const data = sortById(
      models.map((m) => {
        const s = scrubModel(m, provider)
        countScrubs(m, s, counts)
        return s
      }),
    )
    assertNoSensitive(data, provider)

    const outPath = path.join(OUT_DIR, file)
    let capturedAt = fs.statSync(rawPath).mtime.toISOString().slice(0, 10)
    if (fs.existsSync(outPath)) {
      try {
        capturedAt = JSON.parse(fs.readFileSync(outPath, 'utf-8')).capturedAt || capturedAt
      } catch {
        /* ignore */
      }
    }
    const text = JSON.stringify({ provider, capturedAt, count: data.length, data }, null, 2) + '\n'
    const existing = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf-8') : null
    const scrubSummary = Object.keys(counts).length ? ` scrubbed ${JSON.stringify(counts)}` : ''
    if (existing !== text) {
      changed = true
      if (!check) fs.writeFileSync(outPath, text)
    }
    console.log(
      `${provider}: ${data.length} models${scrubSummary}${existing !== text ? ' [changed]' : ''}`,
    )
  }
  if (check && changed) {
    console.error('dataset would change; run node scripts/build-fixture-dataset.cjs')
    return 1
  }
  return 0
}

module.exports = { scrubModel, assertNoSensitive, sortById }

if (require.main === module) process.exit(main())
