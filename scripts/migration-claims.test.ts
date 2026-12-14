/**
 * Checks the runtime claims MIGRATION.md makes, one describe per section anchor.
 * Snippets that claim a runtime result are run as shipped: loadSnippet() takes the
 * fenced block by its `<!-- snippet: name -->` marker, transpiles it with esbuild and
 * evaluates it with `open-model-selector` mapped to the source entries.
 */
import { createRequire } from 'node:module'

import { createElement, useState } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import * as utils from '../src/utils/index'
import type { AnyModel } from '../src/types'
import { formatDeprecationDate } from '../src/utils/helpers'
import { ModelList } from '../src/components/model-list'
import type { ListRow } from '../src/components/use-list-navigation'
import { FULL_RENDER_MAX } from '../src/components/use-row-window'
import { useListNavigation } from '../src/components/use-list-navigation'

const require = createRequire(import.meta.url)
const { readFileSync, readdirSync } = require('node:fs') as {
  readFileSync: (path: URL | string, encoding: 'utf8') => string
  readdirSync: (path: URL | string) => string[]
}
const esbuild = require('esbuild') as {
  transformSync: (
    code: string,
    options: { loader: 'ts' | 'tsx'; format: 'cjs'; jsx: 'automatic' },
  ) => { code: string }
}
const { extractSnippets } = require('./migration-snippets.cjs') as {
  extractSnippets: (
    markdown: string,
  ) => Array<{ lang: 'ts' | 'tsx'; code: string; line: number; name?: string }>
}

const MIGRATION = readFileSync(new URL('../MIGRATION.md', import.meta.url), 'utf8')

const SNIPPETS = extractSnippets(MIGRATION)

// The React entry is imported only when some snippet uses it, so snippets that use
// `open-model-selector/utils` alone never load the components.
const MODULES: Record<string, unknown> = { 'open-model-selector/utils': utils }
if (SNIPPETS.some((s) => /from\s+['"]open-model-selector['"]/.test(s.code))) {
  MODULES['open-model-selector'] = await import('../src/index')
}

function loadSnippet(name: string): Record<string, unknown> {
  const snippet = SNIPPETS.find((s) => s.name === name)
  if (!snippet) throw new Error(`MIGRATION.md has no snippet named "${name}"`)
  const { code } = esbuild.transformSync(snippet.code, {
    loader: snippet.lang,
    format: 'cjs',
    jsx: 'automatic',
  })
  const mod = { exports: {} as Record<string, unknown> }
  const snippetRequire = (id: string): unknown => {
    if (id in MODULES) return MODULES[id]
    // Never resolve the package itself through a possibly stale dist/.
    if (id === 'open-model-selector' || id.startsWith('open-model-selector/')) {
      throw new Error(`snippet "${name}" imports ${id}, which the claims test does not map`)
    }
    return require(id)
  }
  new Function('require', 'module', 'exports', code)(snippetRequire, mod, mod.exports)
  return mod.exports
}

interface DatasetFile {
  provider: string
  data: Record<string, unknown>[]
}

function loadDataset(): DatasetFile[] {
  const dir = new URL('../test-fixtures/dataset/', import.meta.url)
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as DatasetFile)
}

const typeOf = (
  normalize: (raw: Record<string, unknown>) => AnyModel,
  raw: Record<string, unknown>,
) => normalize(raw).type

describe('model-types', () => {
  const { defaultModelNormalizer } = utils

  // One specimen per row of the "What changed" table: [provider, raw, before, after].
  const rows: Array<[string, Record<string, unknown>, string, string]> = [
    ['vercel', { id: 'openai/gpt-4o-transcribe', type: 'transcription' }, 'text', 'asr'],
    ['vercel', { id: 'elevenlabs/eleven-v3', type: 'speech' }, 'text', 'tts'],
    [
      'vercel',
      {
        id: 'google/gemini-3-pro-image',
        type: 'language',
        modalities: { input: ['text', 'image'], output: ['text', 'image'] },
      },
      'text',
      'image',
    ],
    [
      'openrouter',
      { id: 'google/gemini-3-pro-image', architecture: { output_modalities: ['image', 'text'] } },
      'text',
      'image',
    ],
    [
      'openrouter',
      { id: 'openai/gpt-5.4-image-2', architecture: { output_modalities: ['image', 'text'] } },
      'text',
      'image',
    ],
    ['google-ai', { id: 'models/gemini-3-pro-image' }, 'text', 'image'],
    ['google-ai', { id: 'models/nano-banana-pro-preview' }, 'text', 'image'],
    ['google-ai', { id: 'models/gemini-3.5-transcribe' }, 'text', 'asr'],
    ['openai', { id: 'gpt-4o-transcribe', owned_by: 'system' }, 'text', 'asr'],
    ['mistral', { id: 'voxtral-mini-transcribe-3', type: 'base' }, 'text', 'asr'],
    [
      'groq',
      {
        id: 'canopylabs/orpheus-v1-english',
        input_modalities: ['text'],
        output_modalities: ['speech'],
      },
      'text',
      'tts',
    ],
    ['nvidia', { id: 'nvidia/ai-synthetic-video-detector' }, 'video', 'text'],
  ]

  it.each(rows)('%s: %j now resolves to its new type', (_provider, raw, _before, after) => {
    expect(typeOf(defaultModelNormalizer, raw)).toBe(after)
  })

  // Models the section says keep their 0.4.x type.
  const unchanged: Array<[Record<string, unknown>, string]> = [
    [{ id: 'openrouter/auto', architecture: { output_modalities: ['text', 'image'] } }, 'text'],
    [
      {
        id: 'google/gemini-3-pro-image-preview',
        architecture: { output_modalities: ['image', 'text'] },
      },
      'image',
    ],
    [{ id: 'baseten/bison-1', type: 'evaluation' }, 'text'],
    [{ id: 'openai/gpt-realtime', type: 'realtime' }, 'text'],
    [{ id: 'mistral-ocr-3', type: 'base' }, 'text'],
    [{ id: 'models/lyria-3.5' }, 'text'],
    [{ id: 'scaledown/extract-1', type: 'extraction' }, 'text'],
    [{ id: 'elevenlabs-music', type: 'music' }, 'text'],
    [{ id: 'elevenlabs-tts-multilingual-v2', type: 'music' }, 'tts'],
    [{ id: 'clef-api', type: 'decision' }, 'text'],
    [{ id: 'whisper-1' }, 'asr'],
    [{ id: 'tts-1' }, 'tts'],
    [{ id: 'bfl/flux-kontext-max', type: 'image' }, 'image'],
    [{ id: 'cartesia/sonic', type: 'audio' }, 'tts'],
    [{ id: 'openai/whisper-large-v3', type: 'transcribe' }, 'asr'],
  ]

  it.each(unchanged)('%j keeps its 0.4.x type %s', (raw, type) => {
    expect(typeOf(defaultModelNormalizer, raw)).toBe(type)
  })

  it('the "Keep the old behaviour" normalizer returns each moved model to text', () => {
    const { normalizer } = loadSnippet('model-types-keep') as {
      normalizer: (raw: Record<string, unknown>) => AnyModel
    }
    for (const [provider, raw, before] of rows) {
      // The detector is the one move the wrapper does not undo.
      if (provider === 'nvidia') continue
      expect(typeOf(normalizer, raw), JSON.stringify(raw)).toBe(before)
    }
    for (const [raw, type] of unchanged) {
      expect(typeOf(normalizer, raw), JSON.stringify(raw)).toBe(type)
    }
  })

  it('a dataset model that leaves text keeps the context length and per-token prices the text wrapper reads', () => {
    const { normalizer } = loadSnippet('model-types-keep') as {
      normalizer: (raw: Record<string, unknown>) => AnyModel
    }
    const dataset = loadDataset()
    const row = (provider: string, id: string) =>
      dataset.find((d) => d.provider === provider)!.data.find((raw) => raw.id === id)!
    type Fields = {
      context_length?: number
      pricing: { prompt?: number; completion?: number; cache_input?: number; input?: number }
    }
    // [raw, fields the moved model keeps with the same value as the text wrapper]
    const cases: Array<[Record<string, unknown>, string[]]> = [
      [row('groq', 'canopylabs/orpheus-v1-english'), ['context_length']],
      [
        row('openrouter', 'google/gemini-3-pro-image'),
        ['context_length', 'prompt', 'completion', 'cache_input'],
      ],
      [row('vercel', 'google/gemini-3-pro-image'), ['context_length', 'cache_input']],
    ]
    const get = (m: Fields, field: string) =>
      field === 'context_length' ? m.context_length : m.pricing[field as keyof Fields['pricing']]
    for (const [raw, kept] of cases) {
      const now = defaultModelNormalizer(raw) as unknown as Fields & { type: string }
      const old = normalizer(raw) as unknown as Fields & { type: string }
      expect(now.type).not.toBe('text')
      expect(old.type).toBe('text')
      for (const field of kept) {
        expect(typeof get(now, field), `${String(raw.id)} ${field}`).toBe('number')
        expect(get(now, field), `${String(raw.id)} ${field}`).toBe(get(old, field))
      }
    }
    // Groq's per-character prompt and cache price are not TTS prices.
    const orpheus = defaultModelNormalizer(row('groq', 'canopylabs/orpheus-v1-english'))
    expect((orpheus as unknown as Fields).pricing.input).toBeUndefined()
    expect((orpheus as unknown as Fields).pricing.cache_input).toBeUndefined()
  })

  it('a synthetic OpenRouter text+image model with an -image id keeps its per-token prices and context length as an image model', () => {
    const raw = {
      id: 'acme/foo-image',
      context_length: 32768,
      architecture: { output_modalities: ['image', 'text'] },
      pricing: {
        prompt: '0.000002',
        completion: '0.00001',
        input_cache_read: '0.0000002',
        input_cache_write: '0.0000004',
      },
    }
    const model = defaultModelNormalizer(raw)
    expect(model.type).toBe('image')
    if (model.type !== 'image') return
    expect(model.context_length).toBe(32768)
    expect(model.pricing).toMatchObject({
      prompt: 0.000002,
      completion: 0.00001,
      cache_input: 0.0000002,
      cache_write: 0.0000004,
    })
  })

  it('a synthetic Vercel text+image model with an image id keeps its context length and cache price, and its input/output are not read', () => {
    const raw = {
      id: 'acme/foo-image',
      type: 'language',
      context_window: 65536,
      modalities: { input: ['text'], output: ['text', 'image'] },
      pricing: { input: '0.000002', output: '0.000012', input_cache_read: '0.0000002' },
    }
    const model = defaultModelNormalizer(raw)
    expect(model.type).toBe('image')
    if (model.type !== 'image') return
    expect(model.context_length).toBe(65536)
    expect(model.pricing.cache_input).toBe(0.0000002)
    expect(model.pricing.prompt).toBeUndefined()
    expect(model.pricing.completion).toBeUndefined()
  })

  it('a synthetic Groq speech model keeps its context length, and its per-character prompt and cache price are not read', () => {
    const raw = {
      id: 'acme/speech-v1',
      context_length: 4000,
      output_modalities: ['speech'],
      pricing: { prompt: '0.000022', input_cache_read: '0.000011' },
    }
    const model = defaultModelNormalizer(raw)
    expect(model.type).toBe('tts')
    if (model.type !== 'tts') return
    expect(model.context_length).toBe(4000)
    expect(model.pricing.cache_input).toBeUndefined()
    expect(model.pricing.input).toBeUndefined()
  })

  it('a moved model reads its new fields from the top-level pricing object only, and the text wrapper reads metadata.pricing', () => {
    const { normalizer } = loadSnippet('model-types-keep') as {
      normalizer: (raw: Record<string, unknown>) => AnyModel
    }
    const raw = {
      id: 'acme/foo-image',
      architecture: { output_modalities: ['image', 'text'] },
      metadata: { pricing: { prompt: '0.000002', completion: '0.00001' } },
    }
    const now = defaultModelNormalizer(raw)
    expect(now.type).toBe('image')
    if (now.type !== 'image') return
    expect(now.pricing.prompt).toBeUndefined()
    expect(now.pricing.completion).toBeUndefined()
    const old = normalizer(raw)
    expect(old.type).toBe('text')
    if (old.type !== 'text') return
    expect(old.pricing.prompt).toBe(0.000002)
    expect(old.pricing.completion).toBe(0.00001)
  })

  it('an image model without per-token prices or a context length leaves the new fields undefined', () => {
    const model = defaultModelNormalizer({
      id: 'acme-image',
      type: 'image',
      model_spec: { pricing: { generation: { usd: 0.04 } } },
    })
    expect(model.type).toBe('image')
    if (model.type !== 'image') return
    expect(model.context_length).toBeUndefined()
    expect(model.pricing.prompt).toBeUndefined()
    expect(model.pricing.completion).toBeUndefined()
    expect(model.pricing.cache_input).toBeUndefined()
    expect(model.pricing.cache_write).toBeUndefined()
    expect(model.pricing.generation).toBe(0.04)
  })

  it('the contextLength snippet in "Am I affected?" reads the context length of a moved image model', () => {
    const { contextLength } = loadSnippet('model-types-context-length') as {
      contextLength: (model: AnyModel) => number | undefined
    }
    const moved = defaultModelNormalizer({
      id: 'acme/foo-image',
      context_length: 32768,
      architecture: { output_modalities: ['image', 'text'] },
    })
    expect(moved.type).toBe('image')
    expect(contextLength(moved)).toBe(32768)
    expect(
      contextLength(defaultModelNormalizer({ id: 'acme/plain-chat', context_length: 1000 })),
    ).toBe(1000)
  })

  it('the wrapper shows no price for speech and transcription models priced per character or per second, as 0.4.x', () => {
    const { normalizer } = loadSnippet('model-types-keep') as {
      normalizer: (raw: Record<string, unknown>) => AnyModel
    }
    const UNIT_KEYS = [
      'speech_input_character_cost',
      'speech_output_cost_per_second',
      'transcription_duration_cost_per_second',
    ]
    const priced: string[] = []
    let checked = 0
    for (const { provider, data } of loadDataset()) {
      for (const raw of data) {
        const p = raw.pricing as Record<string, unknown> | undefined
        if (!p || typeof p !== 'object') continue
        const perMinute =
          typeof p.transcribe === 'object' &&
          p.transcribe !== null &&
          'price_per_minute' in p.transcribe
        if (!perMinute && !UNIT_KEYS.some((k) => k in p)) continue
        const m = normalizer(raw) as unknown as { type: string; pricing?: Record<string, unknown> }
        if (m.type !== 'text') continue
        checked++
        if (Object.values(m.pricing ?? {}).some((v) => typeof v === 'number')) {
          priced.push(`${provider}: ${String(raw.id)}`)
        }
      }
    }
    expect(checked).toBeGreaterThan(0)
    expect(priced).toEqual([])
    // Groq Orpheus sends its per-character price as `prompt` with no unit key, so the
    // wrapper still shows it as a per-token price, as the prices section says.
    const orpheus = loadDataset()
      .find((d) => d.provider === 'groq')!
      .data.filter((raw) => String(raw.id).startsWith('canopylabs/orpheus'))
    expect(orpheus.length).toBeGreaterThan(0)
    for (const raw of orpheus) {
      const m = normalizer(raw) as unknown as { type: string; pricing: { prompt?: number } }
      expect(m.type).toBe('text')
      expect(typeof m.pricing.prompt, String(raw.id)).toBe('number')
    }
  })

  // The table's counts, checked against the committed provider dataset.
  const counts: Record<string, Record<string, number>> = {
    vercel: { 'text->asr': 18, 'text->tts': 20, 'text->image': 5 },
    openrouter: { 'text->image': 7 },
    'google-ai': { 'text->image': 6, 'text->asr': 2 },
    openai: { 'text->asr': 7 },
    mistral: { 'text->asr': 7 },
    groq: { 'text->tts': 2 },
    nvidia: { 'video->text': 1 },
  }

  it('the table counts match the dataset, and the wrapper undoes every move but one', () => {
    const { normalizer } = loadSnippet('model-types-keep') as {
      normalizer: (raw: Record<string, unknown>) => AnyModel
    }
    const seen: Record<string, Record<string, number>> = {}
    for (const { provider, data } of loadDataset()) {
      for (const raw of data) {
        const now = typeOf(defaultModelNormalizer, raw)
        const old = typeOf(normalizer, raw)
        if (now === old) continue
        const key = `${old}->${now}`
        seen[provider] = { ...seen[provider], [key]: (seen[provider]?.[key] ?? 0) + 1 }
      }
    }
    // The wrapper keeps the detector as text, so its move is not visible here.
    expect(seen).toEqual(
      Object.fromEntries(Object.entries(counts).filter(([provider]) => provider !== 'nvidia')),
    )

    const nvidia = loadDataset().find((d) => d.provider === 'nvidia')!.data
    const videos = nvidia.filter((raw) => typeOf(defaultModelNormalizer, raw) === 'video')
    expect(videos).toHaveLength(0)
    const detector = nvidia.find((raw) => raw.id === 'nvidia/ai-synthetic-video-detector')!
    expect(typeOf(defaultModelNormalizer, detector)).toBe('text')
  })
})

describe('provider', () => {
  const { defaultModelNormalizer } = utils
  const providerOf = (raw: Record<string, unknown>) => defaultModelNormalizer(raw).provider

  // The "Examples of the change" table: [raw, 0.5.0 provider].
  const examples: Array<[Record<string, unknown>, string]> = [
    [{ id: 'gpt-4o', owned_by: 'system' }, 'openai'],
    [{ id: 'acme-model-1', owned_by: 'system' }, ''],
    [{ id: 'ada:ft-example-2023-07-15-02-24-22', owned_by: 'user-REDACTED' }, ''],
    [{ id: 'gpt-oss-120b', owned_by: 'no-reply@sambanova.ai' }, 'openai'],
    [{ id: 'acme-model-1', owned_by: 'no-reply@sambanova.ai' }, ''],
    [{ id: 'models/gemini-2.5-flash', owned_by: 'google' }, 'google'],
    [{ id: '~anthropic/claude-opus-latest' }, 'anthropic'],
    [{ id: 'gpt-oss-120b', owned_by: 'Cerebras' }, 'cerebras'],
    [{ id: 'whisper-large-v3', owned_by: 'OpenAI' }, 'openai'],
    [{ id: 'allam-2-7b', owned_by: 'SDAIA' }, 'sdaia'],
    [{ id: 'Qwen/QwQ-32B' }, 'qwen'],
    [{ id: 'RunDiffusion/a' }, 'rundiffusion'],
    [{ id: 'Rundiffusion/b' }, 'rundiffusion'],
    [{ id: 'm', owned_by: 'Alibaba Cloud' }, 'alibaba-cloud'],
    [{ id: 'mystery-model' }, ''],
  ]

  it.each(examples)('%j has provider %j', (raw, provider) => {
    expect(providerOf(raw)).toBe(provider)
  })

  it('takes the ID prefix, then organization, then owned_by, then the family', () => {
    expect(providerOf({ id: 'acme/gpt-4o', organization: 'b', owned_by: 'c' })).toBe('acme')
    expect(providerOf({ id: 'gpt-4o', organization: 'b', owned_by: 'c' })).toBe('b')
    expect(providerOf({ id: 'gpt-4o', owned_by: 'c' })).toBe('c')
    expect(providerOf({ id: 'gpt-4o' })).toBe('openai')
    expect(providerOf({ id: 'models/x', organization: 'b' })).toBe('b')
  })

  it('never uses the values the section lists as not usable', () => {
    for (const v of [
      '',
      '  ',
      'system',
      'openai-internal',
      'models',
      'user-1',
      'user_1',
      'org-1',
      'org_1',
      'acct_1',
      'acct-1',
      'a@b.c',
    ]) {
      expect(providerOf({ id: 'mystery-model', owned_by: v }), v).toBe('')
      expect(providerOf({ id: 'mystery-model', organization: v }), v).toBe('')
    }
  })

  it('the family table holds the rows the section lists', () => {
    const familyOf = (id: string) => providerOf({ id })
    for (const id of [
      'gpt-x',
      'chatgpt-x',
      'o1',
      'o3-mini',
      'dall-e-3',
      'whisper-1',
      'tts-1',
      'tts-1-hd',
      'text-embedding-3-small',
      'text-embedding-ada-002',
      'omni-moderation-latest',
      'sora',
      'sora-2',
    ]) {
      expect(familyOf(id), id).toBe('openai')
    }
    for (const id of [
      'gemini-x',
      'gemma-x',
      'imagen-x',
      'veo-x',
      'lyria-x',
      'embedding-x',
      'aqa',
    ]) {
      expect(familyOf(id), id).toBe('google')
    }
    expect(familyOf('models/gemini-x')).toBe('google')
  })

  it('no catalog model gets an account id, an email or a placeholder as its provider', () => {
    let blank = 0
    for (const { data } of loadDataset()) {
      for (const raw of data) {
        const provider = providerOf(raw)
        if (provider === '') blank++
        expect(provider, String(raw.id)).toMatch(/^[a-z0-9.-]*$/)
        expect(provider, String(raw.id)).not.toMatch(/^(user|org|acct)[-_]|@|redacted|example/)
        expect(['system', 'openai-internal', 'models', 'unknown']).not.toContain(provider)
      }
    }
    // The section says some catalog models get ''.
    expect(blank).toBeGreaterThan(0)
  })

  it('the "What to do" normalizer names more families only when provider is empty', () => {
    const { normalizer } = loadSnippet('provider-families') as {
      normalizer: (raw: Record<string, unknown>) => AnyModel
    }
    expect(normalizer({ id: 'acme-1', owned_by: 'no-reply@example.com' }).provider).toBe('acme')
    expect(normalizer({ id: 'example-labs-2' }).provider).toBe('example-labs')
    expect(normalizer({ id: 'models/acme-1' }).provider).toBe('acme')
    expect(normalizer({ id: 'acme-1', owned_by: 'other' }).provider).toBe('other')
    expect(normalizer({ id: 'gpt-4o' }).provider).toBe('openai')
    expect(normalizer({ id: 'mystery-model' }).provider).toBe('')
  })
})

describe('display-names-and-context', () => {
  const { defaultModelNormalizer } = utils
  const nameOf = (raw: Record<string, unknown>) => defaultModelNormalizer(raw).name
  const contextOf = (raw: Record<string, unknown>) => {
    const model = defaultModelNormalizer(raw)
    return 'context_length' in model ? model.context_length : undefined
  }

  it('the example gives the display name', () => {
    expect(nameOf({ id: 'models/gemini-2.5-pro', display_name: 'Gemini 2.5 Pro' })).toBe(
      'Gemini 2.5 Pro',
    )
  })

  it('name takes model_spec.name, then name, then display_name, then the ID', () => {
    const raw = { id: 'acme-1', model_spec: { name: 'a' }, name: 'b', display_name: 'c' }
    expect(nameOf(raw)).toBe('a')
    expect(nameOf({ ...raw, model_spec: {} })).toBe('b')
    expect(nameOf({ id: 'acme-1', display_name: 'c' })).toBe('c')
    expect(nameOf({ id: 'acme-1' })).toBe('acme-1')
  })

  it('an empty display_name is skipped', () => {
    expect(nameOf({ id: 'acme-1', display_name: '' })).toBe('acme-1')
  })

  it('context_length takes the four fields in the listed order', () => {
    const spec = { availableContextTokens: 4 }
    expect(
      contextOf({
        id: 'acme-1',
        context_length: 1,
        context_window: 2,
        max_context_length: 3,
        model_spec: spec,
      }),
    ).toBe(1)
    expect(
      contextOf({ id: 'acme-1', context_window: 2, max_context_length: 3, model_spec: spec }),
    ).toBe(2)
    expect(contextOf({ id: 'acme-1', max_context_length: 3, model_spec: spec })).toBe(3)
    expect(contextOf({ id: 'acme-1', model_spec: spec })).toBe(4)
  })
})

describe('created-dates', () => {
  const { defaultModelNormalizer, clearSharedCreated } = utils
  const createdOf = (raw: Record<string, unknown>) => defaultModelNormalizer(raw).created

  it('the example takes released over created', () => {
    expect(createdOf({ id: 'acme/chat-1', released: 1745798400, created: 1755815280 })).toBe(
      1745798400,
    )
  })

  it('a model with neither field gets 0', () => {
    expect(createdOf({ id: 'acme-chat-1' })).toBe(0)
  })

  it('clearSharedCreated clears only 10 or more models that share one non-zero date', () => {
    const list = (n: number, created: number) =>
      Array.from({ length: n }, (_, i) => defaultModelNormalizer({ id: `acme-${i}`, created }))
    expect(clearSharedCreated(list(10, 42)).every((m) => m.created === 0)).toBe(true)
    const nine = list(9, 42)
    expect(clearSharedCreated(nine)).toBe(nine)
  })

  it('the table rows hold for the test catalog', () => {
    const dataset = loadDataset()
    const rows = (provider: string) => dataset.find((d) => d.provider === provider)!.data
    const normalized = (provider: string) =>
      clearSharedCreated(rows(provider).map((raw) => defaultModelNormalizer(raw)))

    const vercel = rows('vercel')
    expect(vercel.every((raw) => typeof raw.released === 'number')).toBe(true)
    expect(normalized('vercel').map((m) => m.created)).toEqual(vercel.map((raw) => raw.released))

    for (const provider of ['deepseek', 'google-ai', 'sambanova']) {
      expect(
        rows(provider).some((raw) => 'created' in raw),
        provider,
      ).toBe(false)
      expect(
        normalized(provider).every((m) => m.created === 0),
        provider,
      ).toBe(true)
    }
    for (const provider of ['mistral', 'nvidia']) {
      const values = new Set(rows(provider).map((raw) => raw.created))
      expect(values.size, provider).toBe(1)
      expect([...values][0], provider).not.toBe(0)
      expect(rows(provider).length, provider).toBeGreaterThanOrEqual(10)
      expect(
        normalized(provider).every((m) => m.created === 0),
        provider,
      ).toBe(true)
    }
  })

  it('the "What to do" normalizeResponse matches useModels on a shared date', () => {
    const { normalizeResponse } = loadSnippet('created-dates-normalize') as {
      normalizeResponse: (items: Record<string, unknown>[]) => AnyModel[]
    }
    const shared = Array.from({ length: 12 }, (_, i) => ({ id: `acme-${i}`, created: 42 }))
    expect(normalizeResponse(shared).map((m) => m.created)).toEqual(Array(12).fill(0))
    const distinct = shared.map((raw, i) => ({ ...raw, created: 42 + i }))
    expect(normalizeResponse(distinct).map((m) => m.created)).toEqual(
      distinct.map((raw) => raw.created),
    )
  })

  it('the "What to do" newestFirst gives the same order as the "Newest" sort', async () => {
    const { newestFirst } = loadSnippet('created-dates-sort') as {
      newestFirst: (a: AnyModel, b: AnyModel) => number
    }
    const { compareNewest } = await import('../src/components/model-sort')
    const models = [
      { id: 'z', name: 'Zed', created: 0 },
      { id: 'five', name: '', created: 5 },
      { id: 'a', name: 'Abe', created: 0 },
      { id: 'nine', name: 'Nine', created: 9 },
      { id: 'b', name: '', created: 0 },
    ].map((m) => defaultModelNormalizer(m))
    const ids = (cmp: (a: AnyModel, b: AnyModel) => number) =>
      [...models].sort(cmp).map((m) => m.id)
    expect(ids(newestFirst)).toEqual(['nine', 'five', 'a', 'b', 'z'])
    expect(ids(newestFirst)).toEqual(ids(compareNewest))
  })
})

describe('deprecation-dates', () => {
  const { defaultModelNormalizer, isDeprecated } = utils
  const dateOf = (raw: Record<string, unknown>) => defaultModelNormalizer(raw).deprecation?.date
  // The catalog's capture instant. Every claim about past or future is pinned to it.
  const CAPTURE = Date.parse('2026-12-08T00:00:00Z')

  it('takes the five fields in the listed order', () => {
    const raw = {
      id: 'acme-1',
      model_spec: { deprecation: { date: 'a' } },
      shutdown_date: 'b',
      expiration_date: 'c',
      deprecated_at: 1798675200000,
      deprecation: 'e',
    }
    expect(dateOf(raw)).toBe('a')
    expect(dateOf({ ...raw, model_spec: {} })).toBe('b')
    expect(dateOf({ ...raw, model_spec: {}, shutdown_date: null })).toBe('c')
    expect(dateOf({ ...raw, model_spec: {}, shutdown_date: null, expiration_date: '' })).toBe(
      '2026-12-31T00:00:00.000Z',
    )
    expect(dateOf({ id: 'acme-1', deprecation: 'e' })).toBe('e')
    expect(dateOf({ id: 'acme-1', deprecation: { date: 'e' } })).toBe('e')
    expect(dateOf({ id: 'acme-1', shutdown_date: 'not a date' })).toBe('not a date')
    expect(dateOf({ id: 'acme-1', shutdown_date: null, deprecation: null })).toBeUndefined()
    // 0.4.x gave { date: '' } here; 0.5.0 skips an empty date.
    expect(dateOf({ id: 'acme-1', model_spec: { deprecation: { date: '' } } })).toBeUndefined()
  })

  it('a date-only string is past one millisecond after 00:00 UTC on its day', () => {
    expect(isDeprecated('2026-12-08', CAPTURE)).toBe(false)
    expect(isDeprecated('2026-12-08', CAPTURE + 1)).toBe(true)
    expect(isDeprecated('not a date', CAPTURE + 1)).toBe(false)
  })

  it('the table rows and the earliest dates hold for the test catalog', () => {
    const counts: Record<string, number> = {}
    const dates: Record<string, string[]> = {}
    for (const { provider, data } of loadDataset()) {
      for (const raw of data) {
        if (raw.model_spec) continue
        const date = dateOf(raw)
        if (date === undefined) continue
        counts[provider] = (counts[provider] ?? 0) + 1
        ;(dates[provider] ??= []).push(date)
      }
    }
    expect(counts).toEqual({ openai: 47, openrouter: 20, vercel: 7 })
    expect(Object.values(counts).reduce((a, b) => a + b)).toBe(74)
    const all = Object.values(dates).flat()
    expect(all.filter((d) => isDeprecated(d, CAPTURE))).toEqual([])
    expect(dates.openrouter.sort()[0]).toBe('2026-12-08')
    expect(dates.openai.sort()[0]).toBe('2026-12-11')
    expect(all.every((d) => d >= '2026-12-08')).toBe(true)
  })

  it('the "What to do" pastIds flags only past dates by the given now', () => {
    const { pastIds } = loadSnippet('deprecation-dates-past') as {
      pastIds: (models: AnyModel[], now?: number) => Set<string>
    }
    const models = [
      defaultModelNormalizer({ id: 'acme-past', shutdown_date: '2026-12-07' }),
      defaultModelNormalizer({ id: 'acme-today', shutdown_date: '2026-12-08' }),
      defaultModelNormalizer({ id: 'acme-bad', shutdown_date: 'soon' }),
      defaultModelNormalizer({ id: 'acme-none' }),
    ]
    expect([...pastIds(models, CAPTURE)]).toEqual(['acme-past'])
    expect([...pastIds(models, CAPTURE + 1)]).toEqual(['acme-past', 'acme-today'])
  })

  it('the "Keep the old behaviour" normalizer keeps only model_spec dates', () => {
    const { normalizer } = loadSnippet('deprecation-dates-keep') as {
      normalizer: (raw: Record<string, unknown>) => AnyModel
    }
    expect(normalizer({ id: 'acme-1', shutdown_date: '2027-01-14' }).deprecation).toBeUndefined()
    expect(normalizer({ id: 'acme-1', deprecated_at: 1798675200000 })).not.toHaveProperty(
      'deprecation',
    )
    expect(
      normalizer({ id: 'acme-1', model_spec: { deprecation: { date: '2027-01-22' } } }).deprecation,
    ).toEqual({ date: '2027-01-22' })
  })
})

describe('prices', () => {
  const { defaultModelNormalizer, formatPrice } = utils
  const { inputPrice } = loadSnippet('prices-input') as {
    inputPrice: (model: AnyModel) => number | undefined
  }
  const price = (raw: Record<string, unknown>) => inputPrice(defaultModelNormalizer(raw))
  const pricing = (raw: Record<string, unknown>) =>
    (defaultModelNormalizer(raw) as unknown as { pricing: Record<string, unknown> }).pricing
  const together = (prices: Record<string, unknown>) => ({ hourly: 0, finetune: 0, ...prices })

  it('maps input/output fields as the table says', () => {
    expect(
      pricing({
        id: 'acme/text-1',
        type: 'language',
        pricing: {
          input: '0.000001',
          output: '0.000002',
          input_cache_read: '0.0000001',
          input_cache_write: '0.0000003',
        },
      }),
    ).toEqual({ prompt: 1e-6, completion: 2e-6, cache_input: 1e-7, cache_write: 3e-7 })
    expect(
      pricing({
        id: 'acme/text-2',
        type: 'chat',
        pricing: together({ cached_input: 0.1, input: 1 }),
      }).cache_input,
    ).toBeCloseTo(1e-7, 15)
    expect(
      pricing({
        id: 'acme/embed-1',
        type: 'embedding',
        pricing: { input: '0.00000002', output: '0.00000004' },
      }),
    ).toEqual({ input: 2e-8, output: 4e-8 })
    expect(
      pricing({
        id: 'acme/tts-1',
        type: 'speech',
        pricing: { input: '0.0000005', output: '0.000009' },
      }),
    ).toEqual({ input: 5e-7 })
    expect(
      pricing({ id: 'acme/rerank-1', type: 'reranking', pricing: { input: '0.00000002' } }).prompt,
    ).toBe(2e-8)
    expect(
      pricing({
        id: 'acme/image-1',
        type: 'image',
        pricing: {
          input: '0.000001',
          output: '0.000002',
          input_cache_read: '0.0000001',
          input_cache_write: '0.0000003',
        },
      }),
    ).toEqual({ cache_input: 1e-7, cache_write: 3e-7 })
    expect(
      pricing({
        id: 'acme/tts-2',
        type: 'speech',
        pricing: {
          input: '0.0000005',
          input_cache_read: '0.0000001',
          input_cache_write: '0.0000003',
        },
      }),
    ).toEqual({ input: 5e-7, cache_input: 1e-7 })
  })

  it('image models read prompt/completion pricing as text models do, and inputPrice returns it', () => {
    const raw = {
      id: 'acme/image-2',
      type: 'image',
      pricing: { prompt: '0.000002', completion: '0.00001', cache_input: '0.0000002' },
    }
    expect(pricing(raw)).toEqual({ prompt: 2e-6, completion: 1e-5, cache_input: 2e-7 })
    expect(price(raw)).toBe(2e-6)
  })

  it('the unit follows the keys, not the value type', () => {
    expect(price({ id: 'acme/t-1', type: 'chat', pricing: together({ input: 0.6 }) })).toBe(6e-7)
    expect(price({ id: 'acme/t-2', type: 'chat', pricing: together({ input: '0.6' }) })).toBe(6e-7)
    expect(price({ id: 'acme/t-3', type: 'chat', pricing: { input: 0.6, hourly: 0 } })).toBe(6e-7)
    expect(price({ id: 'acme/v-1', type: 'language', pricing: { input: '0.00000012' } })).toBe(
      1.2e-7,
    )
    expect(price({ id: 'acme/v-2', type: 'language', pricing: { input: 1.2e-7 } })).toBe(1.2e-7)
  })

  it('Venice model_spec pricing wins, and tiered, regional and fast prices are not read', () => {
    expect(
      price({
        id: 'acme/e-1',
        type: 'embedding',
        pricing: { input: '0.000009' },
        model_spec: { pricing: { input: { usd: 0.1 } } },
      }),
    ).toBeCloseTo(1e-7, 15)
    expect(
      price({
        id: 'acme/v-3',
        type: 'language',
        pricing: {
          input: '0.000001',
          regional: { eu: { input: '0.000009' } },
          fast: { input: '0.000009' },
        },
      }),
    ).toBe(1e-6)
  })

  it('all-zero input/output is unknown unless the ID marks the model free', () => {
    const zero = { input: '0', output: '0', input_cache_read: '0.0000001' }
    expect(pricing({ id: 'acme/model', type: 'language', pricing: zero })).toEqual({
      prompt: undefined,
      completion: undefined,
      cache_input: undefined,
      cache_write: undefined,
    })
    expect(formatPrice(price({ id: 'acme/model', type: 'language', pricing: zero }))).toBe('—')
    expect(
      price({ id: 'acme/model', type: 'chat', pricing: together({ input: 0, output: 0 }) }),
    ).toBe(undefined)
    for (const id of [
      'acme/model-free',
      'acme/model:free',
      'acme/model-free-2',
      'acme/model:free.1',
    ]) {
      expect(price({ id, type: 'language', pricing: zero }), id).toBe(0)
      expect(formatPrice(price({ id, type: 'language', pricing: zero }))).toBe('Free')
    }
    expect(price({ id: 'acme/freeform', type: 'language', pricing: zero })).toBeUndefined()
    expect(price({ id: 'acme/model-freebie', type: 'language', pricing: zero })).toBeUndefined()
  })

  it('a negative price is undefined, and prompt/completion zero still means free', () => {
    const router = pricing({ id: 'acme/router', pricing: { prompt: '-1', completion: '-1' } })
    expect(router.prompt).toBeUndefined()
    expect(router.completion).toBeUndefined()
    expect(formatPrice(-1)).toBe('—')
    expect(price({ id: 'acme/m-1', metadata: { pricing: { prompt: -1 } } })).toBeUndefined()
    expect(price({ id: 'acme/c-1', cost: { prompt: '-1' } })).toBeUndefined()
    expect(
      price({ id: 'acme/io-1', type: 'language', pricing: { input: '-1', output: '0.000001' } }),
    ).toBeUndefined()
    expect(price({ id: 'acme/model', pricing: { prompt: '0', completion: '0' } })).toBe(0)
  })

  it('the not-priced list stays unpriced', () => {
    const unpriced: Array<Record<string, unknown>> = [
      {
        id: 'acme/s-1',
        type: 'speech',
        pricing: { input: '0.00008', speech_input_character_cost: '0.00008' },
      },
      {
        id: 'acme/s-2',
        type: 'speech',
        pricing: { input: '0.00008', speech_output_cost_per_second: '0.0025' },
      },
      { id: 'acme/a-1', type: 'audio', pricing: together({ input: 20, output: 0 }) },
      {
        id: 'acme/o-1',
        output_modalities: ['speech'],
        pricing: { prompt: '0.000022', completion: '0' },
      },
    ]
    for (const raw of unpriced) {
      expect(defaultModelNormalizer(raw).type, String(raw.id)).toBe('tts')
      expect(price(raw), String(raw.id)).toBeUndefined()
    }
    const asr = defaultModelNormalizer({
      id: 'acme/stt-1',
      type: 'transcription',
      pricing: { input: '0', transcription_duration_cost_per_second: '0.00005' },
    }) as unknown as { type: string; pricing: { per_audio_second?: number } }
    expect(asr.type).toBe('asr')
    expect(asr.pricing.per_audio_second).toBeUndefined()
    const image = defaultModelNormalizer({
      id: 'acme/image-1',
      type: 'image',
      pricing: { image: '0.04' },
    }) as unknown as { type: string; pricing: { generation?: number } }
    expect(image.type).toBe('image')
    expect(image.pricing.generation).toBeUndefined()
    const tokenImage = defaultModelNormalizer({
      id: 'acme/image-2',
      type: 'image',
      pricing: { input: '0.000005', output: '0.000038' },
    }) as unknown as { type: string; pricing: Record<string, unknown> }
    expect(tokenImage.type).toBe('image')
    expect(Object.values(tokenImage.pricing).filter((v) => v !== undefined)).toEqual([])
    const tokenAsr = defaultModelNormalizer({
      id: 'acme/stt-2',
      type: 'transcription',
      pricing: { input: '0.000002', output: '0.000012' },
    }) as unknown as { type: string; pricing: { per_audio_second?: number } }
    expect(tokenAsr.type).toBe('asr')
    expect(tokenAsr.pricing.per_audio_second).toBeUndefined()
    const megapixel = defaultModelNormalizer({
      id: 'acme/image-3',
      type: 'image',
      pricing: {
        hourly: 0,
        finetune: 0,
        input: 0,
        output: 0,
        image_pixel: { price_per_megapixel: 0.025 },
      },
    }) as unknown as { type: string; pricing: Record<string, unknown> }
    expect(megapixel.type).toBe('image')
    expect(Object.values(megapixel.pricing).filter((v) => v !== undefined)).toEqual([])
  })
})

describe('malformed-responses', () => {
  const { defaultModelNormalizer } = utils
  const { responseExtractor } = loadSnippet('malformed-responses-extractor') as {
    responseExtractor: (body: Record<string, unknown> | unknown[]) => Record<string, unknown>[]
  }
  const { normalizeEach } = loadSnippet('malformed-responses-normalize-each') as {
    normalizeEach: (items: unknown[]) => AnyModel[]
  }
  const pricing = (raw: Record<string, unknown>) =>
    (defaultModelNormalizer(raw) as unknown as { pricing: Record<string, unknown> }).pricing

  it('reads string usd prices as numbers', () => {
    expect(
      pricing({
        id: 'acme-image-1',
        type: 'image',
        model_spec: {
          pricing: {
            generation: { usd: '0.04' },
            upscale: { '2x': { usd: '0.02' } },
            resolutions: { '1K': { usd: '0.18' } },
          },
        },
      }),
    ).toEqual({
      generation: 0.04,
      upscale_2x: 0.02,
      upscale_4x: undefined,
      resolutions: { '1K': 0.18 },
    })
    expect(
      pricing({
        id: 'acme-stt-1',
        type: 'asr',
        model_spec: { pricing: { per_audio_second: { usd: '0.006' } } },
      }).per_audio_second,
    ).toBe(0.006)
  })

  it('gives no text, embedding or TTS price for a usd that is null or not numeric', () => {
    expect(
      pricing({
        id: 'acme-chat-1',
        type: 'text',
        model_spec: { pricing: { input: { usd: null }, output: { usd: 'n/a' } } },
      }),
    ).toMatchObject({ prompt: undefined, completion: undefined })
    expect(
      pricing({
        id: 'acme-embed-1',
        type: 'embedding',
        model_spec: { pricing: { input: { usd: null }, output: { usd: 'n/a' } } },
      }),
    ).toEqual({ input: undefined, output: undefined })
    expect(
      pricing({ id: 'acme-tts-1', type: 'tts', model_spec: { pricing: { input: { usd: null } } } })
        .input,
    ).toBeUndefined()
  })

  it('leaves out a resolution whose usd is null or not numeric', () => {
    expect(
      pricing({
        id: 'acme-image-2',
        type: 'image',
        model_spec: {
          pricing: {
            resolutions: { '1K': { usd: null }, '2K': { usd: 'n/a' }, '4K': { usd: 0.3 } },
          },
        },
      }).resolutions,
    ).toEqual({ '4K': 0.3 })
  })

  it('keeps a finite numeric id as a string and treats NaN, Infinity and blank ids as missing', () => {
    expect(defaultModelNormalizer({ id: 42 }).id).toBe('42')
    expect(defaultModelNormalizer({ id: NaN, model_id: 'acme-chat-1' }).id).toBe('acme-chat-1')
    for (const id of [NaN, Infinity, '   ', { name: 'acme' }]) {
      expect(() => defaultModelNormalizer({ id })).toThrow('Model missing required id field')
    }
  })

  it('gives no price for an infinite or blank usd', () => {
    for (const usd of ['Infinity', '1e400', '   ']) {
      expect(
        pricing({
          id: 'acme-image-3',
          type: 'image',
          model_spec: { pricing: { generation: { usd } } },
        }).generation,
      ).toBeUndefined()
      expect(
        pricing({ id: 'acme-chat-2', type: 'text', model_spec: { pricing: { input: { usd } } } })
          .prompt,
      ).toBeUndefined()
    }
  })

  it('gives an empty provider for an object owned_by or organization', () => {
    expect(defaultModelNormalizer({ id: 'acme-chat-1', owned_by: { name: 'acme' } }).provider).toBe(
      '',
    )
    expect(
      defaultModelNormalizer({ id: 'acme-chat-1', organization: { name: 'acme' } }).provider,
    ).toBe('')
  })

  it('the extractor snippet sets id from name when id is missing', () => {
    const items = responseExtractor({
      models: [{ name: 'acme-chat-1' }, { id: 7 }, { id: 'acme-chat-2', name: 'Chat 2' }],
    })
    expect(items.map((item) => item.id)).toEqual(['acme-chat-1', 7, 'acme-chat-2'])
    expect(items.map((raw) => defaultModelNormalizer(raw).id)).toEqual([
      'acme-chat-1',
      '7',
      'acme-chat-2',
    ])
  })

  it('the normalize-each snippet skips items that cannot be normalized', () => {
    expect(
      normalizeEach([{ id: 'acme-chat-1' }, { name: 'acme-chat-2' }, null, 'acme', [1]]).map(
        (m) => m.id,
      ),
    ).toEqual(['acme-chat-1'])
  })

  it('quotes the messages useModels uses', () => {
    const hook = readFileSync(new URL('../src/hooks/use-models.ts', import.meta.url), 'utf8')
    const section = MIGRATION.slice(
      MIGRATION.indexOf('<a id="malformed-responses">'),
      MIGRATION.indexOf('<a id="toolbar-keyboard">'),
    )
    const error =
      'models in the response could be normalized. Each item needs an "id" (a non-empty string or a finite number), and the normalizer must not throw.'
    expect(hook).toContain(`None of the \${total} ${error}`)
    expect(section).toContain(`None of the 3 ${error}`)
    expect(hook).toContain('models that could not be normalized.`')
    expect(section).toContain('Skipped 1 of 3 models that could not be normalized.')
    expect(hook).toContain("'Invalid response: responseExtractor must return an array'")
    expect(section).toContain('Invalid response: responseExtractor must return an array')
  })
})

describe('to-num', () => {
  const { toNum, defaultModelNormalizer } = utils
  const { oldToNum } = loadSnippet('to-num-keep') as {
    oldToNum: (v: unknown) => number | undefined
  }

  it('returns undefined for a boolean and for infinite values', () => {
    expect(toNum(true)).toBeUndefined()
    expect(toNum(false)).toBeUndefined()
    expect(toNum(Infinity)).toBeUndefined()
    expect(toNum(-Infinity)).toBeUndefined()
    expect(toNum('Infinity')).toBeUndefined()
    expect(toNum('42')).toBe(42)
  })

  it('a boolean created is unknown', () => {
    expect(defaultModelNormalizer({ id: 'acme-1', created: true }).created).toBe(0)
  })

  it('the old function turns true into 1 and Infinity into Infinity', () => {
    expect(oldToNum(true)).toBe(1)
    expect(oldToNum('Infinity')).toBe(Infinity)
    expect(oldToNum('42')).toBe(42)
  })
})

describe('epoch-dates', () => {
  const { defaultModelNormalizer, isDeprecated } = utils
  const { normalizer } = loadSnippet('epoch-dates-keep') as {
    normalizer: (raw: Record<string, unknown>) => AnyModel
  }
  const secs = Date.UTC(2025, 0, 1) / 1000
  const NOW = Date.UTC(2026, 0, 1)

  it('reads 9 to 11 digits as seconds and 12 to 14 digits as milliseconds', () => {
    expect(String(secs)).toBe('1735689600')
    expect(isDeprecated('1735689600', NOW)).toBe(true)
    expect(isDeprecated(String(Date.UTC(2027, 0, 1) / 1000), NOW)).toBe(false)
    expect(isDeprecated(String(secs * 1000), NOW)).toBe(true)
    expect(isDeprecated(String(Date.UTC(2027, 0, 1)), NOW)).toBe(false)
    expect(formatDeprecationDate('1735689600')).toBe('2025-01-01')
  })

  it('other strings take the 0.5.0 path', () => {
    expect(isDeprecated('2025', NOW)).toBe(true)
    expect(isDeprecated('12345678', NOW)).toBe(false)
    expect(formatDeprecationDate('12345678')).toBe('12345678')
  })

  it('keeps a number of 9 to 14 digits as its digit string', () => {
    expect(
      defaultModelNormalizer({ id: 'acme-1', deprecation: { date: secs } }).deprecation,
    ).toEqual({
      date: '1735689600',
    })
    expect(defaultModelNormalizer({ id: 'acme-1', shutdown_date: secs }).deprecation).toEqual({
      date: '1735689600',
    })
    expect(
      defaultModelNormalizer({ id: 'acme-1', model_spec: { deprecation: { date: secs } } })
        .deprecation,
    ).toEqual({ date: '1735689600' })
    expect(defaultModelNormalizer({ id: 'acme-1', deprecation: { date: 12345 } }).deprecation).toBe(
      undefined,
    )
  })

  it('deprecated_at still becomes an ISO string', () => {
    expect(
      defaultModelNormalizer({ id: 'acme-1', deprecated_at: 1798675200000 }).deprecation,
    ).toEqual({ date: '2026-12-31T00:00:00.000Z' })
  })

  it('the keep-the-old-behaviour normalizer drops a digit-only date', () => {
    expect(normalizer({ id: 'acme-1', deprecation: { date: secs } }).deprecation).toBeUndefined()
    expect(normalizer({ id: 'acme-1', shutdown_date: '2027-01-14' }).deprecation).toEqual({
      date: '2027-01-14',
    })
  })
})

describe('unknown-values', () => {
  const { defaultModelNormalizer } = utils
  const { normalizer } = loadSnippet('unknown-values-keep') as {
    normalizer: (raw: Record<string, unknown>) => AnyModel
  }
  const contextOf = (m: AnyModel) => ('context_length' in m ? m.context_length : undefined)

  it('a context length of 0, a negative one or Infinity is unknown', () => {
    for (const v of [0, '0', -1, Infinity]) {
      expect(contextOf(defaultModelNormalizer({ id: 'acme-1', context_length: v }))).toBeUndefined()
    }
  })

  it('a field that is not positive and finite is skipped', () => {
    expect(
      contextOf(defaultModelNormalizer({ id: 'acme-1', context_length: 0, context_window: 8192 })),
    ).toBe(8192)
  })

  it('an Infinity created is 0', () => {
    expect(defaultModelNormalizer({ id: 'acme-1', created: Infinity }).created).toBe(0)
  })

  it('a whitespace-only name is skipped', () => {
    const raw = { id: 'acme-1', model_spec: { name: ' ' }, name: '\t', display_name: 'Acme One' }
    expect(defaultModelNormalizer(raw).name).toBe('Acme One')
    expect(defaultModelNormalizer({ id: 'acme-1', name: '  ' }).name).toBe('acme-1')
  })

  it('59 models of the catalog lose a context length of 0', () => {
    let count = 0
    for (const file of loadDataset()) {
      for (const raw of file.data) {
        const m = defaultModelNormalizer(raw)
        const before = [raw.context_length, raw.context_window, raw.max_context_length].find(
          (v) => v !== undefined && v !== null && v !== '',
        )
        if ('context_length' in m && m.context_length === undefined && Number(before) === 0) count++
      }
    }
    expect(count).toBe(59)
  })

  it('the keep-the-old-behaviour normalizer puts context_length 0 back', () => {
    expect(contextOf(normalizer({ id: 'acme-1', context_length: 0 }))).toBe(0)
    expect(contextOf(normalizer({ id: 'acme-1', context_length: 4096 }))).toBe(4096)
  })
})

describe('embedding-prices', () => {
  const { defaultModelNormalizer } = utils
  const pricing = (raw: Record<string, unknown>) =>
    (defaultModelNormalizer(raw) as unknown as { pricing: Record<string, unknown> }).pricing

  it('an embedding model reads prompt and completion as input and output', () => {
    expect(
      pricing({
        id: 'acme/embed-2',
        type: 'embedding',
        pricing: { prompt: '0.0000001', completion: '0.0000002' },
      }),
    ).toEqual({ input: 1e-7, output: 2e-7 })
  })

  it('a model_id that marks the model free keeps its 0 prices', () => {
    expect(
      pricing({
        id: 'x',
        model_id: 'acme/m:free',
        type: 'chat',
        pricing: { input: '0', output: '0' },
      }),
    ).toMatchObject({ prompt: 0, completion: 0 })
  })

  it('a negative price next to a 0 leaves the model without a price', () => {
    expect(pricing({ id: 'acme/m', type: 'chat', pricing: { input: '0', output: '-1' } })).toEqual({
      prompt: undefined,
      completion: undefined,
      cache_input: undefined,
      cache_write: undefined,
    })
  })
})

describe('flux-image-to-video', () => {
  const { defaultModelNormalizer, inferTypeFromId } = utils

  it('a flux id with -to-video is video, and a flux image id stays image', () => {
    expect(inferTypeFromId('flux-pro-image-to-video')).toBe('video')
    expect(inferTypeFromId('flux-3-text-to-video')).toBe('video')
    expect(inferTypeFromId('flux-1.1-pro')).toBe('image')
    expect(inferTypeFromId('flux-dev')).toBe('image')
    expect(inferTypeFromId('flux-pro-image-to-image')).toBe('image')
    expect(inferTypeFromId('flux-dev-text-to-image')).toBe('image')
  })

  it('a type-less flux video model normalizes to video, and the catalog keeps its types', () => {
    expect(defaultModelNormalizer({ id: 'acme/flux-pro-image-to-video' }).type).toBe('video')
    const venice = loadDataset().find((d) => d.provider === 'venice')!.data
    const raw = venice.find((r) => r.id === 'flux-3-image-to-video')!
    expect(defaultModelNormalizer(raw).type).toBe('video')
  })
})

describe('price-padding', () => {
  const { formatPrice } = utils
  const { formatPricePadded } = loadSnippet('price-padding-keep') as {
    formatPricePadded: (value: string | number | undefined | null) => string
  }

  it('the table shows trimmed output', () => {
    expect(formatPrice(7.5e-9)).toBe('$0.0075')
    expect(formatPrice(9.99e-9)).toBe('$0.00999')
    expect(formatPrice(1.25e-10)).toBe('$0.000125')
    expect(formatPrice(5e-7)).toBe('$0.50')
    expect(formatPrice(3e-6)).toBe('$3.00')
  })

  it('the wrapper restores the 0.5.0 text', () => {
    expect(formatPricePadded(7.5e-9)).toBe('$0.007500')
    expect(formatPricePadded(9.99e-9)).toBe('$0.009990')
    expect(formatPricePadded(1.25e-10)).toBe('$0.000125')
    expect(formatPricePadded(5e-7)).toBe('$0.50')
    expect(formatPricePadded(3e-6)).toBe('$3.00')
    expect(formatPricePadded(0)).toBe('Free')
    expect(formatPricePadded(undefined)).toBe('—')
  })
})

// The list sections below render `ModelList` to a string, as a server render does.
// With no layout pass the list keeps its first-render guess of a 300 px viewport, so
// above FULL_RENDER_MAX rows the markup holds the first window, as a browser's first
// render does. jsdom (0 px high, every row) is covered by the component tests, and
// scrolling the window by `src/components/model-list.window.stories.tsx`.
const { JSDOM } = require('jsdom') as {
  JSDOM: new (html: string) => { window: { document: Document } }
}

function listModel(i: number): AnyModel {
  return {
    id: `acme/model-${i}`,
    name: `Model ${i}`,
    provider: 'acme',
    created: 1700000000,
    type: 'text',
    is_favorite: false,
    pricing: {},
  }
}

/** Renders the list with the system row, `favorites` favourite rows and `others` other rows. */
function renderList(
  favorites: number,
  others: number,
  showEmpty = false,
  system = true,
  ids: string[] = [],
  value?: string,
): Document {
  const models = Array.from({ length: favorites + others }, (_, i) => ({
    ...listModel(i),
    is_favorite: i < favorites,
    ...(ids[i] !== undefined && { id: ids[i] }),
  }))
  const rows: ListRow[] = [
    ...(system ? [{ kind: 'system' } as const] : []),
    ...models.map(
      (model, i) => ({ kind: 'model', model, group: i < favorites ? 'favorites' : 'all' }) as const,
    ),
  ]
  // React 18 warns that useLayoutEffect does nothing on the server; nothing else may log.
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const html = renderToString(
      createElement(ModelList, {
        id: 'l',
        rows,
        optionIndexes: new Map(models.map((m, i) => [m.id, i])),
        activeIndex: 0,
        setActiveValue: () => {},
        onKeyDown: () => {},
        inputRef: { current: null },
        scrollRequest: 0,
        value,
        pastIds: new Set<string>(),
        onSelect: () => {},
        onToggleFavorite: () => {},
        emptyText: 'No model found.',
        showEmpty,
        showSeparator: true,
      }),
    )
    for (const call of error.mock.calls) expect(String(call[0])).toMatch(/useLayoutEffect/)
    return new JSDOM(`<!doctype html><body>${html}</body>`).window.document
  } finally {
    error.mockRestore()
  }
}

const PACKAGE_JSON = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as Record<string, Record<string, string> | undefined>

describe('cmdk-peer', () => {
  it('the peer dependencies are @radix-ui/react-popover, react and react-dom', () => {
    expect(Object.keys(PACKAGE_JSON.peerDependencies ?? {}).sort()).toEqual([
      '@radix-ui/react-popover',
      'react',
      'react-dom',
    ])
  })

  it('no dependency field names cmdk', () => {
    for (const field of [
      'dependencies',
      'devDependencies',
      'peerDependencies',
      'optionalDependencies',
    ]) {
      expect(Object.keys(PACKAGE_JSON[field] ?? {}), field).not.toContain('cmdk')
    }
  })
})

/** `[old, new]` from rows of a markdown table whose cells hold `[cmdk-*]`/`[data-value]` and `[data-oms-*]`. */
function hookPairs(markdown: string, oldFirst: boolean): Array<[string, string]> {
  const pairs: Array<[string, string]> = []
  for (const line of markdown.split('\n')) {
    const cells = [...line.matchAll(/`\[((?:cmdk-|data-)[a-z-]+)\]`/g)].map((m) => m[1])
    if (cells.length !== 2) continue
    const [a, b] = oldFirst ? cells : [cells[1], cells[0]]
    if (!b.startsWith('data-oms-') || a.startsWith('data-oms-')) continue
    pairs.push([a, b])
  }
  return pairs.sort()
}

describe('style-hooks', () => {
  const section = MIGRATION.slice(
    MIGRATION.indexOf('<a id="style-hooks">'),
    MIGRATION.indexOf('<a id="removed-hooks">'),
  )
  const pairs = hookPairs(section, true)

  it('the table maps the ten 0.5.0 hooks, and the aliases-removed table maps the same ten', () => {
    expect(pairs).toHaveLength(10)
    const removed = MIGRATION.slice(MIGRATION.indexOf('<a id="aliases-removed">'))
    expect(hookPairs(removed.slice(0, removed.indexOf('\n### Am I affected?')), true)).toEqual(
      pairs,
    )
  })

  it('the README lists every new hook and no alias', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
    const styling = readme.slice(readme.indexOf('#### Styling hooks'))
    const table = styling.slice(0, styling.indexOf('\n#', 5))
    const hooks = [...table.matchAll(/^\| .*? \| `\[(data-oms-[a-z-]+)\]`\s*\|$/gm)].map(
      (m) => m[1],
    )
    expect(hooks.sort()).toEqual(
      [...pairs.map(([, hook]) => hook), 'data-oms-spacer', 'data-oms-count'].sort(),
    )
    expect(table).not.toMatch(/cmdk-|data-value|data-disabled/)
  })

  it('each new hook is on list elements and no 0.5.0 alias matches any element', () => {
    // The root and the input are outside the list; model-selector.test.tsx checks them.
    const docs = [renderList(2, 3), renderList(0, 0, true)]
    for (const [oldHook, newHook] of pairs) {
      if (newHook !== 'data-oms-root' && newHook !== 'data-oms-input') {
        const found = docs.flatMap((doc) => [...doc.querySelectorAll(`[${newHook}]`)])
        expect(found.length, newHook).toBeGreaterThan(0)
      }
      for (const doc of docs) expect(doc.querySelectorAll(`[${oldHook}]`), oldHook).toHaveLength(0)
    }
  })

  it('no group carries data-value any more', () => {
    const doc = renderList(2, 3)
    const groups = [...doc.querySelectorAll('[data-oms-group]')]
    expect(groups).toHaveLength(3)
    for (const group of groups) expect(group.hasAttribute('data-value')).toBe(false)
  })
})

describe('removed-hooks', () => {
  it('the list has no sizer, label, loading element, height variable or activedescendant', () => {
    const doc = renderList(2, 150)
    for (const selector of ['[cmdk-list-sizer]', '[cmdk-label]', '[cmdk-loading]']) {
      expect(doc.querySelector(selector), selector).toBeNull()
    }
    expect(doc.body.innerHTML).not.toContain('--cmdk-list-height')
    expect(doc.querySelector('[data-oms-list]')!.hasAttribute('aria-activedescendant')).toBe(false)
  })

  it('groups are direct children of the list, in a role=presentation wrapper', () => {
    const doc = renderList(2, 3)
    const groups = [...doc.querySelectorAll('[data-oms-group]')]
    expect(groups).toHaveLength(3)
    for (const group of groups) {
      expect(group.parentElement!.hasAttribute('data-oms-list')).toBe(true)
      expect(group.getAttribute('role')).toBe('presentation')
    }
  })

  it('no Favorites group renders when no favourite row matches; All Models stays hidden', () => {
    const doc = renderList(0, 0)
    expect(doc.querySelector("[data-oms-group-items][aria-label='Favorites']")).toBeNull()
    const all = doc.querySelector("[data-oms-group-items][aria-label='All Models']")!
    expect(all.parentElement!.hasAttribute('hidden')).toBe(true)
  })

  it('no system group renders when the search excludes Use System Default', () => {
    const doc = renderList(0, 3, false, false)
    expect(doc.querySelectorAll('[data-oms-group]')).toHaveLength(1)
    expect(doc.querySelector("[data-oms-value='system_default']")).toBeNull()
  })

  it('a row value is the model id untrimmed', () => {
    const doc = renderList(0, 1, false, true, [' padded/id '])
    const row = doc.querySelector('[data-oms-item]:not([data-oms-value="system_default"])')!
    expect(row.hasAttribute('data-value')).toBe(false)
    expect(row.getAttribute('data-oms-value')).toBe(' padded/id ')
  })

  it('the first row of a group has aria-posinset 1', () => {
    const doc = renderList(2, 3)
    const firsts = [...doc.querySelectorAll("[data-oms-item][aria-posinset='1']")]
    expect(firsts.map((el) => el.getAttribute('data-oms-value'))).toEqual([
      'system_default',
      'acme/model-0',
      'acme/model-2',
    ])
  })

  it('no product file names a removed hook', () => {
    const files = readdirSync(new URL('../src/components/', import.meta.url)).filter(
      (f) => /\.tsx?$/.test(f) && !/\.(test|stories)\./.test(f),
    )
    const text = files
      .map((f) => readFileSync(new URL(`../src/components/${f}`, import.meta.url), 'utf8'))
      .concat(readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8'))
      .join('\n')
    for (const name of ['cmdk-list-sizer', 'cmdk-label', 'cmdk-loading', '--cmdk-list-height']) {
      expect(text, name).not.toContain(name)
    }
  })
})

describe('windowed-list', () => {
  const { matchCount } = loadSnippet('windowed-list-count') as {
    matchCount: (root?: ParentNode) => number
  }

  it('windowing starts above 100 matching rows', () => {
    expect(FULL_RENDER_MAX).toBe(100)
  })

  it('100 rows render in full; above 100 a window renders, with spacers for the rest', () => {
    const full = renderList(0, 99)
    expect(full.querySelectorAll('[role="option"]')).toHaveLength(100)
    expect(full.querySelector('[data-oms-spacer]')).toBeNull()

    const windowed = renderList(0, 100)
    const options = windowed.querySelectorAll('[role="option"]')
    expect(options.length).toBeGreaterThan(1)
    expect(options.length).toBeLessThan(101)
    const spacer = windowed.querySelector('[data-oms-spacer]')!
    expect(spacer.getAttribute('role')).toBe('presentation')
    expect(spacer.getAttribute('aria-hidden')).toBe('true')
    expect(spacer.parentElement!.hasAttribute('data-oms-group-items')).toBe(true)
  })

  it('data-oms-count counts every matching model row, mounted or not, and the snippet reads it', () => {
    const doc = renderList(5, 150)
    expect(doc.querySelectorAll('[role="option"]').length).toBeLessThan(156)
    expect(doc.querySelector('[data-oms-list]')!.getAttribute('data-oms-count')).toBe('155')
    expect(matchCount(doc)).toBe(155)
  })

  it('aria-setsize and aria-posinset are counted per group', () => {
    const doc = renderList(5, 150)
    const favorites = doc.querySelectorAll("[aria-label='Favorites'] [role='option']")
    const all = [...doc.querySelectorAll("[aria-label='All Models'] [role='option']")]
    expect([...favorites].map((el) => el.getAttribute('aria-posinset'))).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
    ])
    expect([...favorites].map((el) => el.getAttribute('aria-setsize'))).toEqual(Array(5).fill('5'))
    expect(all.length).toBeGreaterThan(0)
    expect(all.length).toBeLessThan(150)
    expect(all[0].getAttribute('aria-posinset')).toBe('1')
    for (const el of all) expect(el.getAttribute('aria-setsize')).toBe('150')
  })
})

/** The text of section `id` of MIGRATION.md, up to the next anchor. */
function sectionText(id: string): string {
  const start = MIGRATION.indexOf(`<a id="${id}">`)
  const end = MIGRATION.indexOf('<a id=', start + 1)
  return MIGRATION.slice(start, end < 0 ? undefined : end)
}

describe('star-labels', () => {
  const { ADD_STAR, REMOVE_STAR, starName } = loadSnippet('star-labels') as {
    ADD_STAR: RegExp
    REMOVE_STAR: RegExp
    starName: (name: string, favorite: boolean) => string
  }
  const stars = (doc: Document) =>
    [...doc.querySelectorAll('.oms-star-btn')].map((b) => b.getAttribute('aria-label')!)

  it('each star names its model, as the table and starName say', () => {
    // Model 0 is a favourite, Model 1 is not.
    const labels = stars(renderList(1, 1))
    expect(labels).toEqual(['Remove Model 0 from favorites', 'Add Model 1 to favorites'])
    expect(labels).toEqual([starName('Model 0', true), starName('Model 1', false)])
    const section = sectionText('star-labels')
    expect(section).toContain('`Add <name> to favorites`')
    expect(section).toContain('`Remove <name> from favorites`')
    expect(section).toContain('`Add GPT-4o to favorites`')
  })

  it('the patterns match the 0.5.x and the 0.6.0 names, each only its own kind', () => {
    const [remove, add] = stars(renderList(1, 1))
    for (const label of ['Add to favorites', add, 'Add GPT-4o to favorites']) {
      expect(label).toMatch(ADD_STAR)
      expect(label).not.toMatch(REMOVE_STAR)
    }
    for (const label of ['Remove from favorites', remove, 'Remove GPT-4o from favorites']) {
      expect(label).toMatch(REMOVE_STAR)
      expect(label).not.toMatch(ADD_STAR)
    }
  })
})

describe('current-option', () => {
  const marker = (doc: Document) =>
    [...doc.querySelectorAll('[role="option"]')]
      .filter((o) => o.textContent!.includes(', current'))
      .map((o) => o.getAttribute('data-oms-value'))

  it('only the option of the current value says ", current", in an oms-sr-only span', () => {
    const doc = renderList(1, 3, false, true, [], 'acme/model-2')
    expect(marker(doc)).toEqual(['acme/model-2'])
    const option = doc.querySelector('[data-oms-value="acme/model-2"]')!
    // From 0.7.0 (#option-names) the name ends with a spoken comma and the marker
    // is "current"; the provider line follows, so the marker ends with a comma.
    expect(option.querySelector('.oms-sr-only')!.textContent).toBe('current,')
    expect(option.textContent).toMatch(/^Model 2, current, acme/)
    // aria-selected is the active row (the system row here), not the value.
    expect(option.getAttribute('aria-selected')).toBe('false')
    expect(marker(renderList(1, 3))).toEqual([])
  })

  it('the system row says "current" for the system value (jsdom text: no space before the comma), and the snippet pattern matches it', () => {
    const doc = renderList(1, 3, false, true, [], 'system_default')
    expect(marker(doc)).toEqual(['system_default'])
    const system = doc.querySelector('[data-oms-value="system_default"]')!
    expect(system.textContent).toBe('Use System Default, current')
    expect(system.textContent).toMatch(/^Use System Default/)
    expect(sectionText('current-option')).toContain('/^Use System Default/')
  })
})

describe('current-option: option names', () => {
  it('each model option is named by its left part (aria-labelledby), which holds no star; the system row has no aria-labelledby', () => {
    const doc = renderList(2, 3, false, true, [], 'acme/model-3')
    for (const option of doc.querySelectorAll('[role="option"]')) {
      const by = option.getAttribute('aria-labelledby')
      if (option.getAttribute('data-oms-value') === 'system_default') {
        expect(by).toBeNull()
        continue
      }
      const label = doc.getElementById(by!)!
      expect(option.contains(label)).toBe(true)
      expect(label.querySelector('.oms-star-btn')).toBeNull()
      expect(label.textContent).not.toContain('favorites')
      expect(option.querySelector('.oms-star-btn')!.getAttribute('aria-label')).toMatch(
        /favorites$/,
      )
    }
    const section = sectionText('current-option')
    expect(section).toContain('`aria-labelledby`')
    expect(section).toContain('`Use System Default, current`')
  })
})

describe('open-on-value', () => {
  const ROWS: ListRow[] = [
    { kind: 'system' },
    ...[0, 1, 2].map((i) => ({ kind: 'model', model: listModel(i), group: 'all' }) as const),
  ]
  const valueOf = (row: ListRow) => (row.kind === 'system' ? 'system_default' : row.model.id)

  /** The active row's value on the first render, with `initialValue`. */
  function activeOnOpen(initialValue?: string): string | null {
    let active: string | null = null
    function Probe() {
      active = useListNavigation(ROWS, {
        search: '',
        initialValue,
        valueOf,
        onSelect: () => {},
      }).activeValue
      return null
    }
    renderToString(createElement(Probe))
    return active
  }

  it('the list opens on the value row', () => {
    expect(activeOnOpen('acme/model-1')).toBe('acme/model-1')
    expect(activeOnOpen('system_default')).toBe('system_default')
  })

  it('with no value, or a value not in the list, the first row is active', () => {
    expect(activeOnOpen()).toBe('system_default')
    expect(activeOnOpen('acme/not-loaded')).toBe('system_default')
  })

  it('0.7.0: opened before the models arrive, the value row becomes active when they arrive', () => {
    let first: string | null = null
    let active: string | null = null
    let landed = 0
    function Probe() {
      // Renders once with no rows (loading), then the rows arrive in a render-phase update.
      const [rows, setRows] = useState<ListRow[]>([])
      const nav = useListNavigation(rows, {
        search: '',
        initialValue: 'acme/model-1',
        valueOf,
        onSelect: () => {},
        onLand: () => landed++,
      })
      if (rows.length) active = nav.activeValue
      else {
        first = nav.activeValue
        setRows(ROWS)
      }
      return null
    }
    renderToString(createElement(Probe))
    expect(first).toBeNull()
    expect(active).toBe('acme/model-1')
    expect(landed).toBeGreaterThan(0)
    expect(sectionText('open-on-value')).toContain('even when it opens before the models arrive')
  })
})
