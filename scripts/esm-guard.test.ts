import { describe, expect, it } from 'vitest'
// @ts-expect-error plain .mjs helper without types
import { findUnguardedWarnings } from './esm-guard.mjs'

const find = findUnguardedWarnings as (src: string, w: string[]) => string[]

describe('findUnguardedWarnings', () => {
  const guarded = `try { if (process.env.NODE_ENV !== "production") { console.warn("w one", {a: 1}); } } catch (e) { r(e); }`

  it('accepts a warning inside the guard', () => {
    expect(find(guarded, ['w one'])).toEqual([])
  })

  it('flags a useModels-style warning with no guard', () => {
    expect(find(`async function f() { console.warn("w one"); }`, ['w one'])).toEqual(['w one'])
  })

  it('flags a warning after the guard block has closed', () => {
    const src = `${guarded} console.warn("w two");`
    expect(find(src, ['w one', 'w two'])).toEqual(['w two'])
  })

  it('flags a guarded copy next to an unguarded one', () => {
    expect(find(`${guarded} console.warn("w one");`, ['w one'])).toEqual(['w one'])
  })
})
