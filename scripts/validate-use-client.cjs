const fs = require('fs')
const path = require('path')

const UTILS_ENTRY = 'utils.js'
const IMPORT_RE = /(?:from\s*|import\s*\(?\s*|import\s+)["'](\.[^"']+)["']/g

function importsOf(dist, file) {
  const content = fs.readFileSync(path.join(dist, file), 'utf8')
  const found = []
  for (const m of content.matchAll(IMPORT_RE)) {
    const target = path.basename(m[1])
    if (fs.existsSync(path.join(dist, target))) found.push(target)
  }
  return found
}

function reachable(dist, roots) {
  const seen = new Set()
  const stack = [...roots]
  while (stack.length) {
    const file = stack.pop()
    if (seen.has(file) || !fs.existsSync(path.join(dist, file))) continue
    seen.add(file)
    stack.push(...importsOf(dist, file))
  }
  return seen
}

/**
 * Returns the ESM files in `dist` that must start with "use client" and the
 * subset that does not. The utils entry and chunks imported only by it are
 * exempt: the RSC-safe utils path never carries the directive. Every other
 * `.js` file, chunks included, must.
 */
function validateUseClient(dist) {
  const all = fs.readdirSync(dist).filter((f) => f.endsWith('.js'))
  const fromUtils = reachable(dist, all.includes(UTILS_ENTRY) ? [UTILS_ENTRY] : [])
  // A chunk that a client entry also imports still needs the directive, so
  // only files reachable from utils and from nothing else are exempt.
  const fromClient = reachable(
    dist,
    all.filter((f) => !fromUtils.has(f)),
  )
  const checked = all.filter((f) => f !== UTILS_ENTRY && (!fromUtils.has(f) || fromClient.has(f)))
  const missing = checked.filter(
    (f) => !fs.readFileSync(path.join(dist, f), 'utf8').startsWith('"use client"'),
  )
  return { checked, missing }
}

module.exports = { validateUseClient }

if (require.main === module) {
  const dist = path.resolve(__dirname, '..', 'dist')
  const { checked, missing } = validateUseClient(dist)
  if (missing.length) {
    console.error('\x1b[31m✖ Missing "use client" directive in: ' + missing.join(', ') + '\x1b[0m')
    process.exitCode = 1
  } else {
    console.log(
      '✅ All ' +
        checked.length +
        ' non-utils JS files in dist/ start with "use client": ' +
        checked.join(', '),
    )
  }
}
