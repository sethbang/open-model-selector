import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { validateUseClient } = require('./validate-use-client.cjs') as {
  validateUseClient: (dist: string) => { checked: string[]; missing: string[] }
}

const dirs: string[] = []
function fakeDist(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'oms-dist-'))
  dirs.push(dir)
  mkdirSync(dir, { recursive: true })
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(dir, name), content)
  return dir
}
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

const CLIENT = '"use client";\n'

describe('validateUseClient', () => {
  it('fails for a component chunk missing the directive', () => {
    const dist = fakeDist({
      'index.js': CLIENT + 'import { a } from "./chunk-ABC.js";\n',
      'chunk-ABC.js': 'export const a = 1\n',
      'utils.js': 'export const u = 1\n',
    })
    const { missing } = validateUseClient(dist)
    expect(missing).toEqual(['chunk-ABC.js'])
  })

  it('passes for a utils-only chunk without the directive', () => {
    const dist = fakeDist({
      'index.js': CLIENT + 'export const i = 1\n',
      'utils.js': 'import { u } from "./chunk-UTL.js";\nexport { u }\n',
      'chunk-UTL.js': 'export const u = 1\n',
    })
    const { missing, checked } = validateUseClient(dist)
    expect(missing).toEqual([])
    expect(checked).toEqual(['index.js'])
  })

  it('still requires the directive on a chunk shared by utils and a client entry', () => {
    const dist = fakeDist({
      'index.js': CLIENT + 'import "./chunk-SHARED.js";\n',
      'utils.js': 'import "./chunk-SHARED.js";\n',
      'chunk-SHARED.js': 'export const s = 1\n',
    })
    expect(validateUseClient(dist).missing).toEqual(['chunk-SHARED.js'])
  })

  it('passes when every client file has the directive', () => {
    const dist = fakeDist({
      'index.js': CLIENT + 'import "./chunk-A.js";\n',
      'chunk-A.js': CLIENT + 'export const a = 1\n',
      'utils.js': 'export const u = 1\n',
    })
    expect(validateUseClient(dist).missing).toEqual([])
  })
})
