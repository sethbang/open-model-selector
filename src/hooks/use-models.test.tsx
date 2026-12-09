import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useModels } from './use-models'
import type { AnyModel } from '../types'

// --- Test Fixtures ---

const mockApiResponse = {
  data: [
    {
      id: 'gpt-4',
      type: 'text',
      model_spec: {
        name: 'GPT-4',
        pricing: { input: { usd: 30 }, output: { usd: 60 } },
        availableContextTokens: 128000,
      },
    },
    {
      id: 'dall-e-3',
      type: 'image',
      model_spec: {
        name: 'DALL-E 3',
        pricing: { generation: { usd: 0.04 } },
      },
    },
    {
      id: 'wan-video',
      type: 'video',
      model_spec: {
        name: 'Wan Video',
        constraints: { durations: ['5', '10'] },
      },
    },
  ],
}

// --- Helpers ---

function createFetchMock(data: unknown[], delay = 0) {
  return vi.fn(async (_url: string, init?: RequestInit) => {
    if (delay > 0) await new Promise((r) => setTimeout(r, delay))
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    return new Response(JSON.stringify({ data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  })
}

function createFailingFetchMock(status = 500, statusText = 'Internal Server Error') {
  return vi.fn(async () => {
    return new Response('', { status, statusText })
  })
}

// --- Tests ---

describe('useModels', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // 1. No baseUrl
  it('returns empty models, loading=false, no error when baseUrl is not provided', () => {
    const { result } = renderHook(() => useModels({}))

    expect(result.current.models).toEqual([])
    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBeNull()
  })

  // 2. Fetches and normalizes models
  it('fetches and normalizes a mix of text/image/video models', async () => {
    const fetcher = createFetchMock(mockApiResponse.data)

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
      }),
    )

    // Initially loading
    expect(result.current.loading).toBe(true)

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.models).toHaveLength(3)
    expect(result.current.error).toBeNull()

    // Text model
    const textModel = result.current.models.find((m) => m.id === 'gpt-4')
    expect(textModel).toBeDefined()
    expect(textModel!.type).toBe('text')
    expect(textModel!.name).toBe('GPT-4')

    // Image model
    const imageModel = result.current.models.find((m) => m.id === 'dall-e-3')
    expect(imageModel).toBeDefined()
    expect(imageModel!.type).toBe('image')
    expect(imageModel!.name).toBe('DALL-E 3')

    // Video model
    const videoModel = result.current.models.find((m) => m.id === 'wan-video')
    expect(videoModel).toBeDefined()
    expect(videoModel!.type).toBe('video')
    expect(videoModel!.name).toBe('Wan Video')
  })

  // 3. URL construction with default queryParams
  it('appends no query string by default', async () => {
    const fetcher = createFetchMock([])

    renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(fetcher).toHaveBeenCalledWith('https://api.example.com/v1/models', expect.any(Object))
    })
  })

  // 4. URL construction with custom queryParams
  it('uses custom queryParams in the URL', async () => {
    const fetcher = createFetchMock([])

    renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        queryParams: { foo: 'bar' },
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(fetcher).toHaveBeenCalledWith(
        'https://api.example.com/v1/models?foo=bar',
        expect.any(Object),
      )
    })
  })

  // 5. URL construction with empty queryParams
  it('omits query string when queryParams is empty', async () => {
    const fetcher = createFetchMock([])

    renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        queryParams: {},
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(fetcher).toHaveBeenCalledWith('https://api.example.com/v1/models', expect.any(Object))
    })
  })

  // 6. Authorization header
  it('sends Authorization header when apiKey is provided', async () => {
    const fetcher = createFetchMock([])

    renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        apiKey: 'sk-test-123',
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(fetcher).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: { Authorization: 'Bearer sk-test-123' },
        }),
      )
    })
  })

  // 7. Type filtering — text
  it('filters to only text models when type="text"', async () => {
    const fetcher = createFetchMock(mockApiResponse.data)

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        type: 'text',
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.models).toHaveLength(1)
    expect(result.current.models[0].id).toBe('gpt-4')
    expect(result.current.models[0].type).toBe('text')
  })

  // 8. Type filtering — image
  it('filters to only image models when type="image"', async () => {
    const fetcher = createFetchMock(mockApiResponse.data)

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        type: 'image',
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.models).toHaveLength(1)
    expect(result.current.models[0].id).toBe('dall-e-3')
    expect(result.current.models[0].type).toBe('image')
  })

  // 9. Error handling
  it('sets error state when fetch returns 500', async () => {
    const fetcher = createFailingFetchMock(500, 'Internal Server Error')

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.error).toBeInstanceOf(Error)
    expect(result.current.error!.message).toContain('500')
    expect(result.current.models).toEqual([])
  })

  // 10. Clears models on baseUrl removal
  it('clears models when baseUrl is removed', async () => {
    const fetcher = createFetchMock(mockApiResponse.data)

    const { result, rerender } = renderHook(
      ({ baseUrl }: { baseUrl?: string }) => useModels({ baseUrl, fetcher }),
      { initialProps: { baseUrl: 'https://api.example.com/v1' as string | undefined } },
    )

    await waitFor(() => {
      expect(result.current.models).toHaveLength(3)
    })

    rerender({ baseUrl: undefined })

    await waitFor(() => {
      expect(result.current.models).toEqual([])
      expect(result.current.loading).toBe(false)
      expect(result.current.error).toBeNull()
    })
  })

  // 11. Custom normalizer
  it('uses custom normalizer when provided', async () => {
    const fetcher = createFetchMock(mockApiResponse.data)

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
        normalizer: (raw) => ({
          id: String(raw.id),
          name: `Custom: ${(raw.model_spec as Record<string, unknown>)?.name ?? raw.id}`,
          type: 'text' as const,
          provider: 'custom-provider',
          created: 0,
          is_favorite: false,
          context_length: 0,
          pricing: {},
        }),
      }),
    )

    await waitFor(() => {
      expect(result.current.models).toHaveLength(3)
    })

    expect(result.current.models[0].name).toBe('Custom: GPT-4')
    expect(result.current.models[0].provider).toBe('custom-provider')
  })

  it('useModels clears a shared placeholder date across a fetched response', async () => {
    const data = Array.from({ length: 12 }, (_, i) => ({ id: `acme-${i}`, created: 42 }))
    const fetcher = createFetchMock(data)

    const { result } = renderHook(() =>
      useModels({ baseUrl: 'https://api.example.com/v1', fetcher }),
    )

    await waitFor(() => {
      expect(result.current.models).toHaveLength(12)
    })
    expect(result.current.models.map((m) => m.created)).toEqual(Array(12).fill(0))
  })

  it('useModels keeps distinct created dates', async () => {
    const data = Array.from({ length: 12 }, (_, i) => ({ id: `acme-${i}`, created: 42 + i }))
    const fetcher = createFetchMock(data)

    const { result } = renderHook(() =>
      useModels({ baseUrl: 'https://api.example.com/v1', fetcher }),
    )

    await waitFor(() => {
      expect(result.current.models).toHaveLength(12)
    })
    expect(result.current.models.map((m) => m.created)).toEqual(data.map((d) => d.created))
  })

  // 12. Custom responseExtractor
  it('uses custom responseExtractor when provided', async () => {
    const customData = [{ id: 'custom-model', type: 'text', name: 'Custom Model' }]
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ results: { items: customData } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    )

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
        responseExtractor: (body) =>
          (body as Record<string, Record<string, unknown[]>>).results.items as Record<
            string,
            unknown
          >[],
      }),
    )

    await waitFor(() => {
      expect(result.current.models).toHaveLength(1)
    })

    expect(result.current.models[0].id).toBe('custom-model')
  })

  // 13. Abort on unmount
  it('aborts in-flight request on unmount', async () => {
    const fetcher = createFetchMock(mockApiResponse.data, 500) // 500ms delay

    const { unmount } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
      }),
    )

    // Unmount before fetch completes
    unmount()

    // The fetcher should have been called with an AbortSignal
    expect(fetcher).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        signal: expect.any(AbortSignal),
      }),
    )
  })

  it('aborts in-flight fetch on unmount', async () => {
    let capturedSignal: AbortSignal | undefined
    const fetcher = vi.fn((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined
      return new Promise<Response>(() => {}) // never resolves
    })

    const { unmount } = renderHook(() =>
      useModels({ baseUrl: 'https://api.example.com/v1', fetcher }),
    )
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))
    expect(capturedSignal).toBeDefined()
    expect(capturedSignal!.aborted).toBe(false)

    unmount()

    expect(capturedSignal!.aborted).toBe(true)
  })

  // 14. Re-fetch on baseUrl change
  it('re-fetches when baseUrl changes', async () => {
    const fetcher = createFetchMock(mockApiResponse.data)

    const { result, rerender } = renderHook(
      ({ baseUrl }: { baseUrl: string }) => useModels({ baseUrl, fetcher }),
      { initialProps: { baseUrl: 'https://api.example.com/v1' } },
    )

    await waitFor(() => {
      expect(result.current.models).toHaveLength(3)
    })

    rerender({ baseUrl: 'https://api.other.com/v1' })

    await waitFor(() => {
      expect(fetcher).toHaveBeenCalledTimes(2)
    })
  })

  // 15. Re-fetch on apiKey change
  it('re-fetches when apiKey changes', async () => {
    const fetcher = createFetchMock(mockApiResponse.data)

    const { rerender } = renderHook(
      ({ apiKey }: { apiKey?: string }) =>
        useModels({ baseUrl: 'https://api.example.com/v1', apiKey, fetcher }),
      { initialProps: { apiKey: 'key-1' as string | undefined } },
    )

    await waitFor(() => {
      expect(fetcher).toHaveBeenCalledTimes(1)
    })

    rerender({ apiKey: 'key-2' })

    await waitFor(() => {
      expect(fetcher).toHaveBeenCalledTimes(2)
    })
  })

  // 16. Type filtering — video
  it('filters to only video models when type="video"', async () => {
    const fetcher = createFetchMock(mockApiResponse.data)

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        type: 'video',
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.models).toHaveLength(1)
    expect(result.current.models[0].id).toBe('wan-video')
    expect(result.current.models[0].type).toBe('video')
  })

  // 17. Rejects javascript: baseUrl scheme
  it('rejects javascript: baseUrl with an error', async () => {
    const fetcher = createFetchMock([])

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'javascript:alert(1)',
        fetcher,
      }),
    )

    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBeInstanceOf(Error)
    expect(result.current.error!.message).toMatch(/Invalid baseUrl scheme/)
    expect(result.current.models).toEqual([])
    expect(fetcher).not.toHaveBeenCalled()
  })

  // 18. Rejects data: baseUrl scheme
  it('rejects data: baseUrl with an error', async () => {
    const fetcher = createFetchMock([])

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'data:application/json,{"data":[]}',
        fetcher,
      }),
    )

    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBeInstanceOf(Error)
    expect(result.current.error!.message).toMatch(/Invalid baseUrl scheme/)
    expect(result.current.models).toEqual([])
    expect(fetcher).not.toHaveBeenCalled()
  })

  // 19. Rejects file: baseUrl scheme
  it('rejects file: baseUrl with an error', async () => {
    const fetcher = createFetchMock([])

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'file:///etc/passwd',
        fetcher,
      }),
    )

    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBeInstanceOf(Error)
    expect(result.current.error!.message).toMatch(/Invalid baseUrl scheme/)
    expect(result.current.models).toEqual([])
    expect(fetcher).not.toHaveBeenCalled()
  })

  // 19b. Rejects protocol-relative //evil.com baseUrl
  it('rejects protocol-relative //evil.com baseUrl', async () => {
    const { result } = renderHook(() => useModels({ baseUrl: '//evil.com' }))
    expect(result.current.error!.message).toMatch(/Invalid baseUrl scheme/)
  })

  // 20. Accepts http:// baseUrl scheme
  it('accepts http:// baseUrl scheme', async () => {
    const fetcher = createFetchMock(mockApiResponse.data)

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'http://localhost:3000/v1',
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.error).toBeNull()
    expect(result.current.models).toHaveLength(3)
  })

  // 21. Accepts HTTPS:// (case-insensitive) baseUrl scheme
  it('accepts case-insensitive HTTPS:// baseUrl scheme', async () => {
    const fetcher = createFetchMock(mockApiResponse.data)

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'HTTPS://api.example.com/v1',
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.error).toBeNull()
    expect(result.current.models).toHaveLength(3)
  })

  // 22. Strips trailing slashes from baseUrl
  it('strips trailing slashes from baseUrl', async () => {
    const fetcher = createFetchMock([])

    renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1///',
        queryParams: {},
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(fetcher).toHaveBeenCalledWith('https://api.example.com/v1/models', expect.any(Object))
    })
  })

  // 23. Invalid JSON response shape (non-object/non-array)
  it('handles non-object JSON response gracefully', async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify('hello'), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    )

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.error).toBeInstanceOf(Error)
    expect(result.current.error!.message).toMatch(/Invalid response/)
    expect(result.current.models).toEqual([])
  })

  it('a 200 response with a non-JSON body errors with a fixed message', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const fetcher = vi.fn(async () => new Response('<html>secret</html>', { status: 200 }))

      const { result } = renderHook(() =>
        useModels({ baseUrl: 'https://api.example.com/v1', fetcher }),
      )

      await waitFor(() => {
        expect(result.current.loading).toBe(false)
      })

      expect(result.current.error!.message).toBe('Invalid response: the body is not JSON')
      expect(result.current.error!.message).not.toContain('secret')
      expect(result.current.models).toEqual([])
      expect(warn).toHaveBeenCalledWith(
        '[open-model-selector] the response body is not JSON.',
        expect.any(SyntaxError),
      )
    } finally {
      warn.mockRestore()
    }
  })

  it('a non-parse error while reading the body keeps its own message', async () => {
    const fetcher = vi.fn(async () => {
      const res = new Response('{}', { status: 200 })
      vi.spyOn(res, 'json').mockRejectedValue(new TypeError('stream broke'))
      return res
    })

    const { result } = renderHook(() =>
      useModels({ baseUrl: 'https://api.example.com/v1', fetcher }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.error!.message).toBe('stream broke')
  })

  // 24. Normalization failure for individual models
  it('skips models that fail normalization and warns in dev mode', async () => {
    const fetcher = createFetchMock(mockApiResponse.data)
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
        normalizer: (raw) => {
          if (raw.id === 'dall-e-3') {
            throw new Error('Cannot normalize this model')
          }
          return {
            id: String(raw.id),
            name: String((raw.model_spec as Record<string, unknown>)?.name ?? raw.id),
            type: 'text' as const,
            provider: 'test',
            created: 0,
            is_favorite: false,
            context_length: 0,
            pricing: {},
          }
        },
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    // The failing model (dall-e-3) should be excluded
    expect(result.current.models).toHaveLength(2)
    expect(result.current.models.find((m) => m.id === 'dall-e-3')).toBeUndefined()
    expect(result.current.models.find((m) => m.id === 'gpt-4')).toBeDefined()
    expect(result.current.models.find((m) => m.id === 'wan-video')).toBeDefined()

    // One warning for the whole response, with the count and the first error
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy).toHaveBeenCalledWith(
      '[open-model-selector] Skipped 1 of 3 models that could not be normalized.',
      expect.objectContaining({ message: 'Cannot normalize this model' }),
    )

    warnSpy.mockRestore()
  })

  it('useModels reports an error when every item lacks an id', async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ models: [{ name: 'a' }, { name: 'b' }, { name: 'c' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    )
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() =>
      useModels({ baseUrl: 'https://api.example.com/v1', fetcher }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.models).toEqual([])
    expect(result.current.error).toBeInstanceOf(Error)
    expect(result.current.error!.message).toBe(
      'None of the 3 models in the response could be normalized. Each item needs an "id" (a non-empty string or a finite number), and the normalizer must not throw.',
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0][1]).toBeInstanceOf(Error)
    warnSpy.mockRestore()
  })

  it('useModels logs the original error when a custom normalizer throws on every item', async () => {
    const fetcher = createFetchMock([{ id: 'acme-a' }, { id: 'acme-b' }])
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const thrown = new TypeError("Cannot read properties of undefined (reading 'prompt')")
    const normalizer = () => {
      throw thrown
    }

    const { result } = renderHook(() =>
      useModels({ baseUrl: 'https://api.example.com/v1', fetcher, normalizer }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.models).toEqual([])
    expect(result.current.error).toBeInstanceOf(Error)
    expect(result.current.error!.message).toMatch(/^None of the 2 models/)
    expect(result.current.error!.message).not.toContain('string "id"')
    expect(result.current.error!.message).toContain('the normalizer must not throw')
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0][1]).toBe(thrown)
    warnSpy.mockRestore()
  })

  it('useModels keeps valid items and warns once with a count', async () => {
    const fetcher = createFetchMock([{ id: 'acme-a' }, { name: 'no id' }, { id: 'acme-b' }])
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() =>
      useModels({ baseUrl: 'https://api.example.com/v1', fetcher }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.error).toBeNull()
    expect(result.current.models.map((m) => m.id)).toEqual(['acme-a', 'acme-b'])
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy).toHaveBeenCalledWith(
      '[open-model-selector] Skipped 1 of 3 models that could not be normalized.',
      expect.objectContaining({ message: 'Model missing required id field' }),
    )
  })

  it('useModels treats an empty data array as an empty list, not an error', async () => {
    const fetcher = createFetchMock([])
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() =>
      useModels({ baseUrl: 'https://api.example.com/v1', fetcher }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.models).toEqual([])
    expect(result.current.error).toBeNull()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it('useModels counts items that are not objects as failed', async () => {
    const fetcher = createFetchMock([null, 'acme-a', 42])

    const { result } = renderHook(() =>
      useModels({ baseUrl: 'https://api.example.com/v1', fetcher }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.models).toEqual([])
    expect(result.current.error!.message).toMatch(/^None of the 3 models/)
  })

  it('useModels keeps a finite numeric id from a custom normalizer as a string', async () => {
    const fetcher = createFetchMock([{ id: 'acme-a' }])
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
        normalizer: () =>
          ({
            id: 42,
            name: 'x',
            type: 'text',
            provider: '',
            created: 0,
            is_favorite: false,
            pricing: {},
          }) as unknown as AnyModel,
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.error).toBeNull()
    expect(result.current.models.map((m) => m.id)).toEqual(['42'])
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it('useModels counts a custom normalizer result with an unusable id as failed', async () => {
    const ids: unknown[] = ['acme-ok', undefined, null, '', '   ', NaN, Infinity, { a: 1 }, true]
    const fetcher = createFetchMock(ids.map((_, i) => ({ id: `item-${i}` })))
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
        normalizer: (raw) =>
          ({
            id: ids[Number(String(raw.id).slice(5))],
            name: 'x',
            type: 'text',
            provider: '',
            created: 0,
            is_favorite: false,
            pricing: {},
          }) as unknown as AnyModel,
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.error).toBeNull()
    expect(result.current.models.map((m) => m.id)).toEqual(['acme-ok'])
    expect(warnSpy).toHaveBeenCalledWith(
      '[open-model-selector] Skipped 8 of 9 models that could not be normalized.',
      expect.any(Error),
    )
  })

  it('useModels reports an error when a custom responseExtractor throws', async () => {
    const fetcher = createFetchMock([{ id: 'acme-a' }])

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
        responseExtractor: () => {
          throw new Error('extractor failed')
        },
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.models).toEqual([])
    expect(result.current.error!.message).toBe('extractor failed')
  })

  it('useModels reports an error when a custom responseExtractor returns no array', async () => {
    const fetcher = createFetchMock([{ id: 'acme-a' }])

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
        responseExtractor: () => ({ id: 'acme-a' }) as unknown as Record<string, unknown>[],
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.models).toEqual([])
    expect(result.current.error!.message).toBe(
      'Invalid response: responseExtractor must return an array',
    )
  })

  it('useModels renders string prices as numbers', async () => {
    const fetcher = createFetchMock([
      { id: 'acme-image', type: 'image', model_spec: { pricing: { generation: { usd: '0.04' } } } },
    ])

    const { result } = renderHook(() =>
      useModels({ baseUrl: 'https://api.example.com/v1', fetcher }),
    )

    await waitFor(() => {
      expect(result.current.models).toHaveLength(1)
    })
    const model = result.current.models[0]
    expect(model.type === 'image' && model.pricing.generation).toBe(0.04)
  })

  // 25. Network-level fetch failure (TypeError: Failed to fetch)
  it('sets error state when fetch rejects with a TypeError (network failure)', async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })

    const { result } = renderHook(() =>
      useModels({
        baseUrl: 'https://api.example.com/v1',
        fetcher,
      }),
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.error).toBeInstanceOf(TypeError)
    expect(result.current.error!.message).toBe('Failed to fetch')
    expect(result.current.models).toEqual([])
  })

  // 26. AbortSignal.any fallback
  it('falls back gracefully when AbortSignal.any is not available', async () => {
    const originalAny = AbortSignal.any
    // @ts-expect-error — intentionally removing AbortSignal.any to test fallback
    delete AbortSignal.any

    try {
      const fetcher = createFetchMock(mockApiResponse.data)

      const { result } = renderHook(() =>
        useModels({
          baseUrl: 'https://api.example.com/v1',
          fetcher,
        }),
      )

      await waitFor(() => {
        expect(result.current.loading).toBe(false)
      })

      expect(result.current.error).toBeNull()
      expect(result.current.models).toHaveLength(3)
    } finally {
      // Restore AbortSignal.any
      AbortSignal.any = originalAny
    }
  })
})
