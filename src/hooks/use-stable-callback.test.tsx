import { describe, it, expect, vi } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { useStableCallback } from './use-stable-callback'

afterEach(cleanup)

describe('useStableCallback', () => {
  it('returns the same function across renders and calls the latest closure', () => {
    const seen: Array<(n: number) => number> = []
    function Probe({ k }: { k: number }) {
      seen.push(useStableCallback((n: number) => n * k))
      return null
    }
    const { rerender } = render(<Probe k={2} />)
    rerender(<Probe k={3} />)
    expect(seen).toHaveLength(2)
    expect(seen[1]).toBe(seen[0])
    expect(seen[0](10)).toBe(30)
  })

  it('forwards arguments and the return value', () => {
    const fn = vi.fn((a: string, b: number) => `${a}${b}`)
    let stable!: (a: string, b: number) => string
    function Probe() {
      stable = useStableCallback(fn)
      return null
    }
    render(<Probe />)
    expect(stable('x', 1)).toBe('x1')
    expect(fn).toHaveBeenCalledWith('x', 1)
  })
})
