import { build } from 'esbuild'
import { describe, expect, it } from 'vitest'
import { isDev } from './env'

/**
 * Bundles a tiny entry that reads `isDev`, the way a consumer's bundler would,
 * then evaluates it with `process` shadowed as `undefined` (as in a browser,
 * where bundlers replace `process.env.NODE_ENV` but provide no `process`).
 */
async function evaluateIsDev(define?: Record<string, string>): Promise<unknown> {
  const result = await build({
    stdin: {
      contents: `export { isDev } from './env'\n`,
      resolveDir: decodeURIComponent(new URL('.', import.meta.url).pathname),
      loader: 'ts',
    },
    bundle: true,
    format: 'iife',
    globalName: '__envModule',
    platform: 'neutral',
    write: false,
    logLevel: 'silent',
    define,
  })
  const run = new Function('process', `${result.outputFiles[0].text}\nreturn __envModule.isDev`)
  return run(undefined)
}

describe('isDev', () => {
  it('is true under the test runner, which sets NODE_ENV to test', () => {
    expect(isDev).toBe(true)
  })

  it('is true in a bundled development build where process is undefined at runtime', async () => {
    expect(await evaluateIsDev({ 'process.env.NODE_ENV': '"development"' })).toBe(true)
  })

  it('is false in a bundled production build', async () => {
    expect(await evaluateIsDev({ 'process.env.NODE_ENV': '"production"' })).toBe(false)
  })

  it('is false, without throwing, when loaded unbundled with no process', async () => {
    expect(await evaluateIsDev()).toBe(false)
  })
})
