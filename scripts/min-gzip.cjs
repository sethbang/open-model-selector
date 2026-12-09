// The 0.6.0 size cap measure: dist/index.js minified by the pinned esbuild
// devDependency, then gzipped at level 9. Shared by check-size.cjs and its test.
const esbuild = require('esbuild')
const zlib = require('zlib')

/** Minified gzip size in bytes of ESM source `code`. */
function minGzipSize(code) {
  const { code: min } = esbuild.transformSync(code, { minify: true, loader: 'js', format: 'esm' })
  return zlib.gzipSync(min, { level: 9 }).length
}

/** A failure message when `measured` is over `cap` (no slack), else null. */
function capFailure(file, measured, cap) {
  return measured > cap
    ? `dist/${file} minified gzip ${measured} B > cap ${cap} B (${measured - cap} B over)`
    : null
}

module.exports = { minGzipSize, capFailure }
