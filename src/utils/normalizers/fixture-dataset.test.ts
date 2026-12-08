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

      it(`${ds.provider}: pricing/context/created summary`, () => {
        const summary = {
          withPrice: models.filter((m) => m.pricing && Object.keys(m.pricing).length > 0).length,
          withContext: models.filter((m) => (m.context_length ?? 0) > 0).length,
          createdZero: models.filter((m) => !m.created).length,
          createdFuture: models.filter((m) => m.created > REFERENCE_SEC + 86400).length,
          providerValues: [...new Set(models.map((m) => String(m.provider)))].sort(),
        }
        expect(summary).toMatchSnapshot()
      })
    })
  }
})
