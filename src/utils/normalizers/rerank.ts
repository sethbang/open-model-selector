import type { RerankModel } from '../../types'
import { normalizeTextModel } from './text'

/** Normalize a raw API response object into a RerankModel.
 *  Reranking models share the text model's fields, so this reuses the text normalizer. */
export function normalizeRerankModel(raw: Record<string, unknown>): RerankModel {
  return { ...normalizeTextModel(raw), type: 'rerank' }
}
