'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import type { ModelType, AnyModel } from '../types'
import {
  clearSharedCreated,
  defaultModelNormalizer,
  defaultResponseExtractor,
  type ModelNormalizer,
  type ResponseExtractor,
} from '../utils/normalizers/index'
import { toId } from '../utils/normalizers/base'
import { rethrowUnlessMissingProcess } from '../utils/env'

/** A fetch-compatible function signature. Used for SSR, testing, or proxy scenarios. */
type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

export interface UseModelsProps {
  baseUrl?: string
  apiKey?: string
  /** Filter results to a specific model type. If omitted, returns all types. */
  type?: ModelType
  /**
   * Query parameters to append to the /models endpoint URL.
   *
   * Venice.ai requires `{ type: 'all' }` to return non-text models.
   * Other providers typically need no query params.
   *
   * @default {}
   */
  queryParams?: Record<string, string>
  fetcher?: FetchFn
  responseExtractor?: ResponseExtractor
  normalizer?: ModelNormalizer
}

export interface UseModelsResult {
  models: AnyModel[]
  loading: boolean
  error: Error | null
}

/**
 * Fetches and normalizes AI models from an OpenAI-compatible `/models` endpoint.
 * Handles loading state, errors, abort/timeout, and optional client-side type filtering.
 * When a response of 10 or more models gives every model the same `created`, that
 * placeholder is cleared to `0` (unknown); see `clearSharedCreated`.
 *
 * @example
 * ```ts
 * const { models, loading, error } = useModels({ baseUrl: "/api/v1", type: "text" })
 * ```
 */
export function useModels(props: UseModelsProps): UseModelsResult {
  const { baseUrl, apiKey, type, queryParams } = props

  const [allModels, setAllModels] = useState<AnyModel[]>([])
  const [loading, setLoading] = useState<boolean>(!!baseUrl)
  const [error, setError] = useState<Error | null>(null)

  // Store callbacks and object params in refs to avoid re-triggering the effect
  const fetcherRef = useRef(props.fetcher)
  fetcherRef.current = props.fetcher

  const extractorRef = useRef(props.responseExtractor)
  extractorRef.current = props.responseExtractor

  const normalizerRef = useRef(props.normalizer)
  normalizerRef.current = props.normalizer

  const queryParamsRef = useRef(queryParams)
  queryParamsRef.current = queryParams

  // Serialized key for stable change detection (avoids infinite loop from inline objects).
  // useMemo keyed on the reference so we don't re-serialize on every render.
  const queryParamsKey = useMemo(() => JSON.stringify(queryParams), [queryParams])

  useEffect(() => {
    if (!baseUrl) {
      setAllModels([])
      setLoading(false)
      setError(null)
      return
    }

    // Validate URL scheme — allow http(s) and relative paths (for proxy setups).
    // Block dangerous schemes like data:, javascript:, file:, blob:, etc.
    if (!/^(https?:\/\/|\/(?!\/))/i.test(baseUrl)) {
      setAllModels([])
      setLoading(false)
      setError(new Error(`Invalid baseUrl scheme: URL must start with http://, https://, or /`))
      return
    }

    const controller = new AbortController()
    let isMounted = true

    async function fetchModels() {
      setLoading(true)
      setError(null)

      // Create a combined abort signal with 10s timeout.
      // Use AbortSignal.any when available; otherwise fall back to a manual setTimeout.
      let manualTimeoutId: ReturnType<typeof setTimeout> | undefined
      let signal: AbortSignal

      try {
        // Build URL with query params
        const cleanBase = baseUrl!.replace(/\/+$/, '')
        const params = queryParamsRef.current ?? {}
        const qs = new URLSearchParams(params).toString()
        const url = `${cleanBase}/models${qs ? `?${qs}` : ''}`

        const headers: Record<string, string> = {}
        if (apiKey) {
          headers['Authorization'] = `Bearer ${apiKey}`
        }

        const fetchFn = fetcherRef.current ?? fetch

        if (typeof AbortSignal.any === 'function') {
          const timeoutSignal = AbortSignal.timeout(10000)
          signal = AbortSignal.any([controller.signal, timeoutSignal])
        } else {
          // Fallback: manually abort the controller after 10s
          manualTimeoutId = setTimeout(() => controller.abort(), 10000)
          signal = controller.signal
        }

        const response = await fetchFn(url, {
          headers,
          signal,
        })

        if (!response.ok) {
          throw new Error(`Failed to load models (HTTP ${response.status})`)
        }

        let json: unknown
        try {
          json = await response.json()
        } catch (parseError) {
          // Only a parse failure gets the fixed text; a network or timeout error keeps its own.
          if (!(parseError instanceof SyntaxError)) throw parseError
          // Fixed text: the engine's parse error can quote the start of the body.
          try {
            if (process.env.NODE_ENV !== 'production') {
              console.warn('[open-model-selector] the response body is not JSON.', parseError)
            }
          } catch (guardError) {
            rethrowUnlessMissingProcess(guardError)
          }
          throw new Error('Invalid response: the body is not JSON')
        }

        if (!json || (typeof json !== 'object' && !Array.isArray(json))) {
          throw new Error('Invalid response: expected JSON object or array')
        }

        const extractor = extractorRef.current ?? defaultResponseExtractor
        const rawModels: unknown = extractor(json as Record<string, unknown> | unknown[])
        if (!Array.isArray(rawModels)) {
          throw new Error('Invalid response: responseExtractor must return an array')
        }

        // An item fails when it is not an object, when the normalizer throws, or when the
        // result has no usable id (see toId). Failed items are skipped and counted.
        const normalizer = normalizerRef.current ?? defaultModelNormalizer
        const normalized: AnyModel[] = []
        let failed = 0
        let firstError: unknown
        for (const raw of rawModels as unknown[]) {
          try {
            if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
              throw new Error('Model item is not an object')
            }
            const model = normalizer(raw as Record<string, unknown>)
            const id = toId(model?.id)
            if (id === undefined) throw new Error('Model missing required id field')
            normalized.push(id === model.id ? model : { ...model, id })
          } catch (itemError) {
            if (failed === 0) firstError = itemError
            failed++
          }
        }

        const total = rawModels.length
        if (total > 0 && failed === total) {
          try {
            if (process.env.NODE_ENV !== 'production') {
              console.warn(
                `[open-model-selector] None of the ${total} models could be normalized.`,
                firstError,
              )
            }
          } catch (guardError) {
            rethrowUnlessMissingProcess(guardError)
          }
          throw new Error(
            `None of the ${total} models in the response could be normalized. Each item needs an "id" (a non-empty string or a finite number), and the normalizer must not throw.`,
          )
        }

        if (failed > 0) {
          try {
            if (process.env.NODE_ENV !== 'production') {
              console.warn(
                `[open-model-selector] Skipped ${failed} of ${total} models that could not be normalized.`,
                firstError,
              )
            }
          } catch (guardError) {
            rethrowUnlessMissingProcess(guardError)
          }
        }

        if (isMounted) {
          setAllModels(clearSharedCreated(normalized))
          setError(null)
        }
      } catch (err) {
        if (isMounted && !controller.signal.aborted) {
          setAllModels([])
          setError(err instanceof Error ? err : new Error(String(err)))
        }
      } finally {
        if (manualTimeoutId !== undefined) clearTimeout(manualTimeoutId)
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    fetchModels()

    return () => {
      isMounted = false
      controller.abort()
    }
  }, [baseUrl, apiKey, queryParamsKey])

  // Client-side filter by type if specified
  const models = useMemo(() => {
    if (!type) return allModels
    return allModels.filter((m) => m.type === type)
  }, [allModels, type])

  return { models, loading, error }
}

export type { FetchFn }
