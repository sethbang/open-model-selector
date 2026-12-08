import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const here = path.dirname(fileURLToPath(import.meta.url))
const pkg = JSON.parse(readFileSync(path.join(here, '..', 'package.json'), 'utf8'))

describe('package.json public contract', () => {
  it('pins peerDependencies exactly', () => {
    expect(pkg.peerDependencies).toEqual({
      '@radix-ui/react-popover': '^1.1.15',
      cmdk: '^1.1.1',
      react: '^18.0.0 || ^19.0.0',
      'react-dom': '^18.0.0 || ^19.0.0',
    })
  })

  it('keeps exports unchanged', () => {
    expect(pkg.exports).toEqual({
      '.': {
        import: { types: './dist/index.d.ts', default: './dist/index.js' },
        require: { types: './dist/index.d.cts', default: './dist/index.cjs' },
      },
      './utils': {
        import: { types: './dist/utils.d.ts', default: './dist/utils.js' },
        require: { types: './dist/utils.d.cts', default: './dist/utils.cjs' },
      },
      './styles.css': './dist/styles.css',
    })
  })

  it('keeps files and sideEffects unchanged', () => {
    expect(pkg.files).toEqual(['dist', 'README.md', 'LICENSE', 'CHANGELOG.md', 'MIGRATION.md'])
    expect(pkg.sideEffects).toEqual(['*.css'])
  })
})
