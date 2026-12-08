import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { scrubModel, assertNoSensitive } = require('./build-fixture-dataset.cjs') as {
  scrubModel: (raw: Record<string, unknown>, provider: string) => Record<string, unknown>
  assertNoSensitive: (obj: unknown, path?: string) => void
}

describe('scrubModel', () => {
  it('replaces email owned_by with the allowlisted placeholder email', () => {
    expect(scrubModel({ id: 'a', owned_by: 'jane@acme.com' }, 'sambanova').owned_by).toBe(
      'user@example.com',
    )
  })

  it('replaces user-/org- style ids with REDACTED markers', () => {
    expect(scrubModel({ id: 'a', owned_by: 'user-AbC123dEf456gHi7' }, 'openai').owned_by).toBe(
      'user-REDACTED',
    )
    expect(scrubModel({ id: 'a', owned_by: 'org-AbC123dEf456gHi7' }, 'openai').owned_by).toBe(
      'org-REDACTED',
    )
  })

  it('leaves plain org slugs and does not mutate input', () => {
    const raw = { id: 'a', owned_by: 'openai', nested: { x: 1 } }
    const out = scrubModel(raw, 'openai')
    expect(out).toEqual(raw)
    expect(out).not.toBe(raw)
  })
})

describe('scrubModel fine-tuned ids', () => {
  it('rewrites legacy ft- handles, keeping the timestamp', () => {
    const out = scrubModel(
      {
        id: 'ada:ft-jdoe-2023-07-15-02-24-22',
        root: 'ada:ft-jdoe-2023-07-15-02-24-22',
        parent: null,
        name: 'ada:ft-jdoe-2023-07-15-02-24-22',
      },
      'openai',
    )
    expect(out.id).toBe('ada:ft-example-2023-07-15-02-24-22')
    expect(out.root).toBe('ada:ft-example-2023-07-15-02-24-22')
    expect(out.parent).toBeNull()
    expect(out.name).toBe('ada:ft-example-2023-07-15-02-24-22')
  })

  it('rewrites the org segment of new-format ft: ids', () => {
    const out = scrubModel(
      { id: 'ft:gpt-4o-mini:acme-corp:custom:AbC123', parent: 'ft:gpt-4o-mini:acme-corp:x:Zz9' },
      'openai',
    )
    expect(out.id).toBe('ft:gpt-4o-mini:example-org:custom:AbC123')
    expect(out.parent).toBe('ft:gpt-4o-mini:example-org:x:Zz9')
  })

  it('leaves ordinary ids alone', () => {
    expect(scrubModel({ id: 'soft-model:v1' }, 'p').id).toBe('soft-model:v1')
  })
})

describe('assertNoSensitive', () => {
  it('allows placeholder fine-tuned ids', () => {
    expect(() =>
      assertNoSensitive({
        a: 'ada:ft-example-2023-07-15-02-24-22',
        b: 'ft:gpt-4o:example-org:s:id1',
      }),
    ).not.toThrow()
  })
  it('throws on unscrubbed legacy and new-format fine-tuned ids', () => {
    expect(() => assertNoSensitive({ id: 'ada:ft-jdoe-2023-07-15-02-24-22' })).toThrow(
      /sensitive value at id/,
    )
    expect(() => assertNoSensitive({ id: 'ft:gpt-4o:acme:s:id1' })).toThrow(/sensitive value at id/)
  })
  it('allows the placeholder email', () => {
    expect(() => assertNoSensitive({ owned_by: 'user@example.com' })).not.toThrow()
  })
  it('throws on other emails with the path', () => {
    expect(() => assertNoSensitive({ x: { y: 'bob@example.org' } })).toThrow(
      /sensitive value at x\.y/,
    )
  })
  it('throws on sk- tokens', () => {
    expect(() => assertNoSensitive({ key: 'sk-abc123def456ghi789' })).toThrow(/sensitive value/)
  })
  it('throws on org- ids', () => {
    expect(() => assertNoSensitive({ owner: 'org-1234567890abcdef' })).toThrow(/sensitive value/)
  })
  it('allows ordinary content', () => {
    expect(() =>
      assertNoSensitive({ id: 'openai/gpt-4o', description: 'A model by OpenAI.' }),
    ).not.toThrow()
  })
  it('fails closed on unknown fields holding emails', () => {
    expect(() => assertNoSensitive(scrubModel({ id: 'a', contact: 'x@y.io' }, 'p'))).toThrow(
      /sensitive value at contact/,
    )
  })
  it('walks arrays', () => {
    expect(() => assertNoSensitive({ list: ['ok', 'Bearer abcdef123456'] })).toThrow(
      /sensitive value at list\[1\]/,
    )
  })
})
