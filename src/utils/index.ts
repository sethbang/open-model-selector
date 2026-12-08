// Pure utility functions — no "use client" directive
// Import from "open-model-selector/utils" for RSC-safe usage

// Re-export normalizer utilities
export {
  defaultModelNormalizer,
  defaultResponseExtractor,
  extractBaseFields,
  toNum,
  toBool,
  toStr,
  toStrArray,
  inferTypeFromId,
  MODEL_ID_TYPE_PATTERNS,
  PROVIDER_FAMILIES,
  clearSharedCreated,
  TYPE_ALIASES,
  normalizeTextModel,
  normalizeImageModel,
  normalizeVideoModel,
  normalizeInpaintModel,
  normalizeEmbeddingModel,
  normalizeTtsModel,
  normalizeAsrModel,
  normalizeUpscaleModel,
  normalizeRerankModel,
} from './normalizers/index'

export type { ModelNormalizer, ResponseExtractor } from './normalizers/index'

// Re-export helper utilities
export { isDeprecated } from './helpers'

// Re-export model types for normalizer consumers
export type {
  ModelType,
  ModelTypeFilter,
  BaseModel,
  Deprecation,
  AnyModel,
  TextModel,
  TextPricing,
  TextCapabilities,
  TextConstraints,
  ImageModel,
  ImagePricing,
  ImageConstraints,
  VideoModel,
  VideoConstraints,
  InpaintModel,
  InpaintPricing,
  InpaintConstraints,
  EmbeddingModel,
  EmbeddingPricing,
  TtsModel,
  TtsPricing,
  AsrModel,
  AsrPricing,
  UpscaleModel,
  UpscalePricing,
  RerankModel,
} from '../types'

// Re-export format utilities
export {
  formatPrice,
  formatContextLength,
  formatFlatPrice,
  formatAudioPrice,
  formatDuration,
  formatResolutions,
  formatAspectRatios,
} from './format'
