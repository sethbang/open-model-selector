import { describe, it, expect } from 'vitest'
import { buildSearchIndex, createModelFilter } from './model-search'
import { defaultModelNormalizer } from '../utils/normalizers'
import type { AnyModel, TextModel } from '../types'
import openrouter from '../../test-fixtures/dataset/openrouter.json'

const DATASET: AnyModel[] = (openrouter.data as Record<string, unknown>[]).map((raw) =>
  defaultModelNormalizer(raw),
)
const byId = (id: string) => DATASET.find((m) => m.id === id)!

function text(id: string, name: string, extra: Partial<TextModel> = {}): TextModel {
  return {
    id,
    name,
    provider: 'acme',
    created: 1700000000,
    type: 'text',
    is_favorite: false,
    pricing: {},
    ...extra,
  }
}

/** Score a model the way cmdk calls the filter: trimmed id as value, keywords from the row. */
function score(filter: ReturnType<typeof createModelFilter>, m: AnyModel, search: string): number {
  return filter(m.id, search, [m.name, m.provider, m.type])
}

describe('model search filter', () => {
  const index = buildSearchIndex(DATASET)
  const filter = createModelFilter(index)

  it('ranks a short-field match above every description-only match', () => {
    const exact = score(filter, byId('openai/gpt-4o'), 'gpt-4o')
    expect(exact).toBeGreaterThan(1)
    const others = DATASET.filter((m) => m.id !== 'openai/gpt-4o').map((m) =>
      score(filter, m, 'gpt-4o'),
    )
    const descriptionOnly = others.filter((s) => s <= 1)
    expect(descriptionOnly.length).toBeGreaterThan(0)
    for (const s of descriptionOnly) expect(exact).toBeGreaterThan(s)
  })

  it('scores a description-only hit 0.5 and a short-field hit above 1', () => {
    const m = text('acme/alpha', 'Alpha', { description: 'Compatible with gpt-4o prompts' })
    const f = createModelFilter(buildSearchIndex([m]))
    expect(score(f, m, 'gpt-4o')).toBe(0.5)
    expect(score(filter, byId('openai/gpt-4o'), 'gpt-4o')).toBeGreaterThan(1)
  })

  it('ranks the exact id match above a loose fuzzy match across id and name', () => {
    // gpt-4.1 only matches "gpt-4o" by skipping across fields, so it must not tie with gpt-4o.
    expect(score(filter, byId('openai/gpt-4o'), 'gpt-4o')).toBeGreaterThan(
      score(filter, byId('openai/gpt-4.1'), 'gpt-4o'),
    )
  })

  it('matches a word that appears only in the description', () => {
    const target = byId('openai/gpt-4o-2024-11-20')
    expect(target.description).toMatch(/readability/i)
    expect(score(filter, target, 'readability')).toBe(0.5)
    const other = DATASET.find((m) => !/readability/i.test(m.description ?? ''))!
    expect(score(filter, other, 'readability')).toBe(0)
  })

  it('matches non-adjacent words in any order within the description', () => {
    const m = text('acme/a1', 'A1', {
      description: 'A fast model with strong reasoning for hard tasks',
    })
    const f = createModelFilter(buildSearchIndex([m]))
    expect(score(f, m, 'reasoning model')).toBe(0.5)
    expect(score(f, m, 'model reasoning')).toBe(0.5)
  })

  it('matches a mixed query with one word in the name and one only in the description', () => {
    const m = text('acme/claude-x', 'Claude X', { description: 'Supports vision input' })
    const f = createModelFilter(buildSearchIndex([m]))
    expect(score(f, m, 'claude vision')).toBe(0.5)
  })

  it('treats a whitespace-only search as matching everything', () => {
    expect(score(filter, byId('openai/gpt-4o'), '   ')).toBe(1)
  })

  it('does not throw and scores 0 for a model with no description and an empty provider', () => {
    const m = text('acme/bare', '', { provider: '', description: undefined })
    const f = createModelFilter(buildSearchIndex([m]))
    expect(f(m.id, 'xyz', [m.name, m.provider, m.type])).toBe(0)
  })

  it('looks up mixed-case ids without losing the description match', () => {
    const m = text('Acme/MixedCase-1', 'Mixed', { description: 'Great for summarization' })
    const f = createModelFilter(buildSearchIndex([m]))
    expect(score(f, m, 'summarization')).toBe(0.5)
  })

  it('only matches a row without an index entry on its short fields', () => {
    // Literal value of SYSTEM_DEFAULT_VALUE; importing it would pull the React component module into a unit test.
    expect(filter('system_default', 'gpt', [])).toBe(0)
    expect(filter('system_default', 'default', [])).toBeGreaterThan(1)
  })

  it('includes the model type in the description-band text', () => {
    const m = text('mistral/mistral-embed', 'Embed', {
      type: 'embedding' as TextModel['type'],
      provider: '',
      description: 'A multilingual model',
    })
    const f = createModelFilter(buildSearchIndex([m]))
    // Neither word is in the short fields' fuzzy reach together; type + description must combine.
    expect(f(m.id, 'embedding multilingual', [])).toBe(0.5)
  })

  it('finds the description band for an id with surrounding whitespace', () => {
    const m = text(' acme/padded ', 'Padded', { description: 'Great for summarization' })
    const f = createModelFilter(buildSearchIndex([m]))
    // cmdk trims item values before calling the filter.
    expect(f('acme/padded', 'summarization', [])).toBe(0.5)
  })
})
