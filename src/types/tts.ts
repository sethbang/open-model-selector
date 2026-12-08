import type { BaseModel } from './base'

export interface TtsPricing {
  input?: number // per-input-token USD
  /** Cached-input price in USD per token, from `cached_input` or `input_cache_read`. Read only
   *  when the same top-level `pricing` object gives a per-token `input`; otherwise undefined. */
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
