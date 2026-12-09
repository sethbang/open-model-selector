import { describe, it, expect } from 'vitest'
import { defaultModelNormalizer } from './index'
import { normalizeTextModel } from './text'
import type { EmbeddingModel, RerankModel, TextModel, TtsModel } from '../../types'

const asText = (raw: Record<string, unknown>) => {
  const m = defaultModelNormalizer(raw)
  expect(m.type).toBe('text')
  return m as TextModel
}

// Together's pricing object: per-million numbers next to `hourly`/`finetune` and other keys.
const together = (prices: Record<string, unknown>) => ({
  hourly: 0,
  base: 0,
  finetune: 0,
  image_pixel: 0,
  transcribe: 0,
  image: 0,
  video: 0,
  ...prices,
})

describe('input/output pricing (Vercel AI Gateway, Together AI)', () => {
  it('Vercel per-token strings become prompt/completion/cache prices', () => {
    const m = asText({
      id: 'alibaba/qwen-3-14b',
      type: 'language',
      pricing: { input: '0.00000012', output: '0.00000024', input_cache_read: '0.00000003' },
    })
    expect(m.pricing.prompt).toBe(1.2e-7)
    expect(m.pricing.completion).toBe(2.4e-7)
    expect(m.pricing.cache_input).toBe(3e-8)
    expect(m.pricing.cache_write).toBeUndefined()
  })

  it('Vercel cache write price is read', () => {
    const m = asText({
      id: 'acme/cached-1',
      type: 'language',
      pricing: { input: '0.000003', output: '0.000015', input_cache_write: '0.00000375' },
    })
    expect(m.pricing.cache_write).toBe(3.75e-6)
  })

  it('Together per-million numbers are converted', () => {
    const m = asText({
      id: 'deepseek-ai/DeepSeek-V3.1',
      type: 'chat',
      pricing: together({ input: 0.6, output: 1.7, cached_input: 0.3 }),
    })
    expect(m.pricing.prompt).toBe(6e-7)
    expect(m.pricing.completion).toBe(1.7e-6)
    expect(m.pricing.cache_input).toBe(3e-7)
  })

  it('Together per-million numeric strings are converted', () => {
    const m = asText({
      id: 'acme/strings-1',
      type: 'chat',
      pricing: together({ input: '0.6', output: '1.7' }),
    })
    expect(m.pricing.prompt).toBe(6e-7)
    expect(m.pricing.completion).toBe(1.7e-6)
  })

  it('all-zero input/output is unknown, not free', () => {
    const m = asText({
      id: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      type: 'chat',
      pricing: together({ input: 0, output: 0, cached_input: 0.5 }),
    })
    expect(m.pricing.prompt).toBeUndefined()
    expect(m.pricing.completion).toBeUndefined()
    expect(m.pricing.cache_input).toBeUndefined()
    expect(m.pricing.cache_write).toBeUndefined()

    const vercel = asText({ id: 'acme/zero-1', type: 'language', pricing: { input: '0' } })
    expect(vercel.pricing.prompt).toBeUndefined()
  })

  it('one zero next to a real price stays zero', () => {
    const m = asText({
      id: 'acme/eval-1',
      type: 'language',
      pricing: { input: '0.0000001', output: '0' },
    })
    expect(m.pricing.prompt).toBe(1e-7)
    expect(m.pricing.completion).toBe(0)
  })

  it('an id marked free keeps a zero price', () => {
    const m = asText({
      id: 'nvidia/nemotron-3.5-lightning-free',
      type: 'language',
      pricing: { input: '0', output: '0' },
    })
    expect(m.pricing.prompt).toBe(0)
    expect(m.pricing.completion).toBe(0)
    expect(
      asText({ id: 'acme/model:free', type: 'language', pricing: { input: '0', output: '0' } })
        .pricing.prompt,
    ).toBe(0)
    // "free" inside a word does not mark the model free.
    expect(
      asText({ id: 'acme/freeform-1', type: 'language', pricing: { input: '0', output: '0' } })
        .pricing.prompt,
    ).toBeUndefined()
  })

  it('OpenRouter zero prompt/completion still means free', () => {
    const m = asText({
      id: 'acme/openrouter-1',
      pricing: { prompt: '0', completion: '0', input_cache_read: '0' },
    })
    expect(m.pricing.prompt).toBe(0)
    expect(m.pricing.completion).toBe(0)
    expect(m.pricing.cache_input).toBe(0)
  })

  it('OpenRouter -1 price is unknown, not negative', () => {
    const m = asText({
      id: 'acme/router-1',
      pricing: { prompt: '-1', completion: '-1', input_cache_read: '-1' },
    })
    expect(m.pricing.prompt).toBeUndefined()
    expect(m.pricing.completion).toBeUndefined()
    expect(m.pricing.cache_input).toBeUndefined()
    const io = asText({ id: 'acme/router-2', type: 'language', pricing: { input: '-1' } })
    expect(io.pricing.prompt).toBeUndefined()
  })

  it('an object with prompt/completion is read as OpenRouter, not as input/output', () => {
    const m = asText({
      id: 'acme/both-1',
      pricing: { prompt: '0.000001', completion: '0.000002', input: '5', output: '5' },
    })
    expect(m.pricing.prompt).toBe(0.000001)
    expect(m.pricing.completion).toBe(0.000002)
  })

  it('tiered, regional and fast prices are ignored', () => {
    const m = asText({
      id: 'acme/tiered-1',
      type: 'language',
      pricing: {
        input: '0.000001',
        output: '0.000002',
        input_tiers: [{ cost: '0.000009', min: 0 }],
        regional: { us: { input: '0.000009' } },
        fast: { input: '0.000009' },
      },
    })
    expect(m.pricing.prompt).toBe(0.000001)
    expect(m.pricing.completion).toBe(0.000002)
  })

  it('rerank and embedding models read input/output prices', () => {
    const rerank = defaultModelNormalizer({
      id: 'acme/rerank-1',
      type: 'reranking',
      pricing: { input: '0.00000002' },
    }) as RerankModel
    expect(rerank.type).toBe('rerank')
    expect(rerank.pricing.prompt).toBe(2e-8)

    const embedding = defaultModelNormalizer({
      id: 'BAAI/bge-base-en-v1.5',
      type: 'embedding',
      pricing: together({ input: 0.008, output: 0.008 }),
    }) as EmbeddingModel
    expect(embedding.type).toBe('embedding')
    expect(embedding.pricing.input).toBe(8e-9)
    expect(embedding.pricing.output).toBe(8e-9)
  })

  it('Venice model_spec pricing still wins for embedding and TTS', () => {
    const embedding = defaultModelNormalizer({
      id: 'acme/embed-1',
      type: 'embedding',
      pricing: { input: '0.000009' },
      model_spec: { pricing: { input: { usd: 0.15 }, output: { usd: 0.6 } } },
    }) as EmbeddingModel
    expect(embedding.pricing.input).toBe(1.5e-7)
    expect(embedding.pricing.output).toBe(6e-7)

    const tts = defaultModelNormalizer({
      id: 'acme/tts-1',
      type: 'tts',
      pricing: { input: '0.000009' },
      model_spec: { pricing: { input: { usd: 15 } } },
    }) as TtsModel
    expect(tts.pricing.input).toBe(1.5e-5)
  })

  it('per-character speech prices are not read as per-token', () => {
    const m = defaultModelNormalizer({
      id: 'elevenlabs/eleven-v3',
      type: 'speech',
      pricing: { input: '0.00008', speech_input_character_cost: '0.00008' },
    }) as TtsModel
    expect(m.type).toBe('tts')
    expect(m.pricing.input).toBeUndefined()

    const perSecond = defaultModelNormalizer({
      id: 'acme/music-1',
      type: 'speech',
      pricing: { input: '0.00008', speech_output_cost_per_second: '0.0025' },
    }) as TtsModel
    expect(perSecond.pricing.input).toBeUndefined()

    // Together's audio `input` has no known unit, so it stays unpriced.
    const togetherTts = defaultModelNormalizer({
      id: 'acme/together-tts-1',
      type: 'audio',
      pricing: together({ input: 20, output: 0 }),
    }) as TtsModel
    expect(togetherTts.type).toBe('tts')
    expect(togetherTts.pricing.input).toBeUndefined()
  })

  it('input next to a per-character or per-second unit key gives no per-token price', () => {
    const cases: Array<Record<string, unknown>> = [
      { input: '0.00008', speech_input_character_cost: '0.00008' },
      { input: '0.00008', output: '0.0001', speech_output_cost_per_second: '0.0025' },
      { input: '0.00001', transcription_duration_cost_per_second: '0.00005' },
      { input: '0.00008', input_cache_read: '0.00001', speech_input_character_cost: '0.00008' },
      together({ input: 0.5, output: 0.5, transcribe: { price_per_minute: 0.0015 } }),
    ]
    for (const pricing of cases) {
      // Read as text, as a wrapper that turns speech or transcription models back into text does.
      const m = normalizeTextModel({ id: 'acme/unit-1', pricing })
      expect(m.pricing, JSON.stringify(pricing)).toEqual({
        prompt: undefined,
        completion: undefined,
        cache_input: undefined,
        cache_write: undefined,
      })
    }
    // A realtime session cost is charged on top of token prices, so the token prices stay.
    const realtime = normalizeTextModel({
      id: 'acme/realtime-1',
      pricing: {
        input: '0.0000018',
        output: '0.000009',
        realtime_session_duration_cost_per_second: '0.0013',
      },
    })
    expect(realtime.pricing.prompt).toBe(1.8e-6)
  })

  it('Vercel token-priced TTS is read', () => {
    const m = defaultModelNormalizer({
      id: 'google/gemini-3.8-flash-tts',
      type: 'speech',
      pricing: { input: '0.0000005', output: '0.000009', audio_output_token_cost: '0.000009' },
    }) as TtsModel
    expect(m.type).toBe('tts')
    expect(m.pricing.input).toBe(5e-7)
  })
})

interface DatasetFile {
  provider: string
  data: Record<string, unknown>[]
}

const modules = (
  import.meta as unknown as {
    glob: (p: string, o: { eager: true; import: 'default' }) => Record<string, DatasetFile>
  }
).glob('../../../test-fixtures/dataset/*.json', { eager: true, import: 'default' })

describe('pricing reader edge cases', () => {
  it('all-zero rule holds when one price is negative and the other 0', () => {
    const m = asText({
      id: 'acme/neg-1',
      type: 'chat',
      pricing: { input: '0', output: '-1' },
    })
    expect(m.pricing.prompt).toBeUndefined()
    expect(m.pricing.completion).toBeUndefined()
  })

  it('free-ID check reads model_id', () => {
    const m = asText({
      id: 'x',
      model_id: 'acme/m:free',
      type: 'chat',
      pricing: { input: '0', output: '0' },
    })
    expect(m.pricing.prompt).toBe(0)
    expect(m.pricing.completion).toBe(0)
  })

  it('embedding reader reads prompt/completion', () => {
    const m = defaultModelNormalizer({
      id: 'acme/embed-2',
      type: 'embedding',
      pricing: { prompt: '0.0000001' },
    }) as EmbeddingModel
    expect(m.type).toBe('embedding')
    expect(m.pricing.input).toBe(1e-7)
    expect(m.pricing.output).toBeUndefined()
  })
})

describe('input/output pricing in the fixture dataset', () => {
  it('every input/output-shaped pricing item in the dataset matches exactly one unit rule', () => {
    // Each rule is stated from what the provider sends, independently of the normalizer:
    // Together's object carries `hourly` and `finetune` with numeric prices (per million),
    // Vercel's carries neither and sends prices as strings (per token).
    const perMillion = (p: Record<string, unknown>) =>
      'hourly' in p &&
      'finetune' in p &&
      [p.input, p.output].every((v) => v === undefined || typeof v === 'number')
    const perToken = (p: Record<string, unknown>) =>
      !('hourly' in p) &&
      !('finetune' in p) &&
      [p.input, p.output].every((v) => v === undefined || typeof v === 'string')

    const fallsThrough: string[] = []
    const counts: Record<string, { perMillion: number; perToken: number }> = {}
    for (const { provider, data } of Object.values(modules)) {
      for (const raw of data) {
        const p = raw.pricing as Record<string, unknown> | undefined
        if (!p || typeof p !== 'object') continue
        if (!('input' in p) && !('output' in p)) continue
        if ('prompt' in p || 'completion' in p) continue
        const million = perMillion(p)
        const token = perToken(p)
        if (million === token) {
          fallsThrough.push(`${provider}: ${String(raw.id)}`)
          continue
        }
        const c = (counts[provider] ??= { perMillion: 0, perToken: 0 })
        if (million) c.perMillion++
        else c.perToken++
      }
    }
    expect(fallsThrough).toEqual([])
    // Only Together is per million, and only Vercel is per token.
    expect(Object.keys(counts).sort()).toEqual(['together', 'vercel'])
    expect(counts.together.perToken).toBe(0)
    expect(counts.vercel.perMillion).toBe(0)
  })

  it('every input/output price read from the dataset is a plausible per-token price', () => {
    const implausible: string[] = []
    for (const { provider, data } of Object.values(modules)) {
      if (provider !== 'together' && provider !== 'vercel') continue
      for (const raw of data) {
        const m = defaultModelNormalizer(raw) as unknown as {
          id: string
          pricing?: Record<string, unknown>
        }
        for (const [key, v] of Object.entries(m.pricing ?? {})) {
          // Per-token prices are below $1 per thousand tokens.
          if (typeof v === 'number' && (v < 0 || v > 1e-3)) {
            implausible.push(`${provider}: ${m.id} ${key}=${v}`)
          }
        }
      }
    }
    expect(implausible).toEqual([])
  })
})
