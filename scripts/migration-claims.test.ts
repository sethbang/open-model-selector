/**
 * Checks the runtime claims MIGRATION.md makes, one describe per section anchor.
 * Snippets that claim a runtime result are run as shipped: loadSnippet() takes the
 * fenced block by its `<!-- snippet: name -->` marker, transpiles it with esbuild and
 * evaluates it with `open-model-selector` mapped to the source entries.
 */
import { createRequire } from 'node:module'

import { describe, expect, it } from 'vitest'

import * as utils from '../src/utils/index'
import type { AnyModel } from '../src/types'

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

  it('a model that leaves text loses its per-token price and context length', () => {
    const { normalizer } = loadSnippet('model-types-keep') as {
      normalizer: (raw: Record<string, unknown>) => AnyModel
    }
    const dataset = loadDataset()
    const row = (provider: string, id: string) =>
      dataset.find((d) => d.provider === provider)!.data.find((raw) => raw.id === id)!
    // [raw, fields the 0.4.x text row showed]
    const cases: Array<[Record<string, unknown>, Array<'price' | 'context'>]> = [
      [row('groq', 'canopylabs/orpheus-v1-english'), ['price', 'context']],
      [row('openrouter', 'google/gemini-3-pro-image'), ['price', 'context']],
      [row('vercel', 'google/gemini-3-pro-image'), ['context']],
    ]
    const fields = (model: AnyModel) => {
      const m = model as unknown as {
        context_length?: number
        pricing?: { prompt?: number }
      }
      return { price: m.pricing?.prompt, context: m.context_length }
    }
    for (const [raw, shown] of cases) {
      const now = defaultModelNormalizer(raw)
      const old = normalizer(raw)
      expect(now.type).not.toBe('text')
      expect(old.type).toBe('text')
      for (const field of shown) {
        expect(typeof fields(old)[field], `${raw.id} ${field}`).toBe('number')
        expect(fields(now)[field], `${raw.id} ${field}`).toBeUndefined()
      }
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
