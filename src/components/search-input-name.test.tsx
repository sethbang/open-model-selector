import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ModelSelector } from './model-selector'
import type { TextModel } from '../types'

const models: TextModel[] = [
  {
    id: 'gpt-4',
    name: 'GPT-4',
    provider: 'openai',
    created: 1700000000,
    type: 'text',
    description: 'Most capable model',
    context_length: 8192,
    pricing: { prompt: 0.00003, completion: 0.00006 },
    is_favorite: false,
  },
]

describe('search input accessible name', () => {
  it('exposes "Search models" as the accessible name of the search field', async () => {
    const user = userEvent.setup()
    render(
      <ModelSelector models={models} value="" onChange={() => {}} storageKey="oms-a11y-test" />,
    )
    await user.click(screen.getByRole('combobox'))
    expect(await screen.findByRole('combobox', { name: /search models/i })).toBeInTheDocument()
  })
})
