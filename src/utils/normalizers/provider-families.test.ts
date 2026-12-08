import { describe, expect, it } from 'vitest'

import { explicitProvider, extractBaseFields } from './base'
import { inferProviderFamily, PROVIDER_FAMILIES } from './provider-families'

const providerOf = (raw: Record<string, unknown>) => extractBaseFields(raw).provider

describe('provider', () => {
  it('provider precedence: id prefix, then organization, then owned_by', () => {
    expect(providerOf({ id: 'Qwen/Qwen3', organization: 'Alibaba', owned_by: 'x' })).toBe('qwen')
    expect(providerOf({ id: 'm', organization: 'Meta Llama', owned_by: 'x' })).toBe('meta-llama')
    expect(providerOf({ id: 'm', owned_by: 'Mistral' })).toBe('mistral')
    // The response's vendor wins over the family table.
    expect(providerOf({ id: 'gpt-oss-120b', owned_by: 'cerebras' })).toBe('cerebras')
  })

  it('never-usable provider values fall through to the family table', () => {
    for (const owned_by of [
      'system',
      'openai-internal',
      'User-abc',
      'org-123',
      'acct_9',
      'no-reply@sambanova.ai',
    ]) {
      expect(explicitProvider({ id: 'x', owned_by }), owned_by).toBeUndefined()
      expect(providerOf({ id: 'gpt-4o', owned_by }), owned_by).toBe('openai')
      expect(providerOf({ id: 'acme-model-1', owned_by }), owned_by).toBe('')
    }
    expect(providerOf({ id: 'gpt-oss-120b', owned_by: 'no-reply@sambanova.ai' })).toBe('openai')
    expect(providerOf({ id: 'acme-model-1', owned_by: 'user@example.com' })).toBe('')
    // An unusable value is skipped, and the next candidate is tried.
    expect(providerOf({ id: 'x', organization: 'system', owned_by: 'acme' })).toBe('acme')
    // `models/` is a path segment, not a vendor.
    expect(providerOf({ id: 'models/gemini-2.5-flash' })).toBe('google')
    expect(providerOf({ id: 'models/gemini-2.5-flash', owned_by: 'acme' })).toBe('acme')
    expect(providerOf({ id: 'models/unknown-model' })).toBe('')
  })

  it('OpenRouter ~ alias prefix is stripped', () => {
    expect(providerOf({ id: '~anthropic/claude-x' })).toBe('anthropic')
    expect(providerOf({ id: '~/claude-x', owned_by: 'acme' })).toBe('acme')
  })

  it('multi-word and odd-case values are slugified', () => {
    expect(providerOf({ id: 'm', owned_by: 'Alibaba Cloud' })).toBe('alibaba-cloud')
    expect(providerOf({ id: 'm', owned_by: 'Black_Forest  Labs' })).toBe('black-forest-labs')
    expect(providerOf({ id: 'm', owned_by: '  ' })).toBe('')
    expect(providerOf({ id: 'm', owned_by: 'System' })).toBe('')
    expect(providerOf({ id: 'o3-mini', owned_by: 'System' })).toBe('openai')
    expect(providerOf({ id: 'm', owned_by: 42 })).toBe('')
  })

  it('family patterns are anchored', () => {
    expect(inferProviderFamily('tts-gradium-v1')).toBeUndefined()
    expect(inferProviderFamily('tts-qwen3-1-7b')).toBeUndefined()
    expect(inferProviderFamily('text-embedding-bge-m3')).toBeUndefined()
    expect(inferProviderFamily('my-gpt-4o')).toBeUndefined()
    expect(inferProviderFamily('o3-2025-04-16')).toBe('openai')
    expect(inferProviderFamily('o1')).toBe('openai')
    expect(inferProviderFamily('tts-1-hd')).toBe('openai')
    expect(inferProviderFamily('text-embedding-3-small')).toBe('openai')
    expect(inferProviderFamily('models/gemini-2.5-flash')).toBe('google')
    expect(inferProviderFamily('aqa')).toBe('google')
  })

  it('PROVIDER_FAMILIES is frozen', () => {
    expect(Object.isFrozen(PROVIDER_FAMILIES)).toBe(true)
    expect(Object.isFrozen(PROVIDER_FAMILIES[0])).toBe(true)
    expect(() => {
      ;(PROVIDER_FAMILIES as Array<readonly [RegExp, string]>).push([/^x-/, 'x'])
    }).toThrow(TypeError)
    for (const [, slug] of PROVIDER_FAMILIES) expect(slug).toBe(slug.toLowerCase())
  })
})

interface DatasetFile {
  provider: string
  data: Record<string, unknown>[]
}

// Vite-resolved glob keeps this free of Node typings (the package has no @types/node).
const datasets = Object.values(
  (
    import.meta as unknown as {
      glob: (p: string, o: { eager: true; import: 'default' }) => Record<string, DatasetFile>
    }
  ).glob('../../../test-fixtures/dataset/*.json', { eager: true, import: 'default' }),
)

// owned_by values that name the host serving the model, not the model's vendor.
// Cerebras serves gpt-oss-120b, and Venice serves gemini-* and gpt-image-*.
const HOST_SELF_LABELS: Record<string, string> = { cerebras: 'cerebras', venice: 'venice.ai' }

describe('provider families over the dataset', () => {
  it('no family pattern disagrees with a usable explicit provider', () => {
    let compared = 0
    const disagreements: string[] = []
    for (const { provider, data } of datasets) {
      for (const raw of data) {
        const id = String(raw.id ?? raw.model_id ?? '')
        const family = inferProviderFamily(id)
        const explicit = explicitProvider(raw)
        if (family === undefined || explicit === undefined) continue
        if (explicit === HOST_SELF_LABELS[provider]) continue
        compared++
        if (family !== explicit)
          disagreements.push(`${provider}: ${id} is ${explicit}, not ${family}`)
      }
    }
    expect(disagreements).toEqual([])
    expect(compared).toBeGreaterThan(0)
  })
})
