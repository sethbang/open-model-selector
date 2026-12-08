/**
 * `true` in development builds, `false` in production.
 *
 * Bundlers (Vite, webpack, esbuild, Rollup) replace the bare
 * `process.env.NODE_ENV` expression below at build time, so dev-only warnings
 * follow the consumer's build mode even when `process` itself is undefined in
 * the browser. A browser that imports the package without a bundler has no
 * `process` global: the read throws, and the `catch` treats that as production
 * instead of crashing the import.
 *
 * Do not add a `typeof process` guard or optional chaining here: either one
 * stops bundlers from recognising the expression they replace.
 */
export const isDev: boolean = (() => {
  try {
    return process.env.NODE_ENV !== 'production'
  } catch {
    return false
  }
})()
