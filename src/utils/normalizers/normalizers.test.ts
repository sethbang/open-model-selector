import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  defaultModelNormalizer,
  defaultResponseExtractor,
  normalizeTextModel,
  normalizeImageModel,
  normalizeVideoModel,
  normalizeInpaintModel,
  normalizeEmbeddingModel,
  normalizeTtsModel,
  normalizeAsrModel,
  normalizeUpscaleModel,
  normalizeRerankModel,
  TYPE_ALIASES,
  inferTypeFromId,
  MODEL_ID_TYPE_PATTERNS,
} from './index'
import { toNum, extractBaseFields, toBool, toStr, clearSharedCreated } from './index'
import { isDeprecated } from '../helpers'

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Minimal raw model object — just an id */
const raw = (id: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  ...extra,
})

/** Venice-style raw model with model_spec */
const veniceRaw = (
  id: string,
  type: string,
  specOverrides: Record<string, unknown> = {},
  topOverrides: Record<string, unknown> = {},
): Record<string, unknown> => ({
  id,
  type,
  model_spec: {
    name: `${id}-display`,
    description: `Description for ${id}`,
    ...specOverrides,
  },
  ...topOverrides,
})

// ═══════════════════════════════════════════════════════════════════════════
// toNum
// ═══════════════════════════════════════════════════════════════════════════

describe('toNum', () => {
  it('converts a number', () => {
    expect(toNum(42)).toBe(42)
  })

  it('converts a numeric string', () => {
    expect(toNum('42')).toBe(42)
  })

  it('returns undefined for null', () => {
    expect(toNum(null)).toBeUndefined()
  })

  it('returns undefined for undefined', () => {
    expect(toNum(undefined)).toBeUndefined()
  })

  it('returns undefined for empty string', () => {
    expect(toNum('')).toBeUndefined()
  })

  it('returns undefined for non-numeric string', () => {
    expect(toNum('abc')).toBeUndefined()
  })

  it('returns undefined for NaN', () => {
    expect(toNum(NaN)).toBeUndefined()
  })

  it('converts zero', () => {
    expect(toNum(0)).toBe(0)
  })

  it('converts negative numbers', () => {
    expect(toNum(-5)).toBe(-5)
  })

  it('converts float strings', () => {
    expect(toNum('3.14')).toBeCloseTo(3.14)
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// toBool — strict boolean coercion
// ═══════════════════════════════════════════════════════════════════════════

describe('toBool', () => {
  it('passes through actual booleans', () => {
    expect(toBool(true)).toBe(true)
    expect(toBool(false)).toBe(false)
  })

  it('returns undefined for null / undefined', () => {
    expect(toBool(null)).toBeUndefined()
    expect(toBool(undefined)).toBeUndefined()
  })

  it('returns undefined for non-boolean values (no coercion)', () => {
    // Strict: don't coerce truthy/falsy — callers want "yes this is a boolean".
    expect(toBool(0)).toBeUndefined()
    expect(toBool(1)).toBeUndefined()
    expect(toBool('true')).toBeUndefined()
    expect(toBool('')).toBeUndefined()
    expect(toBool({})).toBeUndefined()
    expect(toBool({ enabled: true })).toBeUndefined()
    expect(toBool([])).toBeUndefined()
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// toStr — strict string coercion
// ═══════════════════════════════════════════════════════════════════════════

describe('toStr', () => {
  it('passes through actual strings', () => {
    expect(toStr('hello')).toBe('hello')
    expect(toStr('')).toBe('')
  })

  it('returns undefined for null / undefined', () => {
    expect(toStr(null)).toBeUndefined()
    expect(toStr(undefined)).toBeUndefined()
  })

  it('returns undefined for non-string values (no coercion)', () => {
    expect(toStr(42)).toBeUndefined()
    expect(toStr(true)).toBeUndefined()
    expect(toStr({})).toBeUndefined()
    expect(toStr([])).toBeUndefined()
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// defaultResponseExtractor
// ═══════════════════════════════════════════════════════════════════════════

describe('defaultResponseExtractor', () => {
  it('returns top-level array as-is', () => {
    const arr = [{ id: 'a' }, { id: 'b' }]
    expect(defaultResponseExtractor(arr)).toBe(arr)
  })

  it('extracts { data: [...] }', () => {
    const data = [{ id: 'c' }]
    expect(defaultResponseExtractor({ data })).toBe(data)
  })

  it('extracts { models: [...] }', () => {
    const models = [{ id: 'd' }]
    expect(defaultResponseExtractor({ models })).toBe(models)
  })

  it('returns [] for unrecognized shape', () => {
    expect(defaultResponseExtractor({ results: [1, 2, 3] })).toEqual([])
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// extractBaseFields
// ═══════════════════════════════════════════════════════════════════════════

describe('extractBaseFields', () => {
  it('extracts id from raw.id', () => {
    const result = extractBaseFields({ id: 'gpt-4o' })
    expect(result.id).toBe('gpt-4o')
  })

  it('falls back to raw.model_id', () => {
    const result = extractBaseFields({ model_id: 'claude-3' })
    expect(result.id).toBe('claude-3')
  })

  it('throws when id is missing', () => {
    expect(() => extractBaseFields({})).toThrow('Model missing required id field')
  })

  it('extracts name from spec.name (Venice)', () => {
    const result = extractBaseFields({ id: 'x', model_spec: { name: 'Venice Name' } })
    expect(result.name).toBe('Venice Name')
  })

  it('falls back to raw.name', () => {
    const result = extractBaseFields({ id: 'x', name: 'Raw Name' })
    expect(result.name).toBe('Raw Name')
  })

  it('falls back to id for name', () => {
    const result = extractBaseFields({ id: 'fallback-id' })
    expect(result.name).toBe('fallback-id')
  })

  it('extracts provider from slash-separated id', () => {
    const result = extractBaseFields({ id: 'anthropic/claude-3' })
    expect(result.provider).toBe('anthropic')
  })

  it('falls back to owned_by for provider', () => {
    const result = extractBaseFields({ id: 'gpt-4o', owned_by: 'openai' })
    expect(result.provider).toBe('openai')
  })

  it('defaults provider to an empty string when nothing available', () => {
    const result = extractBaseFields({ id: 'mystery-model' })
    expect(result.provider).toBe('')
  })

  it('extracts Venice-specific fields from model_spec', () => {
    const result = extractBaseFields({
      id: 'venice-model',
      model_spec: {
        betaModel: true,
        privacy: 'private',
        offline: false,
        modelSource: 'huggingface',
        traits: ['fast', 'cheap'],
        deprecation: { date: '2025-12-31' },
      },
    })
    expect(result.betaModel).toBe(true)
    expect(result.privacy).toBe('private')
    expect(result.offline).toBe(false)
    expect(result.modelSource).toBe('huggingface')
    expect(result.traits).toEqual(['fast', 'cheap'])
    expect(result.deprecation).toEqual({ date: '2025-12-31' })
  })

  it('always sets is_favorite to false', () => {
    const result = extractBaseFields({ id: 'x' })
    expect(result.is_favorite).toBe(false)
  })

  it('ignores any is_favorite value sent by the API (client-side overlay only)', () => {
    // If an API response somehow includes is_favorite, the normalizer must
    // discard it — favorites are a client-side overlay managed via localStorage.
    const result = extractBaseFields({ id: 'x', is_favorite: true } as Record<string, unknown>)
    expect(result.is_favorite).toBe(false)
  })

  it('slash-in-id wins over owned_by for provider (intentional OpenRouter behavior)', () => {
    // Pinning current behavior: when an id contains "/", the leading segment is
    // used regardless of owned_by. This is how OpenRouter's provider attribution
    // works. Any future change to prefer owned_by must update this test.
    const result = extractBaseFields({ id: 'anthropic/claude-3', owned_by: 'openrouter' })
    expect(result.provider).toBe('anthropic')
  })

  it('rejects non-string privacy values (strict guard, not coerced)', () => {
    const result = extractBaseFields({
      id: 'x',
      model_spec: { privacy: 'public' as unknown as 'private' },
    })
    expect(result.privacy).toBeUndefined()
  })

  it('rejects malformed deprecation shapes (missing string date)', () => {
    const result = extractBaseFields({
      id: 'x',
      model_spec: { deprecation: { date: 12345 as unknown as string } },
    })
    expect(result.deprecation).toBeUndefined()
  })

  it('shutdown_date, expiration_date and epoch-ms deprecated_at become deprecation dates', () => {
    expect(extractBaseFields({ id: 'x', shutdown_date: '2027-01-14' }).deprecation).toEqual({
      date: '2027-01-14',
    })
    expect(extractBaseFields({ id: 'x', expiration_date: '2026-12-15' }).deprecation).toEqual({
      date: '2026-12-15',
    })
    expect(extractBaseFields({ id: 'x', deprecated_at: 1798675200000 }).deprecation).toEqual({
      date: '2026-12-31T00:00:00.000Z',
    })
    expect(extractBaseFields({ id: 'x', deprecation: '2027-03-01' }).deprecation).toEqual({
      date: '2027-03-01',
    })
    expect(extractBaseFields({ id: 'x', deprecation: { date: '2027-03-01' } }).deprecation).toEqual(
      { date: '2027-03-01' },
    )
  })

  it('deprecation takes model_spec, shutdown_date, expiration_date, deprecated_at, deprecation in order', () => {
    const raw = {
      id: 'x',
      model_spec: { deprecation: { date: 'a' } },
      shutdown_date: 'b',
      expiration_date: 'c',
      deprecated_at: 1798675200000,
      deprecation: 'e',
    }
    const dateOf = (r: Record<string, unknown>) => extractBaseFields(r).deprecation?.date
    expect(dateOf(raw)).toBe('a')
    expect(dateOf({ ...raw, model_spec: {} })).toBe('b')
    expect(dateOf({ ...raw, model_spec: {}, shutdown_date: null })).toBe('c')
    expect(dateOf({ ...raw, model_spec: {}, shutdown_date: null, expiration_date: null })).toBe(
      '2026-12-31T00:00:00.000Z',
    )
    expect(dateOf({ id: 'x', shutdown_date: null, expiration_date: null, deprecation: 'e' })).toBe(
      'e',
    )
  })

  it('keeps deprecation strings as sent, even unparseable ones', () => {
    expect(extractBaseFields({ id: 'x', shutdown_date: 'soon' }).deprecation).toEqual({
      date: 'soon',
    })
  })

  it('ignores null, empty, non-positive and out-of-range deprecation values', () => {
    for (const raw of [
      { shutdown_date: null, expiration_date: null, deprecation: null },
      { shutdown_date: '' },
      { expiration_date: 12345 },
      { expiration_date: 1.5e9 + 0.5 },
      { deprecated_at: 0 },
      { deprecated_at: -1 },
      { deprecated_at: Number.NaN },
      { deprecated_at: Number.POSITIVE_INFINITY },
      { deprecated_at: 9e15 },
      { deprecated_at: '1798675200000' },
      { deprecation: { date: 5 } },
      { model_spec: { deprecation: { date: '' } } },
      { model_spec: { deprecation: { date: '  ' } } },
    ]) {
      expect(
        extractBaseFields({ id: 'x', ...raw }).deprecation,
        JSON.stringify(raw),
      ).toBeUndefined()
    }
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// inferTypeFromId
// ═══════════════════════════════════════════════════════════════════════════

describe('inferTypeFromId', () => {
  it('an image-to-video id resolves to video', () => {
    expect(inferTypeFromId('kling-v3-pro-image-to-video')).toBe('video')
  })

  it('an image-edit id resolves to image', () => {
    // An image-edit model outputs images, so the image pattern wins over the
    // later "kling" video pattern.
    expect(inferTypeFromId('kling-v4-image-edit')).toBe('image')
  })

  it('infers "embedding" from text-embedding-ada-002', () => {
    expect(inferTypeFromId('text-embedding-ada-002')).toBe('embedding')
  })

  it('infers "embedding" from text-embedding-3-small', () => {
    expect(inferTypeFromId('text-embedding-3-small')).toBe('embedding')
  })

  it('infers "image" from dall-e-3', () => {
    expect(inferTypeFromId('dall-e-3')).toBe('image')
  })

  it('infers "image" from stable-diffusion-xl', () => {
    expect(inferTypeFromId('stable-diffusion-xl')).toBe('image')
  })

  it('infers "image" from flux-dev', () => {
    expect(inferTypeFromId('flux-dev')).toBe('image')
  })

  it('an image-to-video flux id resolves to video', () => {
    expect(inferTypeFromId('flux-pro-image-to-video')).toBe('video')
  })

  it('a flux image id stays image', () => {
    expect(inferTypeFromId('flux-1.1-pro')).toBe('image')
  })

  it('a flux image-to-image id stays image', () => {
    expect(inferTypeFromId('flux-pro-image-to-image')).toBe('image')
  })

  it('a flux text-to-image id stays image', () => {
    expect(inferTypeFromId('flux-dev-text-to-image')).toBe('image')
  })

  it('infers "tts" from tts-1', () => {
    expect(inferTypeFromId('tts-1')).toBe('tts')
  })

  it('infers "tts" from tts-1-hd', () => {
    expect(inferTypeFromId('tts-1-hd')).toBe('tts')
  })

  it('infers "asr" from whisper-1', () => {
    expect(inferTypeFromId('whisper-1')).toBe('asr')
  })

  it('infers "video" from sora-v1', () => {
    expect(inferTypeFromId('sora-v1')).toBe('video')
  })

  it('infers "video" from wan-2.1-14b', () => {
    expect(inferTypeFromId('wan-2.1-14b')).toBe('video')
  })

  it('infers "inpaint" from inpaint-model', () => {
    expect(inferTypeFromId('inpaint-model')).toBe('inpaint')
  })

  it('infers "upscale" from esrgan-4x', () => {
    expect(inferTypeFromId('esrgan-4x')).toBe('upscale')
  })

  it('does NOT match "vision" as "video"', () => {
    expect(inferTypeFromId('gpt-4-vision-preview')).toBeUndefined()
  })

  it('returns undefined for gpt-4o (unknown)', () => {
    expect(inferTypeFromId('gpt-4o')).toBeUndefined()
  })

  it('returns undefined for my-custom-model', () => {
    expect(inferTypeFromId('my-custom-model')).toBeUndefined()
  })

  it('returns undefined for claude-3.5-sonnet', () => {
    expect(inferTypeFromId('claude-3.5-sonnet')).toBeUndefined()
  })

  it.each([
    'jina-reranker-v2-base-multilingual',
    'BAAI/bge-reranker-v2-m3',
    'rerank-v3.5',
    'cohere/rerank-english-v3.0',
    'nvidia/nv-rerankqa-mistral-4b-v3',
    'mixedbread-ai/mxbai-rerank-large-v1',
  ])('returns rerank for %s', (id) => {
    expect(inferTypeFromId(id)).toBe('rerank')
  })

  it('prefers rerank over embedding when both appear in the id', () => {
    expect(inferTypeFromId('some-embed-reranker')).toBe('rerank')
  })

  it('does not treat embedding or chat ids as rerank', () => {
    expect(inferTypeFromId('text-embedding-3-large')).toBe('embedding')
    expect(inferTypeFromId('gpt-4o')).toBeUndefined()
    expect(inferTypeFromId('llama-3-70b')).toBeUndefined()
  })

  it('MODEL_ID_TYPE_PATTERNS is exported and non-empty', () => {
    expect(MODEL_ID_TYPE_PATTERNS.length).toBeGreaterThan(0)
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// defaultModelNormalizer — dispatching
// ═══════════════════════════════════════════════════════════════════════════

describe('defaultModelNormalizer', () => {
  it('Venice text model → TextModel', () => {
    const result = defaultModelNormalizer(veniceRaw('llama-3.1', 'text'))
    expect(result.type).toBe('text')
    expect(result.id).toBe('llama-3.1')
  })

  it('Venice image model → ImageModel', () => {
    const result = defaultModelNormalizer(veniceRaw('flux-dev', 'image'))
    expect(result.type).toBe('image')
  })

  it('Venice video model → VideoModel', () => {
    const result = defaultModelNormalizer(veniceRaw('wan-2.1', 'video'))
    expect(result.type).toBe('video')
  })

  it('no type + embedding id → EmbeddingModel via heuristic', () => {
    const result = defaultModelNormalizer(raw('text-embedding-ada-002'))
    expect(result.type).toBe('embedding')
  })

  it('no type + dall-e-3 id → ImageModel via heuristic', () => {
    const result = defaultModelNormalizer(raw('dall-e-3'))
    expect(result.type).toBe('image')
  })

  it('no type + tts-1 id → TtsModel via heuristic', () => {
    const result = defaultModelNormalizer(raw('tts-1'))
    expect(result.type).toBe('tts')
  })

  it('no type + whisper-1 id → AsrModel via heuristic', () => {
    const result = defaultModelNormalizer(raw('whisper-1'))
    expect(result.type).toBe('asr')
  })

  it('no type + unknown id → TextModel (fallback)', () => {
    const result = defaultModelNormalizer(raw('gpt-4o'))
    expect(result.type).toBe('text')
  })

  it('invalid type "banana" → falls through to heuristic/text', () => {
    const result = defaultModelNormalizer({ id: 'gpt-4o', type: 'banana' })
    expect(result.type).toBe('text')
  })

  it('type: "embedding" → EmbeddingModel', () => {
    const result = defaultModelNormalizer({ id: 'custom-embed', type: 'embedding' })
    expect(result.type).toBe('embedding')
  })

  it('type: "tts" → TtsModel', () => {
    const result = defaultModelNormalizer({ id: 'custom-tts', type: 'tts' })
    expect(result.type).toBe('tts')
  })

  it('type: "asr" → AsrModel', () => {
    const result = defaultModelNormalizer({ id: 'custom-asr', type: 'asr' })
    expect(result.type).toBe('asr')
  })

  it('type: "upscale" → UpscaleModel', () => {
    const result = defaultModelNormalizer({ id: 'my-upscaler', type: 'upscale' })
    expect(result.type).toBe('upscale')
  })

  it('type: "inpaint" → InpaintModel', () => {
    const result = defaultModelNormalizer({ id: 'my-inpainter', type: 'inpaint' })
    expect(result.type).toBe('inpaint')
  })
})

describe('model type classification', () => {
  const typeOf = (x: Record<string, unknown>) => defaultModelNormalizer(x).type

  it('Vercel type "transcription" resolves to asr', () => {
    expect(typeOf({ id: 'openai/gpt-4o-transcribe', type: 'transcription' })).toBe('asr')
  })

  it('Vercel type "speech" resolves to tts', () => {
    expect(typeOf({ id: 'elevenlabs/eleven-v3', type: 'speech' })).toBe('tts')
  })

  it('an id ending in -transcribe resolves to asr', () => {
    expect(typeOf({ id: 'gpt-4o-mini-transcribe', owned_by: 'system' })).toBe('asr')
  })

  it('a Mistral realtime transcribe model typed "base" resolves to asr', () => {
    expect(typeOf({ id: 'voxtral-mini-transcribe-realtime-2602', type: 'base' })).toBe('asr')
  })

  it('Google image ids without -preview resolve to image', () => {
    for (const id of [
      'models/gemini-3-pro-image',
      'models/gemini-3.1-flash-lite-image',
      'models/nano-banana-pro-preview',
      'models/gemini-nano-banana-2.1',
      'models/gemini-3-pro-image-preview',
    ]) {
      expect(typeOf({ id }), id).toBe('image')
    }
  })

  it('the NVIDIA synthetic-video detector is not a video model', () => {
    expect(typeOf({ id: 'nvidia/ai-synthetic-video-detector' })).toBe('text')
  })

  it('top-level output_modalities ["speech"] resolves to tts', () => {
    expect(
      typeOf({
        id: 'canopylabs/orpheus-v1-english',
        input_modalities: ['text'],
        output_modalities: ['speech'],
      }),
    ).toBe('tts')
  })

  it('output_modalities ["transcription"] resolves to asr', () => {
    expect(typeOf({ id: 'acme/listener', output_modalities: ['transcription'] })).toBe('asr')
  })

  it('Vercel modalities.output text+image with an image id resolves to image', () => {
    expect(
      typeOf({
        id: 'google/gemini-3-pro-image',
        type: 'language',
        modalities: { input: ['text', 'image'], output: ['text', 'image'] },
      }),
    ).toBe('image')
  })

  it('text+image output without an image id stays text', () => {
    expect(
      typeOf({ id: 'openai/gpt-5.5', architecture: { output_modalities: ['text', 'image'] } }),
    ).toBe('text')
  })

  it('text+image output stops the id patterns', () => {
    // A text+image model whose id would match a later pattern stays text.
    expect(
      typeOf({ id: 'acme/video-chat', architecture: { output_modalities: ['text', 'image'] } }),
    ).toBe('text')
  })

  it('architecture.output_modalities wins over top-level and Vercel modalities', () => {
    expect(
      typeOf({
        id: 'acme/model',
        architecture: { output_modalities: ['text'] },
        output_modalities: ['speech'],
        modalities: { output: ['transcription'] },
      }),
    ).toBe('text')
    expect(
      typeOf({
        id: 'acme/model',
        output_modalities: ['speech'],
        modalities: { output: ['transcription'] },
      }),
    ).toBe('tts')
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// normalizeTextModel
// ═══════════════════════════════════════════════════════════════════════════

describe('normalizeTextModel', () => {
  it('full Venice text model with model_spec', () => {
    const result = normalizeTextModel({
      id: 'llama-3.3-70b',
      type: 'text',
      model_spec: {
        name: 'Llama 3.3 70B',
        description: 'Meta model',
        availableContextTokens: 131072,
        pricing: {
          input: { usd: 0.36, diem: 0.36 },
          output: { usd: 0.54, diem: 0.54 },
        },
        capabilities: {
          optimizedForCode: false,
          supportsVision: true,
          supportsReasoning: false,
          supportsFunctionCalling: true,
        },
        constraints: {
          temperature: { default: 0.7 },
          top_p: { default: 0.9 },
        },
      },
    })
    expect(result.type).toBe('text')
    expect(result.id).toBe('llama-3.3-70b')
    expect(result.name).toBe('Llama 3.3 70B')
    expect(result.context_length).toBe(131072)
    // Venice pricing: per-million → per-token
    expect(result.pricing.prompt).toBeCloseTo(0.36 / 1_000_000)
    expect(result.pricing.completion).toBeCloseTo(0.54 / 1_000_000)
    expect(result.capabilities?.supportsVision).toBe(true)
    expect(result.capabilities?.supportsFunctionCalling).toBe(true)
    expect(result.constraints?.temperature).toEqual({ default: 0.7 })
  })

  it('OpenRouter pricing (per-token) used as-is', () => {
    const result = normalizeTextModel({
      id: 'openrouter/gpt-4o',
      pricing: { prompt: 0.000005, completion: 0.000015 },
    })
    expect(result.pricing.prompt).toBe(0.000005)
    expect(result.pricing.completion).toBe(0.000015)
  })

  it('metadata.pricing fallback', () => {
    const result = normalizeTextModel({
      id: 'meta-model',
      metadata: { pricing: { prompt: 0.00001, completion: 0.00002 } },
    })
    expect(result.pricing.prompt).toBe(0.00001)
    expect(result.pricing.completion).toBe(0.00002)
  })

  it('cost fallback', () => {
    const result = normalizeTextModel({
      id: 'cost-model',
      cost: { prompt: 0.00003, completion: 0.00006 },
    })
    expect(result.pricing.prompt).toBe(0.00003)
    expect(result.pricing.completion).toBe(0.00006)
  })

  it('context_length from context_length field', () => {
    const result = normalizeTextModel({ id: 'x', context_length: 8192 })
    expect(result.context_length).toBe(8192)
  })

  it('context_length from context_window field', () => {
    const result = normalizeTextModel({ id: 'x', context_window: 4096 })
    expect(result.context_length).toBe(4096)
  })

  it('context_length from spec.availableContextTokens', () => {
    const result = normalizeTextModel({
      id: 'x',
      model_spec: { availableContextTokens: 131072 },
    })
    expect(result.context_length).toBe(131072)
  })

  it('missing pricing → empty pricing object', () => {
    const result = normalizeTextModel({ id: 'x' })
    expect(result.pricing.prompt).toBeUndefined()
    expect(result.pricing.completion).toBeUndefined()
  })

  it('missing everything except id → valid TextModel with defaults', () => {
    const result = normalizeTextModel({ id: 'bare-model' })
    expect(result.type).toBe('text')
    expect(result.id).toBe('bare-model')
    expect(result.context_length).toBeUndefined()
    expect(result.capabilities).toBeUndefined()
    expect(result.constraints).toBeUndefined()
    expect(result.is_favorite).toBe(false)
  })

  it('context_length is undefined when no source resolves (distinct from an actual zero)', () => {
    // Previously defaulted to 0, which was indistinguishable from a model with
    // genuinely zero context. undefined now signals "unknown", and so does 0.
    expect(normalizeTextModel({ id: 'x' }).context_length).toBeUndefined()
    expect(normalizeTextModel({ id: 'x', context_length: 0 }).context_length).toBeUndefined()
  })

  it('cache pricing from Venice spec', () => {
    const result = normalizeTextModel({
      id: 'cache-model',
      model_spec: {
        pricing: {
          input: { usd: 1.0 },
          output: { usd: 2.0 },
          cache_input: { usd: 0.5 },
          cache_write: { usd: 0.75 },
        },
      },
    })
    expect(result.pricing.cache_input).toBeCloseTo(0.5 / 1_000_000)
    expect(result.pricing.cache_write).toBeCloseTo(0.75 / 1_000_000)
  })

  it('extracts Venice supportsMultipleImages capability', () => {
    const result = normalizeTextModel(
      veniceRaw('x', 'text', {
        capabilities: { supportsMultipleImages: false, supportsVision: true },
      }),
    )
    expect(result.capabilities?.supportsMultipleImages).toBe(false)
    expect(result.capabilities?.supportsVision).toBe(true)
  })

  it('rejects non-boolean capability values instead of unsafe-casting them', () => {
    // If a provider returns `{ supportsVision: { enabled: true } }` instead of
    // a plain boolean, we must not surface it as `true`. The strict toBool
    // guard returns undefined and the rendering layer treats that as "absent".
    const result = normalizeTextModel({
      id: 'weird-shape',
      model_spec: {
        capabilities: {
          supportsVision: { enabled: true },
          optimizedForCode: 1,
          quantization: { type: 'fp8' },
          supportsReasoning: true,
        },
      },
    })
    expect(result.capabilities?.supportsVision).toBeUndefined()
    expect(result.capabilities?.optimizedForCode).toBeUndefined()
    expect(result.capabilities?.quantization).toBeUndefined()
    // Actual booleans still pass through
    expect(result.capabilities?.supportsReasoning).toBe(true)
  })

  it('reads OpenRouter cache pricing (input_cache_read / input_cache_write)', () => {
    // OpenRouter's /models uses `input_cache_read` and `input_cache_write`,
    // not `cache_input`/`cache_write`. Both field conventions must resolve.
    const result = normalizeTextModel({
      id: 'anthropic/claude-sonnet-4.6',
      pricing: {
        prompt: '0.000003',
        completion: '0.000015',
        input_cache_read: '0.0000003',
        input_cache_write: '0.00000375',
      },
    })
    expect(result.pricing.cache_input).toBeCloseTo(3e-7)
    expect(result.pricing.cache_write).toBeCloseTo(3.75e-6)
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// normalizeImageModel
// ═══════════════════════════════════════════════════════════════════════════

describe('normalizeImageModel', () => {
  it('full Venice image model', () => {
    const result = normalizeImageModel({
      id: 'flux-dev',
      type: 'image',
      model_spec: {
        name: 'Flux Dev',
        pricing: {
          generation: { usd: 0.04 },
          upscale: {
            '2x': { usd: 0.02 },
            '4x': { usd: 0.06 },
          },
        },
        constraints: {
          promptCharacterLimit: 1000,
          steps: { default: 30, max: 50 },
          widthHeightDivisor: 8,
          aspectRatios: ['1:1', '16:9'],
          defaultAspectRatio: '1:1',
        },
        supportsWebSearch: true,
      },
    })
    expect(result.type).toBe('image')
    expect(result.pricing.generation).toBe(0.04)
    expect(result.pricing.upscale_2x).toBe(0.02)
    expect(result.pricing.upscale_4x).toBe(0.06)
    expect(result.constraints?.steps).toEqual({ default: 30, max: 50 })
    expect(result.constraints?.widthHeightDivisor).toBe(8)
    expect(result.supportsWebSearch).toBe(true)
  })

  it('resolution-based pricing normalization', () => {
    const result = normalizeImageModel({
      id: 'nano-banana',
      model_spec: {
        pricing: {
          resolutions: {
            '1K': { usd: 0.18, diem: 0.18 },
            '2K': { usd: 0.24, diem: 0.24 },
          },
        },
      },
    })
    expect(result.pricing.resolutions).toEqual({ '1K': 0.18, '2K': 0.24 })
  })

  it('supportsWebSearch from spec, not constraints', () => {
    const result = normalizeImageModel({
      id: 'img',
      model_spec: {
        supportsWebSearch: false,
      },
    })
    expect(result.supportsWebSearch).toBe(false)
  })

  it('missing constraints → undefined', () => {
    const result = normalizeImageModel({ id: 'img' })
    expect(result.constraints).toBeUndefined()
  })

  it('missing pricing → undefined fields', () => {
    const result = normalizeImageModel({ id: 'img' })
    expect(result.pricing.generation).toBeUndefined()
    expect(result.pricing.upscale_2x).toBeUndefined()
    expect(result.pricing.upscale_4x).toBeUndefined()
  })

  it('aspect ratios and steps extraction', () => {
    const result = normalizeImageModel({
      id: 'img',
      model_spec: {
        constraints: {
          aspectRatios: ['1:1', '4:3', '16:9'],
          steps: { default: 20, max: 40 },
        },
      },
    })
    expect(result.constraints?.aspectRatios).toEqual(['1:1', '4:3', '16:9'])
    expect(result.constraints?.steps).toEqual({ default: 20, max: 40 })
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// normalizeVideoModel
// ═══════════════════════════════════════════════════════════════════════════

describe('normalizeVideoModel', () => {
  it('full Venice video model', () => {
    const result = normalizeVideoModel({
      id: 'wan-2.1-14b',
      type: 'video',
      model_spec: {
        name: 'Wan 2.1 14B',
        deprecation: { date: '2026-06-01' },
        constraints: {
          model_type: 'text-to-video',
          aspect_ratios: ['16:9', '9:16'],
          resolutions: ['720p', '1080p'],
          durations: ['5', '10'],
          audio: false,
          audio_configurable: true,
        },
        model_sets: ['standard', 'premium'],
      },
    })
    expect(result.type).toBe('video')
    expect(result.constraints?.model_type).toBe('text-to-video')
    expect(result.constraints?.aspect_ratios).toEqual(['16:9', '9:16'])
    expect(result.constraints?.durations).toEqual(['5', '10'])
    expect(result.constraints?.audio).toBe(false)
    expect(result.model_sets).toEqual(['standard', 'premium'])
    expect(result.deprecation).toEqual({ date: '2026-06-01' })
  })

  it('no pricing property on VideoModel', () => {
    const result = normalizeVideoModel({ id: 'vid' })
    expect((result as unknown as Record<string, unknown>).pricing).toBeUndefined()
  })

  it('missing constraints → undefined', () => {
    const result = normalizeVideoModel({ id: 'vid' })
    expect(result.constraints).toBeUndefined()
  })

  it('model_sets from top-level raw fallback', () => {
    const result = normalizeVideoModel({ id: 'vid', model_sets: ['basic'] })
    expect(result.model_sets).toEqual(['basic'])
  })

  it('audio and video input constraints', () => {
    const result = normalizeVideoModel({
      id: 'vid',
      model_spec: {
        constraints: {
          audio_input: true,
          video_input: true,
        },
      },
    })
    expect(result.constraints?.audio_input).toBe(true)
    expect(result.constraints?.video_input).toBe(true)
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// normalizeEmbeddingModel
// ═══════════════════════════════════════════════════════════════════════════

describe('normalizeEmbeddingModel', () => {
  it('Venice embedding with input and output pricing', () => {
    const result = normalizeEmbeddingModel({
      id: 'text-embedding-ada-002',
      model_spec: {
        pricing: {
          input: { usd: 0.1 },
          output: { usd: 0.1 },
        },
      },
    })
    expect(result.type).toBe('embedding')
    expect(result.pricing.input).toBeCloseTo(0.1 / 1_000_000)
    expect(result.pricing.output).toBeCloseTo(0.1 / 1_000_000)
  })

  it('missing pricing → undefined fields', () => {
    const result = normalizeEmbeddingModel({ id: 'embed' })
    expect(result.pricing.input).toBeUndefined()
    expect(result.pricing.output).toBeUndefined()
  })

  it('base fields are correct', () => {
    const result = normalizeEmbeddingModel({ id: 'openai/embed-v3', name: 'Embed V3' })
    expect(result.id).toBe('openai/embed-v3')
    expect(result.provider).toBe('openai')
    expect(result.name).toBe('Embed V3')
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// normalizeTtsModel
// ═══════════════════════════════════════════════════════════════════════════

describe('normalizeTtsModel', () => {
  it('Venice TTS with pricing and voices', () => {
    const result = normalizeTtsModel({
      id: 'tts-1',
      model_spec: {
        pricing: { input: { usd: 15.0 } },
        voices: ['alloy', 'echo', 'fable'],
      },
    })
    expect(result.type).toBe('tts')
    expect(result.pricing.input).toBeCloseTo(15.0 / 1_000_000)
    expect(result.voices).toEqual(['alloy', 'echo', 'fable'])
  })

  it('missing voices → undefined', () => {
    const result = normalizeTtsModel({ id: 'tts-1' })
    expect(result.voices).toBeUndefined()
  })

  it('per-million conversion for pricing', () => {
    const result = normalizeTtsModel({
      id: 'tts-hd',
      model_spec: { pricing: { input: { usd: 30.0 } } },
    })
    expect(result.pricing.input).toBeCloseTo(30.0 / 1_000_000)
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// normalizeAsrModel
// ═══════════════════════════════════════════════════════════════════════════

describe('normalizeAsrModel', () => {
  it('Venice ASR with per_audio_second pricing', () => {
    const result = normalizeAsrModel({
      id: 'whisper-1',
      model_spec: {
        pricing: {
          per_audio_second: { usd: 0.006 },
        },
      },
    })
    expect(result.type).toBe('asr')
    expect(result.pricing.per_audio_second).toBe(0.006)
  })

  it('missing pricing → undefined', () => {
    const result = normalizeAsrModel({ id: 'whisper-1' })
    expect(result.pricing.per_audio_second).toBeUndefined()
  })

  it('base fields correct', () => {
    const result = normalizeAsrModel({ id: 'whisper-1', owned_by: 'openai' })
    expect(result.id).toBe('whisper-1')
    expect(result.provider).toBe('openai')
    expect(result.is_favorite).toBe(false)
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// normalizeInpaintModel
// ═══════════════════════════════════════════════════════════════════════════

describe('normalizeInpaintModel', () => {
  it('full inpaint model', () => {
    const result = normalizeInpaintModel({
      id: 'inpaint-v1',
      model_spec: {
        pricing: { generation: { usd: 0.05 } },
        constraints: {
          aspectRatios: ['1:1', '4:3'],
          combineImages: true,
        },
      },
    })
    expect(result.type).toBe('inpaint')
    expect(result.pricing.generation).toBe(0.05)
    expect(result.constraints?.aspectRatios).toEqual(['1:1', '4:3'])
    expect(result.constraints?.combineImages).toBe(true)
  })

  it('reads real Venice shape pricing.inpaint.usd', () => {
    const result = normalizeInpaintModel({
      id: 'qwen-edit',
      type: 'inpaint',
      model_spec: { pricing: { inpaint: { usd: 0.04, diem: 0.04 } } },
    })
    expect(result.pricing.generation).toBe(0.04)
  })

  it('prefers inpaint.usd over generation.usd when both are valid', () => {
    const result = normalizeInpaintModel({
      id: 'qwen-edit',
      model_spec: { pricing: { inpaint: { usd: 0.04 }, generation: { usd: 0.05 } } },
    })
    expect(result.pricing.generation).toBe(0.04)
  })

  it('falls back to generation.usd when inpaint.usd is null', () => {
    const result = normalizeInpaintModel({
      id: 'qwen-edit',
      model_spec: { pricing: { inpaint: { usd: null }, generation: { usd: 0.05 } } },
    })
    expect(result.pricing.generation).toBe(0.05)
  })

  it('falls back to generation.usd when inpaint.usd is non-numeric', () => {
    const result = normalizeInpaintModel({
      id: 'qwen-edit',
      model_spec: { pricing: { inpaint: { usd: 'n/a' }, generation: { usd: 0.05 } } },
    })
    expect(result.pricing.generation).toBe(0.05)
  })

  it('coerces numeric-string inpaint.usd', () => {
    const result = normalizeInpaintModel({
      id: 'qwen-edit',
      model_spec: { pricing: { inpaint: { usd: '0.04' } } },
    })
    expect(result.pricing.generation).toBe(0.04)
  })

  it('missing constraints → undefined', () => {
    const result = normalizeInpaintModel({ id: 'inpaint' })
    expect(result.constraints).toBeUndefined()
  })

  it('missing pricing → undefined generation', () => {
    const result = normalizeInpaintModel({ id: 'inpaint' })
    expect(result.pricing.generation).toBeUndefined()
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// normalizeUpscaleModel
// ═══════════════════════════════════════════════════════════════════════════

describe('normalizeUpscaleModel', () => {
  it('full upscale model', () => {
    const result = normalizeUpscaleModel({
      id: 'esrgan-4x',
      model_spec: {
        pricing: { generation: { usd: 0.08 } },
      },
    })
    expect(result.type).toBe('upscale')
    expect(result.pricing.generation).toBe(0.08)
  })

  it('missing everything except id → valid UpscaleModel', () => {
    const result = normalizeUpscaleModel({ id: 'upscale-bare' })
    expect(result.type).toBe('upscale')
    expect(result.id).toBe('upscale-bare')
    expect(result.pricing.generation).toBeUndefined()
    expect(result.is_favorite).toBe(false)
  })
})

describe('rerank type', () => {
  it('resolves type "rerank" to the rerank type', () => {
    expect(defaultModelNormalizer({ id: 'Salesforce/Llama-Rank-V1', type: 'rerank' }).type).toBe(
      'rerank',
    )
  })

  it('resolves type "reranking" to the rerank type', () => {
    expect(defaultModelNormalizer({ id: 'cohere/rerank-v3.5', type: 'reranking' }).type).toBe(
      'rerank',
    )
  })

  it('keeps the identity rerank entry and the reranking alias in TYPE_ALIASES', () => {
    expect(TYPE_ALIASES.rerank).toBe('rerank')
    expect(TYPE_ALIASES.reranking).toBe('rerank')
  })

  it('normalizeRerankModel keeps name, provider, context length and pricing from the text normalizer', () => {
    const input = {
      id: 'cohere/rerank-v3.5',
      name: 'Rerank 3.5',
      owned_by: 'cohere',
      context_length: 4096,
      pricing: { prompt: '0.000002', completion: '0' },
    }
    const text = normalizeTextModel(input)
    const rerank = normalizeRerankModel(input)
    expect(rerank.type).toBe('rerank')
    expect(rerank.name).toBe(text.name)
    expect(rerank.provider).toBe(text.provider)
    expect(rerank.context_length).toBe(text.context_length)
    expect(rerank.context_length).toBe(4096)
    expect(rerank.pricing).toEqual(text.pricing)
    expect(rerank).toEqual({ ...text, type: 'rerank' })
  })

  it('detects rerank from the model id when the entry has no type', () => {
    const result = defaultModelNormalizer({
      id: 'BAAI/bge-reranker-v2-m3',
      object: 'model',
      owned_by: 'baai',
    })
    expect(result.type).toBe('rerank')
    expect(result).toEqual({
      ...normalizeTextModel({ id: 'BAAI/bge-reranker-v2-m3', object: 'model', owned_by: 'baai' }),
      type: 'rerank',
    })
  })

  it('keeps an explicit canonical type over the id heuristic', () => {
    expect(defaultModelNormalizer({ id: 'foo-reranker', type: 'text' }).type).toBe('text')
  })
})

describe('created', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('a missing created is 0, never the current time', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2030, 0, 1) })
    expect(defaultModelNormalizer({ id: 'acme-1' }).created).toBe(0)
    expect(extractBaseFields({ id: 'acme-1', created: null }).created).toBe(0)
  })

  it('released wins over created', () => {
    expect(
      defaultModelNormalizer({ id: 'a/b', released: 1745798400, created: 1755815280 }).created,
    ).toBe(1745798400)
  })

  it('a null released falls back to created', () => {
    expect(defaultModelNormalizer({ id: 'a/b', released: null, created: 1755815280 }).created).toBe(
      1755815280,
    )
  })
})

describe('clearSharedCreated', () => {
  const models = (count: number, created: (i: number) => number) =>
    Array.from({ length: count }, (_, i) => ({ id: `m-${i}`, created: created(i) }))

  it('clearSharedCreated zeroes a list of 10+ that all share one date', () => {
    const input = models(10, () => 42)
    const out = clearSharedCreated(input)
    expect(out).not.toBe(input)
    expect(out.map((m) => m.created)).toEqual(Array(10).fill(0))
    expect(out.map((m) => m.id)).toEqual(input.map((m) => m.id))
    // The input is not mutated.
    expect(input.every((m) => m.created === 42)).toBe(true)
  })

  it('clearSharedCreated returns the same array for 9 models, an already-zero shared value, or mixed values', () => {
    const nine = models(9, () => 42)
    expect(clearSharedCreated(nine)).toBe(nine)
    const zero = models(12, () => 0)
    expect(clearSharedCreated(zero)).toBe(zero)
    const mixed = models(12, (i) => (i === 0 ? 7 : 42))
    expect(clearSharedCreated(mixed)).toBe(mixed)
    const empty: Array<{ created: number }> = []
    expect(clearSharedCreated(empty, 0)).toBe(empty)
  })

  it('clearSharedCreated honours a custom minCount', () => {
    const three = models(3, () => 42)
    expect(clearSharedCreated(three, 3).map((m) => m.created)).toEqual([0, 0, 0])
    expect(clearSharedCreated(three, 4)).toBe(three)
  })
})

// ─── Malformed items ────────────────────────────────────────────────────────

describe('malformed items', () => {
  it('string usd values in image pricing become numbers', () => {
    const result = normalizeImageModel(
      veniceRaw('acme-image', 'image', {
        pricing: {
          generation: { usd: '0.04' },
          upscale: { '2x': { usd: '0.02' } },
          resolutions: { '1K': { usd: '0.18' } },
        },
      }),
    )
    expect(result.pricing.generation).toBe(0.04)
    expect(result.pricing.upscale_2x).toBe(0.02)
    expect(result.pricing.resolutions).toEqual({ '1K': 0.18 })
  })

  it('a resolution price that is not numeric is skipped', () => {
    const result = normalizeImageModel(
      veniceRaw('acme-image', 'image', {
        pricing: { resolutions: { '1K': { usd: 'n/a' }, '2K': { usd: null }, '4K': { usd: 0.3 } } },
      }),
    )
    expect(result.pricing.resolutions).toEqual({ '4K': 0.3 })
  })

  it('string per_audio_second becomes a number', () => {
    const result = normalizeAsrModel(
      veniceRaw('acme-asr', 'asr', { pricing: { per_audio_second: { usd: '0.006' } } }),
    )
    expect(result.pricing.per_audio_second).toBe(0.006)
  })

  it('string usd values in upscale, embedding, tts and text pricing become numbers', () => {
    expect(
      normalizeUpscaleModel(
        veniceRaw('acme-up', 'upscale', { pricing: { generation: { usd: '0.02' } } }),
      ).pricing.generation,
    ).toBe(0.02)
    expect(
      normalizeEmbeddingModel(
        veniceRaw('acme-embed', 'embedding', {
          pricing: { input: { usd: '1' }, output: { usd: '2' } },
        }),
      ).pricing,
    ).toEqual({ input: 1e-6, output: 2e-6 })
    expect(
      normalizeTtsModel(veniceRaw('acme-tts', 'tts', { pricing: { input: { usd: '3' } } })).pricing
        .input,
    ).toBe(3e-6)
    expect(
      normalizeTextModel(
        veniceRaw('acme-text', 'text', {
          pricing: {
            input: { usd: '1' },
            output: { usd: '2' },
            cache_input: { usd: '0.5' },
            cache_write: { usd: '4' },
          },
        }),
      ).pricing,
    ).toEqual({ prompt: 1e-6, completion: 2e-6, cache_input: 5e-7, cache_write: 4e-6 })
  })

  it('a usd value that is not numeric gives no price', () => {
    expect(
      normalizeTextModel(veniceRaw('acme-text', 'text', { pricing: { input: { usd: { a: 1 } } } }))
        .pricing.prompt,
    ).toBeUndefined()
    expect(
      normalizeImageModel(
        veniceRaw('acme-image', 'image', { pricing: { generation: { usd: 'n/a' } } }),
      ).pricing.generation,
    ).toBeUndefined()
  })

  it('a finite numeric raw id is kept as a string', () => {
    expect(extractBaseFields({ id: 42 }).id).toBe('42')
    expect(defaultModelNormalizer({ id: 42 }).id).toBe('42')
    expect(defaultModelNormalizer({ id: 0 }).id).toBe('0')
    expect(defaultModelNormalizer({ model_id: 7 }).id).toBe('7')
  })

  it('a NaN, Infinity, blank or object id is treated as missing', () => {
    for (const id of [NaN, Infinity, -Infinity, '', '   ', { a: 1 }, true, null]) {
      expect(() => extractBaseFields({ id })).toThrow('Model missing required id field')
      expect(() => defaultModelNormalizer({ id })).toThrow('Model missing required id field')
    }
  })

  it('an infinite or blank price gives no price', () => {
    for (const usd of ['Infinity', JSON.parse('1e400') as number, '1e400', '', '   ', true, [5]]) {
      const image = normalizeImageModel(
        veniceRaw('acme-image', 'image', {
          pricing: {
            generation: { usd },
            upscale: { '2x': { usd }, '4x': { usd } },
            resolutions: { '1K': { usd } },
          },
        }),
      )
      expect(image.pricing).toEqual({
        generation: undefined,
        upscale_2x: undefined,
        upscale_4x: undefined,
        resolutions: {},
      })
      expect(
        normalizeUpscaleModel(veniceRaw('acme-up', 'upscale', { pricing: { generation: { usd } } }))
          .pricing.generation,
      ).toBeUndefined()
      expect(
        normalizeAsrModel(veniceRaw('acme-asr', 'asr', { pricing: { per_audio_second: { usd } } }))
          .pricing.per_audio_second,
      ).toBeUndefined()
      expect(
        normalizeInpaintModel(veniceRaw('acme-inp', 'inpaint', { pricing: { inpaint: { usd } } }))
          .pricing.generation,
      ).toBeUndefined()
      expect(
        normalizeTextModel(veniceRaw('acme-text', 'text', { pricing: { input: { usd } } })).pricing
          .prompt,
      ).toBeUndefined()
      expect(
        normalizeEmbeddingModel(veniceRaw('acme-emb', 'embedding', { pricing: { input: { usd } } }))
          .pricing.input,
      ).toBeUndefined()
      expect(
        normalizeTtsModel(veniceRaw('acme-tts', 'tts', { pricing: { input: { usd } } })).pricing
          .input,
      ).toBeUndefined()
      expect(
        normalizeTextModel({ id: 'acme-or', pricing: { prompt: usd, completion: usd } }).pricing,
      ).toMatchObject({ prompt: undefined, completion: undefined })
      expect(
        normalizeTextModel({
          id: 'acme/v',
          type: 'language',
          pricing: { input: usd, output: '0.000002' },
        }).pricing,
      ).toMatchObject({ prompt: undefined, completion: 2e-6 })
    }
  })

  it('model_id is used when id is not usable', () => {
    expect(defaultModelNormalizer({ id: NaN, model_id: 'acme-model' }).id).toBe('acme-model')
    expect(defaultModelNormalizer({ id: '  ', model_id: 'acme-model' }).id).toBe('acme-model')
    expect(defaultModelNormalizer({ id: 42, model_id: 'acme-model' }).id).toBe('42')
  })

  it('an object owned_by yields an empty provider', () => {
    expect(extractBaseFields({ id: 'm', owned_by: { name: 'acme' } }).provider).toBe('')
  })

  it('a pricing value that is not an object does not throw', () => {
    for (const pricing of ['free', 0.5, true, ['a']]) {
      const result = normalizeTextModel({ id: 'acme-text', pricing })
      expect(result.pricing).toEqual({
        prompt: undefined,
        completion: undefined,
        cache_input: undefined,
        cache_write: undefined,
      })
    }
  })

  it('junk in place of objects does not throw', () => {
    const junk = [null, 'x', 3, true, [], ['x']]
    for (const v of junk) {
      const item = {
        id: 'acme-model',
        type: v,
        model_spec: v,
        pricing: v,
        metadata: v,
        cost: v,
        architecture: v,
        modalities: v,
        output_modalities: v,
        owned_by: v,
        organization: v,
        deprecation: v,
        created: v,
      }
      expect(() => defaultModelNormalizer(item)).not.toThrow()
      for (const type of ['image', 'upscale', 'asr', 'embedding', 'tts', 'video', 'inpaint']) {
        expect(() => defaultModelNormalizer({ ...item, type })).not.toThrow()
        expect(() =>
          defaultModelNormalizer({ ...item, type, model_spec: { pricing: v, constraints: v } }),
        ).not.toThrow()
      }
    }
  })

  it('a type that names an Object.prototype key resolves to text', () => {
    expect(defaultModelNormalizer({ id: 'acme-model', type: 'constructor' }).type).toBe('text')
    expect(defaultModelNormalizer({ id: 'acme-model', type: 'toString' }).type).toBe('text')
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// Per-token prices and context length on image and TTS models
// ═══════════════════════════════════════════════════════════════════════════

describe('normalizeImageModel: per-token prices and context length', () => {
  const openRouterImage = {
    id: 'acme/foo-image',
    context_length: 32768,
    architecture: { output_modalities: ['image', 'text'] },
    pricing: {
      prompt: '0.000002',
      completion: '0.00001',
      input_cache_read: '0.0000002',
      input_cache_write: '0.000000375',
    },
  }

  it('keeps prompt, completion, cache prices and context length when the provider sends them', () => {
    const m = normalizeImageModel(openRouterImage)
    expect(m.context_length).toBe(32768)
    expect(m.pricing.prompt).toBe(0.000002)
    expect(m.pricing.completion).toBe(0.00001)
    expect(m.pricing.cache_input).toBe(0.0000002)
    expect(m.pricing.cache_write).toBe(0.000000375)
  })

  it('reads the same values as the text normalizer for the same raw item', () => {
    const items: Record<string, unknown>[] = [
      openRouterImage,
      { id: 'a-image', pricing: { prompt: '-1', completion: -1 }, context_window: '4096' },
      { id: 'a-image', pricing: { prompt: 0, completion: '0' }, max_context_length: 2048 },
      { id: 'a-image', pricing: { prompt: 'Infinity', completion: '  ', cache_input: '1e400' } },
      { id: 'a-image', pricing: { cache_input: '0.1', cache_write: 0.2 } },
    ]
    for (const raw of items) {
      const image = normalizeImageModel(raw)
      const text = normalizeTextModel(raw)
      expect(image.context_length).toBe(text.context_length)
      expect(image.pricing.prompt).toBe(text.pricing.prompt)
      expect(image.pricing.completion).toBe(text.pricing.completion)
      expect(image.pricing.cache_input).toBe(text.pricing.cache_input)
      expect(image.pricing.cache_write).toBe(text.pricing.cache_write)
    }
  })

  it('coerces numeric strings and drops negative prices', () => {
    const m = normalizeImageModel({
      id: 'a-image',
      context_length: '8192',
      pricing: { prompt: '-1', completion: '0.00003' },
    })
    expect(m.context_length).toBe(8192)
    expect(m.pricing.prompt).toBeUndefined()
    expect(m.pricing.completion).toBe(0.00003)
  })

  it('keeps zero prices as zero', () => {
    const m = normalizeImageModel({ id: 'a-image', pricing: { prompt: '0', completion: 0 } })
    expect(m.pricing.prompt).toBe(0)
    expect(m.pricing.completion).toBe(0)
  })

  it('falls back to max_context_length', () => {
    expect(normalizeImageModel({ id: 'a-image', max_context_length: 4096 }).context_length).toBe(
      4096,
    )
  })

  it('leaves the fields undefined when the provider does not send them', () => {
    const m = normalizeImageModel({
      id: 'flux-dev',
      model_spec: { pricing: { generation: { usd: 0.04 } } },
    })
    expect(m.context_length).toBeUndefined()
    expect(m.pricing).toEqual({
      generation: 0.04,
      upscale_2x: undefined,
      upscale_4x: undefined,
      resolutions: undefined,
      prompt: undefined,
      completion: undefined,
      cache_input: undefined,
      cache_write: undefined,
    })
  })

  it('does not read input/output as prompt/completion, but keeps the cache price next to them', () => {
    const m = normalizeImageModel({
      id: 'acme/foo-image',
      context_window: 65536,
      pricing: { input: '0.000002', output: '0.000012', input_cache_read: '0.0000002' },
    })
    expect(m.pricing.prompt).toBeUndefined()
    expect(m.pricing.completion).toBeUndefined()
    expect(m.pricing.cache_input).toBe(0.0000002)
    expect(m.context_length).toBe(65536)
  })

  it('reads a Together AI cache price per million tokens and drops cache prices next to all-zero input/output', () => {
    const together = normalizeImageModel({
      id: 'acme/foo-image',
      pricing: { input: 1, output: 2, input_cache_read: 0.5, hourly: 0, finetune: 0 },
    })
    expect(together.pricing.prompt).toBeUndefined()
    expect(together.pricing.cache_input).toBeCloseTo(0.5 / 1_000_000)
    const allZero = normalizeImageModel({
      id: 'acme/foo-image',
      pricing: { input: 0, output: 0, input_cache_read: '0.0000002' },
    })
    expect(allZero.pricing.cache_input).toBeUndefined()
  })

  it('reads no per-token price from a pricing object priced per character or second', () => {
    const m = normalizeImageModel({
      id: 'a-image',
      pricing: { prompt: '0.1', speech_output_cost_per_second: '0.01' },
    })
    expect(m.pricing.prompt).toBeUndefined()
  })
})

describe('normalizeTtsModel: cache price and context length', () => {
  const groqSpeech = {
    id: 'acme/speech-v1',
    context_length: 4000,
    output_modalities: ['speech'],
    pricing: { prompt: '0.000022', input_cache_read: '0.000011' },
  }

  it('keeps the context length, but no cache price next to a per-character prompt', () => {
    const m = normalizeTtsModel(groqSpeech)
    expect(m.context_length).toBe(4000)
    expect(m.pricing.cache_input).toBeUndefined()
    expect(
      normalizeTtsModel({
        id: 'acme/speech-v2',
        output_modalities: ['speech'],
        pricing: { prompt: '0.000022', cache_input: '0.000011' },
      }).pricing.cache_input,
    ).toBeUndefined()
  })

  it('keeps the cache price when the same pricing object gives a per-token input price', () => {
    const m = normalizeTtsModel({
      id: 'acme/speech-v3',
      pricing: { input: '0.0000005', input_cache_read: '0.0000001' },
    })
    expect(m.pricing.input).toBe(5e-7)
    expect(m.pricing.cache_input).toBe(1e-7)
  })

  it('still reads no input price from a top-level prompt', () => {
    expect(normalizeTtsModel(groqSpeech).pricing.input).toBeUndefined()
  })

  it('coerces strings, drops negative cache prices and keeps zero', () => {
    expect(
      normalizeTtsModel({
        id: 's',
        context_window: '448',
        pricing: { input: '0.000001', input_cache_read: '-1' },
      }),
    ).toMatchObject({ context_length: 448, pricing: { cache_input: undefined } })
    expect(
      normalizeTtsModel({ id: 's', pricing: { input: '0.000001', input_cache_read: '0.0000001' } })
        .pricing.cache_input,
    ).toBe(1e-7)
    expect(
      normalizeTtsModel({ id: 's', pricing: { input: '0.000001', input_cache_read: 0 } }).pricing
        .cache_input,
    ).toBe(0)
  })

  it('reads no cache price from a Together AI object, which gives no per-token input', () => {
    const m = normalizeTtsModel({
      id: 'acme/speech',
      pricing: { input: 65, output: 0, input_cache_read: 5, hourly: 0, finetune: 0 },
    })
    expect(m.pricing.input).toBeUndefined()
    expect(m.pricing.cache_input).toBeUndefined()
  })

  it('falls back to max_context_length', () => {
    expect(normalizeTtsModel({ id: 's', max_context_length: 4096 }).context_length).toBe(4096)
  })

  it('leaves the fields undefined when the provider does not send them', () => {
    const m = normalizeTtsModel({
      id: 'tts-1',
      model_spec: { pricing: { input: { usd: 15 } }, voices: ['alloy'] },
    })
    expect(m.context_length).toBeUndefined()
    expect(m.pricing).toEqual({ input: 15 / 1_000_000, cache_input: undefined })
  })

  it('keeps the per-token input/output rule: Vercel input is read, Together and per-character are not', () => {
    expect(normalizeTtsModel({ id: 'v', pricing: { input: '0.000015' } }).pricing.input).toBe(
      0.000015,
    )
    expect(
      normalizeTtsModel({ id: 't', pricing: { input: 65, output: 0, hourly: 0 } }).pricing.input,
    ).toBeUndefined()
    const perChar = normalizeTtsModel({
      id: 'c',
      pricing: {
        input: '0.00003',
        input_cache_read: '0.1',
        speech_input_character_cost: '0.00003',
      },
    })
    expect(perChar.pricing.input).toBeUndefined()
    expect(perChar.pricing.cache_input).toBeUndefined()
  })
})

// ═══════════════════════════════════════════════════════════════════════════
// Value edge cases
// ═══════════════════════════════════════════════════════════════════════════

describe('normalizer value edge cases', () => {
  type Text = { name: string; context_length?: number; created: number }
  const text = (r: Record<string, unknown>) => defaultModelNormalizer(r) as unknown as Text

  it('toNum rejects booleans and non-finite values', () => {
    expect(toNum(true)).toBeUndefined()
    expect(toNum(false)).toBeUndefined()
    expect(toNum(Infinity)).toBeUndefined()
    expect(toNum(-Infinity)).toBeUndefined()
    expect(toNum('Infinity')).toBeUndefined()
    expect(toNum('42')).toBe(42)
  })

  it('a whitespace-only name falls back to the next name source', () => {
    // The chain is model_spec.name, name, display_name, id.
    expect(text({ id: 'acme/m1', name: '   ', display_name: 'M One' }).name).toBe('M One')
    expect(text({ id: 'acme/m1', display_name: '   ' }).name).toBe('acme/m1')
    expect(text({ id: 'acme/m1', model_spec: { name: ' ' }, name: 'M One' }).name).toBe('M One')
  })

  it('0 or negative max_context_length is unknown', () => {
    for (const v of [0, -1, '0']) {
      expect(text({ id: 'm', max_context_length: v }).context_length).toBeUndefined()
    }
    expect(text({ id: 'm', context_length: 0, context_window: 8192 }).context_length).toBe(8192)
  })

  it('Infinity context_length is unknown and Infinity created is 0', () => {
    const m = text({ id: 'm', context_length: Infinity, created: Infinity })
    expect(m.context_length).toBeUndefined()
    expect(m.created).toBe(0)
  })

  it('the normalizer reads a raw numeric epoch-seconds deprecation date', () => {
    const secs = Date.UTC(2025, 0, 1) / 1000
    for (const r of [
      { id: 'm', deprecation: { date: secs } },
      { id: 'm', model_spec: { deprecation: { date: secs } } },
      { id: 'm', shutdown_date: secs },
    ]) {
      const date = defaultModelNormalizer(r).deprecation?.date
      expect(date).toBe(String(secs))
      expect(isDeprecated(date!, Date.UTC(2026, 0, 1))).toBe(true)
    }
    expect(
      defaultModelNormalizer({ id: 'm', deprecation: { date: Infinity } }).deprecation,
    ).toBeUndefined()
    expect(
      defaultModelNormalizer({ id: 'm', deprecation: { date: true } }).deprecation,
    ).toBeUndefined()
  })
})
