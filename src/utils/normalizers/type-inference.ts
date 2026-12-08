import type { ModelType } from '../../types'

/** Known model ID patterns for heuristic type inference.
 *  Used when the API response lacks an explicit `type` field (non-Venice providers).
 *  Exported so consumers can inspect or extend.
 *
 *  Patterns are tested in order — first match wins. More specific patterns should
 *  come before broader ones (e.g. "gpt-image" before generic "image"). */
export const MODEL_ID_TYPE_PATTERNS: Array<[RegExp, ModelType]> = [
  // Before embedding so ids like "some-embed-reranker" resolve to rerank.
  [/re-?rank/i, 'rerank'],
  [/\b(embed|embedding|embedqa)\b/i, 'embedding'],
  [/\b(dall-e|stable-diffusion|sdxl|midjourney|flux|imagen)\b/i, 'image'],
  [/\b(gpt-image|image-preview)\b/i, 'image'],
  [/\b(tts)\b/i, 'tts'],
  [/\b(whisper|asr)\b/i, 'asr'],
  [/\b(sora|video|wan|kling)\b/i, 'video'],
  [/\b(inpaint)\b/i, 'inpaint'],
  [/\b(upscale|esrgan)\b/i, 'upscale'],
]

/** Infer model type from its ID using naming conventions.
 *  Returns undefined if no pattern matches (caller should fall back to 'text'). */
export function inferTypeFromId(id: string): ModelType | undefined {
  for (const [pattern, type] of MODEL_ID_TYPE_PATTERNS) {
    if (pattern.test(id)) return type
  }
  return undefined
}
