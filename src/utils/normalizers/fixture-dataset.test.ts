/**
 * Fixture-driven characterization tests over the committed, scrubbed provider
 * dataset (test-fixtures/dataset/*.json — see its README).
 *
 * The snapshots deliberately pin the current behaviour, including known bugs
 * (pricing drops, junk provider values, created=0/future). Fixes should
 * show up as reviewed snapshot diffs, not be made here.
 */
import { describe, it, expect } from 'vitest'
import { defaultModelNormalizer } from './index'

const KNOWN_TYPES = ['text', 'image', 'video', 'embedding', 'tts', 'asr', 'upscale', 'inpaint']

interface DatasetFile {
  provider: string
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

function countBy(models: Array<Record<string, unknown>>, key: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const m of models) {
    const k = String(m[key])
    out[k] = (out[k] ?? 0) + 1
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)))
}

describe('fixture dataset', () => {
  it('has provider files', () => {
    expect(files.length).toBeGreaterThan(0)
  })

  for (const file of files) {
    const ds = modules[file]
    const nowSec = Math.floor(Date.now() / 1000)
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
          createdFuture: models.filter((m) => m.created > nowSec + 86400).length,
          providerValues: [...new Set(models.map((m) => String(m.provider)))].sort(),
        }
        expect(summary).toMatchSnapshot()
      })
    })
  }
})
