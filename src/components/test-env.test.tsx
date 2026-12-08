import { it, expect } from 'vitest'

it('global localStorage works (jsdom Storage, not Node webstorage)', () => {
  expect(typeof localStorage?.setItem).toBe('function')
  localStorage.setItem('k', 'v')
  expect(localStorage.getItem('k')).toBe('v')
  localStorage.clear()
})
