import { describe, it, expect } from 'vitest'
import * as root from '../index'
import * as utils from './index'
import pkg from '../../package.json'

describe.each([
  ['root entry', root],
  ['utils entry', utils],
])('%s exports coercion helpers', (_name, mod) => {
  it.each(['toBool', 'toStr', 'toStrArray', 'toNum'])('exposes %s as a function', (key) => {
    expect(typeof (mod as Record<string, unknown>)[key]).toBe('function')
  })
})

describe('helper behavior via entries', () => {
  it('root.toBool(true) === true', () => {
    expect(root.toBool(true)).toBe(true)
  })
})

describe.each([
  ['root entry', root],
  ['utils entry', utils],
])('%s exports the provider family table', (_name, mod) => {
  it('exposes PROVIDER_FAMILIES as a frozen table', () => {
    expect(Array.isArray(mod.PROVIDER_FAMILIES)).toBe(true)
    expect(Object.isFrozen(mod.PROVIDER_FAMILIES)).toBe(true)
    expect(mod.PROVIDER_FAMILIES).toBe(utils.PROVIDER_FAMILIES)
  })

  it.each(['inferProviderFamily', 'explicitProvider'])('does not expose %s', (key) => {
    expect(key in mod).toBe(false)
  })
})

describe.each([
  ['root entry', root],
  ['utils entry', utils],
])('%s exports clearSharedCreated', (_name, mod) => {
  it('exposes the same clearSharedCreated function', () => {
    expect(typeof mod.clearSharedCreated).toBe('function')
    expect(mod.clearSharedCreated).toBe(utils.clearSharedCreated)
  })
})

describe('package has no cmdk dependency', () => {
  const name = 'cmdk'

  it('lists cmdk in no dependency field of package.json', () => {
    for (const field of ['peerDependencies', 'dependencies', 'devDependencies'] as const) {
      expect(Object.keys((pkg as Record<string, unknown>)[field] ?? {}), field).not.toContain(name)
    }
  })

  it('imports cmdk from no file in src', () => {
    // Vite-resolved glob keeps this free of Node typings. Every .ts/.tsx under src, this file included.
    const sources = (
      import.meta as unknown as {
        glob: (
          p: string,
          o: { eager: true; query: '?raw'; import: 'default' },
        ) => Record<string, string>
      }
    ).glob('../**/*.{ts,tsx}', { eager: true, query: '?raw', import: 'default' })
    const files = Object.keys(sources)
    expect(files.length).toBeGreaterThan(50)
    const imports = new RegExp(
      `(from\\s+|import\\s*\\(\\s*|require\\s*\\(\\s*)['"]${name}(/[^'"]*)?['"]`,
    )
    expect(files.filter((f) => imports.test(sources[f]))).toEqual([])
  })
})
