import type { EmbeddingModel } from '../../types'
import { extractBaseFields } from './base'
import { perMillionUsd, readInputOutputPricing, readPromptCompletionPricing } from './pricing'

/** Normalize a raw API response object into an EmbeddingModel.
 *  Note: Venice embedding models have BOTH input and output pricing. */
export function normalizeEmbeddingModel(raw: Record<string, unknown>): EmbeddingModel {
  const base = extractBaseFields(raw)
  const spec = raw.model_spec as Record<string, unknown> | undefined
  const specPricing = spec?.pricing as Record<string, unknown> | undefined

  if (specPricing) {
    // Venice format: spec.pricing.input.usd / spec.pricing.output.usd (per-million-token)
    return {
      ...base,
      type: 'embedding',
      pricing: {
        input: perMillionUsd(specPricing.input),
        output: perMillionUsd(specPricing.output),
      },
    }
  }

  // Vercel AI Gateway / Together AI: top-level pricing.input / pricing.output; else the
  // OpenRouter prompt/completion shape, as for text.
  const io = readInputOutputPricing(raw) ?? readPromptCompletionPricing(raw)
  return {
    ...base,
    type: 'embedding',
    pricing: { input: io?.prompt, output: io?.completion },
  }
}
