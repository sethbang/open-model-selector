import type { TextModel } from './text'

/** A reranking model. Shares the text model shape (context length, per-token pricing). */
export interface RerankModel extends Omit<TextModel, 'type'> {
  type: 'rerank'
}
