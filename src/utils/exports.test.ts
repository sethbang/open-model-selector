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
