import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const lock = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8'))
const version: string = lock.packages['node_modules/playwright'].version
const workflowDir = path.join(root, '.github', 'workflows')
const imagePattern = /mcr\.microsoft\.com\/playwright:v([\w.-]+?)(?:-[a-z]+)?\s*$/gm

describe('CI Playwright container image', () => {
  it('uses the playwright version resolved in package-lock.json', () => {
    const files = readdirSync(workflowDir).filter((f) => /\.ya?ml$/.test(f))
    const tags = files.flatMap((f) =>
      [...readFileSync(path.join(workflowDir, f), 'utf8').matchAll(imagePattern)].map((m) => ({
        file: f,
        version: m[1],
      })),
    )
    expect(tags.length).toBeGreaterThan(0)
    for (const tag of tags)
      expect({ file: tag.file, version: tag.version }).toEqual({ file: tag.file, version })
  })
})
