import { build } from 'esbuild'
import { describe, expect, it, vi } from 'vitest'
import { rethrowUnlessMissingProcess } from './env'

const MARKER = 'dev-only warning marker'

/** A module using the same dev-only guard as the library's warnings. */
const PROBE = `
import { rethrowUnlessMissingProcess } from './env'
export function warnIfDev(warn) {
  try {
    if (process.env.NODE_ENV !== 'production') {
      warn('${MARKER}')
    }
  } catch (error) {
    rethrowUnlessMissingProcess(error)
  }
}
export function throwIfDev() {
  try {
    if (process.env.NODE_ENV !== 'production') {
      throw new TypeError('a bug in dev-only code')
    }
  } catch (error) {
    rethrowUnlessMissingProcess(error)
  }
}
`

type Probe = { warnIfDev: (warn: (msg: string) => void) => void; throwIfDev: () => void }

/**
 * Bundles the probe and evaluates it where no `process` global exists. Every
 * remaining reference to `process` is renamed to an identifier that is never
 * declared, so reading it throws a real ReferenceError, as in a browser.
 */
async function bundleProbe(
  nodeEnv?: 'development' | 'production',
): Promise<{ code: string; probe: Probe }> {
  const define: Record<string, string> = { process: '__noProcessGlobal' }
  if (nodeEnv) define['process.env.NODE_ENV'] = JSON.stringify(nodeEnv)
  const result = await build({
    stdin: {
      contents: PROBE,
      resolveDir: decodeURIComponent(new URL('.', import.meta.url).pathname),
      loader: 'ts',
    },
    bundle: true,
    format: 'iife',
    globalName: '__probe',
    platform: 'neutral',
    minify: nodeEnv === 'production',
    write: false,
    logLevel: 'silent',
    define,
  })
  const code = result.outputFiles[0].text
  const probe = new Function(`${code}\nreturn __probe`)() as Probe
  return { code, probe }
}

describe('rethrowUnlessMissingProcess', () => {
  it('rethrows a ReferenceError when a process global exists', () => {
    const error = new ReferenceError('something else is not defined')
    expect(() => rethrowUnlessMissingProcess(error)).toThrow(error)
  })

  it('rethrows errors that are not ReferenceErrors', () => {
    const error = new TypeError('boom')
    expect(() => rethrowUnlessMissingProcess(error)).toThrow(error)
  })
})

describe('the dev-only guard', () => {
  it('skips dev-only code, without throwing, when loaded unbundled with no process global', async () => {
    const { probe } = await bundleProbe()
    const warn = vi.fn()
    expect(() => probe.warnIfDev(warn)).not.toThrow()
    expect(warn).not.toHaveBeenCalled()
  })

  it('runs dev-only code in a bundled development build where process is undefined at runtime', async () => {
    const { probe } = await bundleProbe('development')
    const warn = vi.fn()
    probe.warnIfDev(warn)
    expect(warn).toHaveBeenCalledWith(MARKER)
  })

  it('does not hide an error thrown by the dev-only code itself', async () => {
    const { probe } = await bundleProbe('development')
    expect(() => probe.throwIfDev()).toThrow('a bug in dev-only code')
  })

  it('is removed from a minified production build', async () => {
    const { code, probe } = await bundleProbe('production')
    expect(code).not.toContain(MARKER)
    expect(code).not.toContain('ReferenceError')
    const warn = vi.fn()
    probe.warnIfDev(warn)
    expect(warn).not.toHaveBeenCalled()
  })
})
