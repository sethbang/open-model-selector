// @vitest-environment node
/**
 * Runs in the node environment so `document` is absent: a true server render.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderToString } from 'react-dom/server'
import { ModelSelector } from './model-selector'
import type { TextModel } from '../types'

const models: TextModel[] = [
  {
    id: 'm-a',
    name: 'Alpha',
    provider: 'acme',
    created: 1700000000,
    type: 'text',
    is_favorite: false,
    pricing: {},
  },
]

describe('server rendering', () => {
  afterEach(() => vi.restoreAllMocks())

  it('renderToString(<ModelSelector models={...} onChange={...} />) logs no console.error/warn', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const html = renderToString(<ModelSelector models={models} onChange={() => {}} />)
    expect(html).toContain('combobox')
    expect(error).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })
})
