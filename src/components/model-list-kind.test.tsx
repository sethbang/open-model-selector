import { describe, it, expect, vi, afterEach } from 'vitest'
import * as modelItem from './model-item'
import { kindOf } from './model-list'
import { normalizeImageModel } from '../utils/normalizers'
import type { ListRow } from './use-list-navigation'

const rowOf = (model: ReturnType<typeof normalizeImageModel>): ListRow => ({
  kind: 'model',
  model,
  group: 'all',
})

describe('kindOf', () => {
  afterEach(() => vi.restoreAllMocks())

  it('computes once per model object', () => {
    const spy = vi.spyOn(modelItem, 'renderInlineMeta')
    const row = rowOf(normalizeImageModel({ id: 'a', type: 'image' }))
    expect(kindOf(row)).toBe('oneLine')
    expect(kindOf(row)).toBe('oneLine')
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('a new object for the same id is recomputed', () => {
    const model = normalizeImageModel({ id: 'a', type: 'image' })
    expect(kindOf(rowOf(model))).toBe('oneLine')
    expect(kindOf(rowOf({ ...model, provider: 'acme' }))).toBe('twoLine')
  })

  it('does not cache the system row', () => {
    expect(kindOf({ kind: 'system' })).toBe('oneLine')
  })
})
