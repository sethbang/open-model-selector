import { describe, it, expect } from 'vitest'
import type { AnyModel } from '../types'
import { compareNewest } from './model-sort'

const model = (id: string, created: number, name = id): AnyModel => ({
  id,
  name,
  provider: '',
  created,
  type: 'text',
  is_favorite: false,
  context_length: 0,
  pricing: {},
})

const order = (list: AnyModel[]) => [...list].sort(compareNewest).map((m) => m.name)

describe('compareNewest', () => {
  it('compareNewest puts unknown dates last in name order', () => {
    expect(
      order([model('z', 0, 'Zed'), model('five', 5), model('a', 0, 'Abe'), model('nine', 9)]),
    ).toEqual(['nine', 'five', 'Abe', 'Zed'])
  })

  it('compareNewest with every date unknown is pure name order', () => {
    expect(order([model('c', 0, 'Cy'), model('a', 0, 'Abe'), model('b', 0, 'Bo')])).toEqual([
      'Abe',
      'Bo',
      'Cy',
    ])
  })

  it('falls back to the id when a model has no name', () => {
    expect(order([model('zz', 0, ''), model('aa', 0, '')]).length).toBe(2)
    expect([model('zz', 0, ''), model('aa', 0, '')].sort(compareNewest).map((m) => m.id)).toEqual([
      'aa',
      'zz',
    ])
  })

  it('keeps the input order for models that share a known date', () => {
    expect(order([model('b', 5), model('a', 5), model('c', 9)])).toEqual(['c', 'b', 'a'])
  })
})
