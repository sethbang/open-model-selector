import { describe, expect, it } from 'vitest'
import { SYSTEM_DEFAULT_VALUE, modelKey, rowKey, valueKey } from './model-list'

describe('modelKey', () => {
  it('prefixes a model id with #, so no id can equal the system-default sentinel', () => {
    expect(modelKey('gpt-4')).toBe('#gpt-4')
    expect(modelKey(SYSTEM_DEFAULT_VALUE)).toBe('#' + SYSTEM_DEFAULT_VALUE)
    expect(modelKey(SYSTEM_DEFAULT_VALUE)).not.toBe(SYSTEM_DEFAULT_VALUE)
  })

  it('is what valueKey returns for a model value', () => {
    expect(valueKey('gpt-4', true)).toBe(modelKey('gpt-4'))
    expect(valueKey(SYSTEM_DEFAULT_VALUE, false)).toBe(modelKey(SYSTEM_DEFAULT_VALUE))
    expect(valueKey(SYSTEM_DEFAULT_VALUE, true)).toBe(SYSTEM_DEFAULT_VALUE)
    expect(valueKey(undefined, true)).toBeUndefined()
  })

  it('is what rowKey returns for a model row', () => {
    expect(rowKey({ kind: 'system' } as never)).toBe(SYSTEM_DEFAULT_VALUE)
    expect(rowKey({ kind: 'model', model: { id: 'm1' } } as never)).toBe(modelKey('m1'))
  })
})
