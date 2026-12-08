import { createRequire } from 'node:module'

import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { checkChangelog } = require('./check-changelog.cjs') as {
  checkChangelog: (input: {
    lastTag: string | null
    changelogDiff: string | null
    version: string
  }) => { ok: boolean; message: string }
}

const diffWith = (line: string) =>
  `--- a/CHANGELOG.md\n+++ b/CHANGELOG.md\n@@ -1,3 +1,5 @@\n # Changelog\n ${'\n'}${line}\n`

describe('checkChangelog', () => {
  it('fails when there is no previous tag', () => {
    const r = checkChangelog({ lastTag: null, changelogDiff: '', version: '0.5.0' })
    expect(r.ok).toBe(false)
  })

  it('fails when the changelog diff cannot be read', () => {
    const r = checkChangelog({ lastTag: 'v0.4.0', changelogDiff: null, version: '0.5.0' })
    expect(r.ok).toBe(false)
  })

  it('fails when the version heading was not added since the last tag', () => {
    const r = checkChangelog({
      lastTag: 'v0.4.0',
      changelogDiff: diffWith('+- some unrelated entry'),
      version: '0.5.0',
    })
    expect(r.ok).toBe(false)
    expect(r.message).toContain('0.5.0')
  })

  it('fails when only a different version heading was added', () => {
    const r = checkChangelog({
      lastTag: 'v0.4.0',
      changelogDiff: diffWith('+## [0.4.1] — 2026-12-01'),
      version: '0.5.0',
    })
    expect(r.ok).toBe(false)
  })

  it('fails when the heading is only present as unchanged context', () => {
    const r = checkChangelog({
      lastTag: 'v0.4.0',
      changelogDiff: diffWith(' ## [0.5.0] — 2026-12-20'),
      version: '0.5.0',
    })
    expect(r.ok).toBe(false)
  })

  it('passes when the diff adds "## [0.5.0] — 2026-12-20"', () => {
    const r = checkChangelog({
      lastTag: 'v0.4.0',
      changelogDiff: diffWith('+## [0.5.0] — 2026-12-20'),
      version: '0.5.0',
    })
    expect(r.ok).toBe(true)
  })

  it('escapes regex characters in the version', () => {
    const r = checkChangelog({
      lastTag: 'v0.4.0',
      changelogDiff: diffWith('+## [0x5y0]'),
      version: '0.5.0',
    })
    expect(r.ok).toBe(false)
  })
})
