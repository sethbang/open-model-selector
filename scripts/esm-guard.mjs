// Finds dev warnings that are not inside the NODE_ENV guard. Used by check-esm-env.mjs.
const GUARD = /try\s*\{\s*if\s*\(\s*process\.env\.NODE_ENV\s*!==\s*["']production["']\s*\)\s*\{/g

/**
 * Returns the warning strings that have at least one occurrence in `src` outside the body of
 * `try { if (process.env.NODE_ENV !== 'production') { ... } }`.
 */
export function findUnguardedWarnings(src, warnings) {
  const bodies = []
  for (const m of src.matchAll(GUARD)) {
    const start = m.index + m[0].length
    let depth = 1
    let i = start
    for (; i < src.length && depth > 0; i++) {
      if (src[i] === '{') depth++
      else if (src[i] === '}') depth--
    }
    bodies.push([start, i])
  }
  const unguarded = []
  for (const w of warnings) {
    let at = src.indexOf(w)
    while (at !== -1) {
      if (!bodies.some(([s, e]) => at >= s && at < e)) {
        unguarded.push(w)
        break
      }
      at = src.indexOf(w, at + 1)
    }
  }
  return unguarded
}
