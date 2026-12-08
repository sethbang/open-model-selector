import type { BaseModel } from './base'

export interface TtsPricing {
  input?: number // per-input-token USD
  /** Cached-input price, as the provider sends it in `pricing.cache_input` or
   *  `pricing.input_cache_read`. Same unit as the provider's prompt price. */
  cache_input?: number
}

/** A text-to-speech model with pricing and available voice options. */
export interface TtsModel extends BaseModel {
  type: 'tts'
  /** Context window in tokens, read as for `TextModel`. `undefined` when the provider sends none. */
  context_length?: number
  pricing: TtsPricing
  voices?: string[]
}
