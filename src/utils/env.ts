/**
 * Catch handler for the dev-only guard used around warnings:
 *
 * ```ts
 * try {
 *   if (process.env.NODE_ENV !== 'production') {
 *     // dev-only code
 *   }
 * } catch (error) {
 *   rethrowUnlessMissingProcess(error)
 * }
 * ```
 *
 * Bundlers replace the bare `process.env.NODE_ENV` expression at build time. In
 * a production build the condition folds to `false`, the minifier drops the
 * body and the then-empty `try`/`catch`, and this helper is tree-shaken. A
 * browser that imports the package without a bundler has no `process` global:
 * the read throws a ReferenceError, which is swallowed so the dev-only code is
 * skipped (treated as production) instead of crashing the import or render.
 *
 * Any other error, including one thrown by the dev-only code itself, is
 * rethrown so the guard never hides a real bug.
 *
 * Do not write the condition as `typeof process !== 'undefined' && …` or with
 * optional chaining: bundlers replace only the exact expression and leave
 * `process` undefined in the browser, so either form would switch dev warnings
 * off in bundled development builds.
 */
export function rethrowUnlessMissingProcess(error: unknown): void {
  if (error instanceof ReferenceError && typeof process === 'undefined') return
  throw error
}
