/**
 * The fixed query set behind `test-fixtures/search-order-0.5.0.json`. The
 * golden file pins, per query, the order cmdk gave the committed dataset in
 * 0.5.0, so the list rework can prove it ranks the same way. Changing this list
 * means regenerating the golden file (see `search-order.test.tsx`).
 */
export const SEARCH_ORDER_QUERIES: readonly string[] = [
  // Short id fragments.
  'gpt',
  '4o',
  'llama',
  'claude',
  'flux',
  'embed',
  'whisper',
  'qwen',
  // Multi-word.
  'gpt 4o mini',
  'llama 70b',
  'claude sonnet',
  'qwen coder',
  'mistral large',
  'llama 7b',
  // Provider names.
  'openai',
  'anthropic',
  'google',
  'mistralai',
  'nvidia',
  // Type words.
  'image',
  'tts',
  'rerank',
  'video',
  // Description-only words: they match no id, name, provider or type
  // (asserted in the test), only descriptions.
  'diarization',
  'roleplaying',
  'cybersecurity',
  'storytelling',
  // Whitespace only.
  '   ',
  // No match: '!', '^' and '|' appear in no id, name, provider, type or
  // description, so no subsequence can match (asserted in the test).
  '!^|',
  // Mixed case.
  'GPT-4O',
]
