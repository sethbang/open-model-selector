import type { ModelType } from '../../types'

/** The image-id entry of `MODEL_ID_TYPE_PATTERNS`. The modality tier also uses it to
 *  decide whether a text+image model is an image model. `-image` not followed by
 *  `-to-` keeps ids like `kling-v3-pro-image-to-video` on the video pattern. */
export const IMAGE_ID_ENTRY: [RegExp, ModelType] = [
  /\b(gpt-image|nano-banana)\b|-image(?:-preview)?\b(?!-to-)/i,
  'image',
]

/** Known model ID patterns for heuristic type inference.
 *  Used when the API response lacks an explicit `type` field (non-Venice providers).
 *  Exported so consumers can inspect it. Treat it as read-only.
 *
 *  Patterns are tested in order — first match wins. More specific patterns should
 *  come before broader ones (e.g. "gpt-image" before generic "image"). */
export const MODEL_ID_TYPE_PATTERNS: Array<[RegExp, ModelType]> = [
  // Before embedding so ids like "some-embed-reranker" resolve to rerank.
  [/re-?rank/i, 'rerank'],
  [/\b(embed|embedding|embedqa)\b/i, 'embedding'],
  [/\b(dall-e|stable-diffusion|sdxl|midjourney|imagen)\b/i, 'image'],
  // `flux` ids ending in `-to-video` (`flux-pro-image-to-video`, `flux-3-text-to-video`)
  // are video models, so they fall through to the video pattern. `-to-image` ids stay image.
  [/\bflux\b(?!.*-to-video)/i, 'image'],
  IMAGE_ID_ENTRY,
  [/\b(tts)\b/i, 'tts'],
  [/\b(whisper|asr|transcribe)\b/i, 'asr'],
  [/\b(sora|video|wan|kling)\b(?!-detector)/i, 'video'],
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
