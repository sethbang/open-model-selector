/**
 * Fixture-driven characterization tests over the committed, scrubbed provider
 * dataset (test-fixtures/dataset/*.json — see its README).
 *
 * The snapshots deliberately pin the current behaviour, including known bugs
 * (pricing drops, junk provider values, created=0/future). Fixes should
 * show up as reviewed snapshot diffs, not be made here.
 */
import { afterAll, describe, it, expect, vi } from 'vitest'
import { defaultModelNormalizer } from './index'

const KNOWN_TYPES = [
  'text',
  'image',
  'video',
  'embedding',
  'tts',
  'asr',
  'upscale',
  'inpaint',
  'rerank',
]

interface DatasetFile {
  provider: string
  capturedAt: string
  count: number
  data: Record<string, unknown>[]
}

// Vite-resolved glob keeps this free of Node typings (the package has no @types/node).
const modules = (
  import.meta as unknown as {
    glob: (p: string, o: { eager: true; import: 'default' }) => Record<string, DatasetFile>
  }
).glob('../../../test-fixtures/dataset/*.json', { eager: true, import: 'default' })
const files = Object.keys(modules).sort()

const EXPECTED_PROVIDERS = [
  'cerebras',
  'deepseek',
  'google-ai',
  'groq',
  'helicone',
  'mistral',
  'nvidia',
  'openai',
  'openrouter',
  'sambanova',
  'together',
  'venice',
  'vercel',
]

// Fixed reference "now" derived from the dataset itself (latest capture date),
// so the future-timestamp count does not drift with the wall clock.
const REFERENCE_SEC = Math.floor(
  Math.max(...Object.values(modules).map((d) => Date.parse(d.capturedAt))) / 1000,
)

function countBy(models: Array<Record<string, unknown>>, key: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const m of models) {
    const k = String(m[key])
    out[k] = (out[k] ?? 0) + 1
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)))
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

// True when the model carries a number in one of its headline price fields.
// Cache prices never count, and video has no headline price.
function hasHeadlinePrice(m: Record<string, any>): boolean {
  const p = m.pricing
  if (!p) return false
  switch (m.type) {
    case 'text':
    case 'rerank':
      return isNum(p.prompt) || isNum(p.completion)
    case 'embedding':
      return isNum(p.input) || isNum(p.output)
    case 'tts':
      return isNum(p.input)
    case 'asr':
      return isNum(p.per_audio_second)
    case 'image':
      return (
        isNum(p.generation) ||
        (p.resolutions != null && Object.values(p.resolutions).some((v) => isNum(v)))
      )
    case 'inpaint':
    case 'upscale':
      return isNum(p.generation)
    default:
      return false
  }
}

// Min and max per-token input price over text, rerank and embedding models,
// rounded to 3 significant figures. A unit error shows up as a range that is
// orders of magnitude off, which a count cannot reveal.
function headlinePriceRange(models: Array<Record<string, any>>): [number, number] | null {
  const values: number[] = []
  for (const m of models) {
    const v = m.type === 'embedding' ? m.pricing?.input : m.pricing?.prompt
    if ((m.type === 'text' || m.type === 'rerank' || m.type === 'embedding') && isNum(v)) {
      values.push(v)
    }
  }
  if (values.length === 0) return null
  return [Number(Math.min(...values).toPrecision(3)), Number(Math.max(...values).toPrecision(3))]
}

describe('fixture dataset', () => {
  // Normalizers stamp models without a `created` field with Date.now(). Pin the
  // clock to the capture date so those stamps don't count as "future" once the
  // real date moves past it. The datasets are normalized while tests are
  // collected (below), so the pin has to happen here, not in beforeAll.
  vi.useFakeTimers({ toFake: ['Date'], now: REFERENCE_SEC * 1000 })
  afterAll(() => {
    vi.useRealTimers()
  })

  it('has exactly the expected provider files', () => {
    expect(files.map((f) => modules[f].provider).sort((a, b) => a.localeCompare(b))).toEqual(
      EXPECTED_PROVIDERS,
    )
  })

  for (const file of files) {
    const ds = modules[file]
    const models = ds.data.map(
      (raw) => defaultModelNormalizer(raw) as unknown as Record<string, any>,
    )

    describe(ds.provider, () => {
      it(`${ds.provider}: normalizes every model without throwing`, () => {
        expect(models).toHaveLength(ds.count)
        for (const m of models) {
          expect(typeof m.id === 'string' && m.id.length > 0).toBe(true)
          expect(typeof m.name === 'string' && m.name.length > 0).toBe(true)
          expect(KNOWN_TYPES).toContain(m.type)
          expect(m.is_favorite).toBe(false)
        }
      })

      it(`${ds.provider}: type distribution`, () => {
        expect(countBy(models, 'type')).toMatchSnapshot()
      })

      it(`${ds.provider}: pricing/context/name/created/provider summary`, () => {
        const summary = {
          withHeadlinePrice: models.filter(hasHeadlinePrice).length,
          headlinePriceRange: headlinePriceRange(models),
          withContext: models.filter((m) => (m.context_length ?? 0) > 0).length,
          nameNotId: models.filter((m) => m.name !== m.id).length,
          withDeprecation: models.filter((m) => m.deprecation != null).length,
          createdZero: models.filter((m) => !m.created).length,
          createdFuture: models.filter((m) => m.created > REFERENCE_SEC + 86400).length,
          createdDistinct: new Set(models.map((m) => m.created)).size,
          blankProvider: models.filter((m) => m.provider === '').length,
          providerValues: [...new Set(models.map((m) => String(m.provider)))].sort(),
        }
        expect(summary).toMatchSnapshot()
      })
    })
  }
})
