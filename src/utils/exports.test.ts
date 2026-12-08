import { describe, it, expect } from 'vitest'
import * as root from '../index'
import * as utils from './index'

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
