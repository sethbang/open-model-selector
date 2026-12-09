import { describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'

const { minGzipSize, capFailure } = createRequire(import.meta.url)('./min-gzip.cjs') as {
  minGzipSize: (code: string) => number
  capFailure: (file: string, measured: number, cap: number) => string | null
}

describe('minGzipSize', () => {
  it('measures the minified, gzipped size', () => {
    const verbose = `export function add(firstOperand, secondOperand) {\n  // adds\n  return firstOperand + secondOperand\n}\n`
    const size = minGzipSize(verbose.repeat(1))
    expect(size).toBeGreaterThan(0)
    expect(size).toBeLessThan(verbose.length)
  })

  it('does not count comments or whitespace', () => {
    const lean = 'export const a = 1;'
    const padded = `// a long comment\n\n\n   export const   a   =   1 ;   /* more */\n`
    expect(minGzipSize(padded)).toBe(minGzipSize(lean))
  })
})

describe('capFailure', () => {
  it('passes at the cap and below it', () => {
    expect(capFailure('index.js', 17444, 17444)).toBeNull()
    expect(capFailure('index.js', 17041, 17444)).toBeNull()
  })

  it('fails one byte over the cap, with no slack', () => {
    expect(capFailure('index.js', 17445, 17444)).toBe(
      'dist/index.js minified gzip 17445 B > cap 17444 B (1 B over)',
    )
  })
})
