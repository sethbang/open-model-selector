# Migration guide

Upgrading `open-model-selector` from 0.4.x to 0.5.0, from 0.5.x to 0.6.0, or from 0.6.x to 0.7.0.

How to use this file: the Version column of the summary table names the release that made each change. Coming from 0.6.x, read the 0.7.0 rows only; coming from 0.5.x, read the 0.6.0 and 0.7.0 rows; coming from 0.4.x, read every row. Find each row that matches your setup and follow its link to the section. In that section, run the check under "Am I affected?"; if it matches, apply "What to do", and apply "Keep the old behaviour" only if you need the previous release's result back.

## Summary

| Version | Change                                                            | Who is affected                                                                                       | Effort          | Section                                                  |
| ------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------- | -------------------------------------------------------- |
| 0.5.0   | Model types                                                       | Apps that filter by model type                                                                        | none / one line | [#model-types](#model-types)                             |
| 0.5.0   | Provider names                                                    | Apps that read `provider`                                                                             | small           | [#provider](#provider)                                   |
| 0.5.0   | Display names and context length                                  | Apps that sort or search names                                                                        | none            | [#display-names-and-context](#display-names-and-context) |
| 0.5.0   | Created dates and "Newest" sorting                                | Apps that read `created`                                                                              | one line        | [#created-dates](#created-dates)                         |
| 0.5.0   | Deprecation dates                                                 | Apps that hide deprecated rows                                                                        | none / one line | [#deprecation-dates](#deprecation-dates)                 |
| 0.5.0   | Prices for Vercel AI Gateway and Together AI                      | Apps that read `pricing`                                                                              | none            | [#prices](#prices)                                       |
| 0.5.0   | Responses whose items can't be normalized                         | Custom extractors, missing ids                                                                        | small           | [#malformed-responses](#malformed-responses)             |
| 0.5.0   | Keyboard keys on the sort and filter controls                     | Tests only                                                                                            | none            | [#toolbar-keyboard](#toolbar-keyboard)                   |
| 0.5.0   | Text alternatives in model rows                                   | Tests only                                                                                            | one line        | [#row-text-alternatives](#row-text-alternatives)         |
| 0.5.0   | Theming the popover and tooltip                                   | Custom themes                                                                                         | small           | [#portal-theming](#portal-theming)                       |
| 0.5.0   | Colours and Windows high-contrast mode                            | Everyone                                                                                              | none            | [#colors](#colors)                                       |
| 0.6.0   | `toNum` and the number fields                                     | Apps that call `toNum`                                                                                | none            | [#to-num](#to-num)                                       |
| 0.6.0   | Epoch deprecation dates                                           | Apps that read `deprecation`                                                                          | none            | [#epoch-dates](#epoch-dates)                             |
| 0.6.0   | Unknown context length, `created` and names                       | Apps that read these fields                                                                           | none / one line | [#unknown-values](#unknown-values)                       |
| 0.6.0   | Embedding prices and free model ids                               | Apps that read `pricing`                                                                              | none            | [#embedding-prices](#embedding-prices)                   |
| 0.6.0   | Flux image-to-video IDs                                           | Apps that infer types from IDs                                                                        | none            | [#flux-image-to-video](#flux-image-to-video)             |
| 0.6.0   | `formatPrice` no longer pads sub-cent prices                      | Apps that show or parse prices                                                                        | none / one line | [#price-padding](#price-padding)                         |
| 0.6.0   | `cmdk` is no longer a peer dependency                             | Everyone                                                                                              | one line        | [#cmdk-peer](#cmdk-peer)                                 |
| 0.6.0   | Styling hooks moved to `data-oms-*`                               | Custom CSS and tests that use `cmdk-*`                                                                | small           | [#style-hooks](#style-hooks)                             |
| 0.6.0   | Hooks and structure that no longer exist                          | Custom CSS and tests that use cmdk's DOM                                                              | small           | [#removed-hooks](#removed-hooks)                         |
| 0.6.0   | Large lists render a window of rows                               | Browser tests with 100 or more models (over 100 without the system row)                               | small           | [#windowed-list](#windowed-list)                         |
| 0.6.0   | Star buttons name their model                                     | Tests and automation that find a star by name                                                         | one line        | [#star-labels](#star-labels)                             |
| 0.6.0   | The current model's option says "current"                         | Tests that find the current option by exact name                                                      | one line        | [#current-option](#current-option)                       |
| 0.6.0   | The list opens on the current model                               | Tests that press keys right after opening with a `value`; keyboard users                              | small           | [#open-on-value](#open-on-value)                         |
| 0.7.0   | The `cmdk-*` and `data-value` aliases are gone                    | Custom CSS and tests that use `cmdk-*` or `data-value`                                                | small           | [#aliases-removed](#aliases-removed)                     |
| 0.7.0   | `data-disabled` is gone                                           | Custom CSS that selects `[data-disabled]` on rows                                                     | none            | [#data-disabled](#data-disabled)                         |
| 0.7.0   | One Tab stop in the list                                          | Tests that tab to or between stars; keyboard users                                                    | small           | [#tab-stop](#tab-stop)                                   |
| 0.7.0   | Opening while loading lands on the value row                      | Tests that open before the models arrive, or change `value` while open                                | small           | [#open-on-value](#open-on-value)                         |
| 0.7.0   | The type filter menu uses arrow keys; Escape closes only the menu | Tests that drive the filter menu by keyboard; keyboard users                                          | small           | [#filter-menu](#filter-menu)                             |
| 0.7.0   | The highlighted row shows its details while you use the keyboard  | Tests that use fake timers or count tooltips after keys or a search; keyboard and screen-reader users | small           | [#keyboard-tooltip](#keyboard-tooltip)                   |
| 0.7.0   | Row updates for `Map`, `Set`, `Date` and class-instance fields    | Custom normalizers and hand-built models with such fields                                             | small           | [#row-compare](#row-compare)                             |
| 0.7.0   | Option names separate each detail                                 | Tests that match whole option names or descriptions, or read a row part's text                        | one line        | [#option-names](#option-names)                           |

<a id="model-types"></a>

## Model types

### What changed

0.5.0 gives these models a new type. The count is the number of models each rule moves in the library's test catalog.

| Provider          | Models                                                                                                                                         | Count | Before  | After   |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------- | ------- |
| Vercel AI Gateway | `type: "transcription"`, e.g. `openai/gpt-4o-transcribe`                                                                                       | 18    | `text`  | `asr`   |
| Vercel AI Gateway | `type: "speech"`, e.g. `elevenlabs/eleven-v3`, including the music and sound-effect models typed `speech`                                      | 20    | `text`  | `tts`   |
| Vercel AI Gateway | `modalities.output` has `text` and `image`, and the ID is an image ID, e.g. `google/gemini-3-pro-image`                                        | 5     | `text`  | `image` |
| OpenRouter        | `architecture.output_modalities` has `text` and `image`, and the ID is an image ID, e.g. `google/gemini-3-pro-image`, `openai/gpt-5.4-image-2` | 7     | `text`  | `image` |
| Google AI         | IDs ending in `-image` or containing `nano-banana`, e.g. `models/gemini-3-pro-image`                                                           | 6     | `text`  | `image` |
| Google AI         | IDs containing `transcribe`, e.g. `models/gemini-3.5-transcribe`                                                                               | 2     | `text`  | `asr`   |
| OpenAI            | IDs containing `transcribe`, e.g. `gpt-4o-transcribe`                                                                                          | 7     | `text`  | `asr`   |
| Mistral           | IDs containing `transcribe`, e.g. `voxtral-mini-transcribe-3` (Mistral sends `type: "base"` for them)                                          | 7     | `text`  | `asr`   |
| Groq              | `output_modalities: ["speech"]`, e.g. `canopylabs/orpheus-v1-english`                                                                          | 2     | `text`  | `tts`   |
| NVIDIA NIM        | `nvidia/ai-synthetic-video-detector`                                                                                                           | 1     | `video` | `text`  |

The rules behind the table apply to every provider:

- `type: "transcription"` resolves to `asr` and `type: "speech"` resolves to `tts`.
- The output modalities are read from the first of `architecture.output_modalities`, `output_modalities` and `modalities.output`. Only `audio` or only `speech` gives `tts`. Only `transcription` gives `asr`. `image` without `text` gives `image`. `text` and `image` together give `image` when the ID is an image ID and `text` otherwise, and the ID patterns are not checked after that.
- An image ID contains `gpt-image` or `nano-banana`, or contains `-image` or `-image-preview` not followed by `-to-`. So `gemini-3-pro-image` and `gpt-5.4-image-2` are image IDs, and `kling-v3-pro-image-to-video` is not. In 0.4.x only `gpt-image` and `image-preview` counted.
- An ID containing the word `transcribe` resolves to `asr`.
- `video` followed by `-detector` in an ID no longer resolves to `video`.

A moved model shows the fields of its new type. A model that moves to `image` or `tts` keeps the per-token prices and the context length its provider sends. New optional fields carry them:

- `ImageModel`: `context_length`, `pricing.prompt`, `pricing.completion`, `pricing.cache_input` and `pricing.cache_write`.
- `TtsModel`: `context_length` and `pricing.cache_input`.

Prices come from the top-level `pricing` object only, in USD per token: `prompt`, `completion`, `cache_input` or `input_cache_read`, and `cache_write` or `input_cache_write`, plus the cache prices next to an `input`/`output` object. `metadata.pricing`, `cost` and `model_spec.pricing` are not read for these fields. `context_length` comes from `context_length`, `context_window`, `max_context_length` or `model_spec.availableContextTokens`, the same sources a `text` model uses. When the provider does not send one, it is `undefined`. A TTS model gets `pricing.cache_input` only when the same `pricing` object also gives it a per-token `pricing.input`, so a per-character price is never shown per token. A `context_length` of `0` is stored as `0`, as on a `text` model, and the row and tooltip do not show it. The row shows the context length, and the tooltip shows the context length and each price that is set, as for a `text` model. In the test catalog:

- OpenRouter models with image output whose ID contains `-image`, such as `openai/gpt-5-image`, keep `pricing.prompt`, `pricing.completion`, the cache prices and `context_length`.
- Vercel AI Gateway Gemini image models, such as `google/gemini-3-pro-image`, keep `context_length` and `pricing.cache_input`. Their `input`/`output` prices are not read on an `image` model, as in 0.4.x.
- Groq Orpheus speech models, such as `canopylabs/orpheus-v1-english`, keep `context_length`. Their `prompt` and `input_cache_read` are per character, so they stay unpriced: `pricing.input` and `pricing.cache_input` are `undefined`.

Models that were already `image` or `tts` in 0.4.x also get these fields when their provider sends them. Examples: Vercel AI Gateway Flux models that send a context window, such as `bfl/flux-2-pro`, get `context_length`, Vercel AI Gateway `gpt-image` models get `pricing.cache_input`, Mistral and Together AI speech models get `context_length`, and OpenRouter `-image-preview` models get `context_length`, `pricing.prompt`, `pricing.completion` and, when sent, the cache prices.

A TTS model that Vercel AI Gateway prices per token shows its input price, as described in [Prices for Vercel AI Gateway and Together AI](#prices).

These models keep the type 0.4.x gave them: models whose kind has no built-in type (Vercel `evaluation`, `realtime` and `extraction`, Venice `music` and `decision`, Mistral OCR, Google Lyria), and models with `text` and `image` output, no image ID and an ID that matches no other type pattern, such as `openrouter/auto`.

### Am I affected?

You are affected when both of these are true:

1. You load models from Vercel AI Gateway, OpenRouter, Google AI, OpenAI, Mistral, Groq or NVIDIA NIM, or from a provider that sends the fields in the table.
2. Your code filters or branches on the model type. Run this in your project:

```sh
grep -rnE 'type="text"|TextModelSelector|\.type === .text.' src
```

If it prints nothing, no model leaves your lists, except `nvidia/ai-synthetic-video-detector`, which leaves `video` lists. Lists filtered to `image`, `asr` or `tts`, such as `<ImageModelSelector>`, gain the moved models, and a list without a type filter shows the moved models with their new type badge and row details.

Your code is also affected when it reads `context_length` or `pricing.prompt` only from `text` models. The moved models are `image` or `tts` models now, and they keep those values. Read the context length of any model like this:

<!-- snippet: model-types-context-length -->

```ts
import type { AnyModel } from 'open-model-selector/utils'

export function contextLength(model: AnyModel): number | undefined {
  switch (model.type) {
    case 'text':
    case 'rerank':
    case 'image':
    case 'tts':
      return model.context_length
    default:
      return undefined
  }
}
```

### What to do

Nothing, unless a saved `value` points at a moved model. With `type="text"` or `<TextModelSelector>`, that value now shows the placeholder, because the model is no longer in the list. Clear the saved value and let the user pick again, or show that model in a selector without `type="text"`.

### Keep the old behaviour

Pass this normalizer as the `normalizer` prop of `<ModelSelector>` or `useModels`. It turns every moved model back into a `text` model, which the `text` normalizer reads with the `text` price rules. It does not turn `nvidia/ai-synthetic-video-detector` back into a `video` model.

<!-- snippet: model-types-keep -->

```ts
import { defaultModelNormalizer, normalizeTextModel } from 'open-model-selector/utils'
import type { ModelNormalizer } from 'open-model-selector/utils'

// The signals 0.4.x used for asr, tts and image.
const OLD_ASR_ID = /\b(whisper|asr)\b/i
const OLD_TTS_ID = /\btts\b/i
const OLD_IMAGE_ID =
  /\b(dall-e|stable-diffusion|sdxl|midjourney|flux|imagen|gpt-image|image-preview)\b/i

function hadTypeIn04(raw: Record<string, unknown>, type: string): boolean {
  const id = String(raw.id ?? raw.model_id ?? '')
  const arch = raw.architecture as { output_modalities?: unknown } | undefined
  const out: unknown[] = Array.isArray(arch?.output_modalities) ? arch.output_modalities : []
  switch (type) {
    case 'asr':
      return raw.type === 'asr' || raw.type === 'transcribe' || OLD_ASR_ID.test(id)
    case 'tts':
      return (
        raw.type === 'tts' ||
        raw.type === 'audio' ||
        OLD_TTS_ID.test(id) ||
        (out.length === 1 && out[0] === 'audio')
      )
    case 'image':
      return (
        raw.type === 'image' ||
        OLD_IMAGE_ID.test(id) ||
        (out.includes('image') && !out.includes('text'))
      )
    default:
      return true
  }
}

// Same as the default normalizer, except that a model 0.5.0 moved to asr, tts
// or image is normalized as a text model again.
export const normalizer: ModelNormalizer = (raw) => {
  const model = defaultModelNormalizer(raw)
  return hadTypeIn04(raw, model.type) ? model : normalizeTextModel(raw)
}
```

<a id="provider"></a>

## Provider names

### What changed

`provider` is now a lowercase slug, or `''` when the provider is unknown. It never holds an account id, an email or a placeholder.

0.5.0 takes the first usable value of these, in order:

1. The ID's prefix before the first `/`, with one leading `~` removed. `models/` is not a prefix.
2. The `organization` field.
3. The `owned_by` field.
4. The model family, from the exported, read-only `PROVIDER_FAMILIES` table. The ID is matched with a leading `models/` removed.

A value is not usable when it is empty, is `system`, `openai-internal` or `models`, starts with `user-`, `org-` or `acct_` (or `user_`, `org_`, `acct-`, in any case), or contains `@`. A usable value is lowercased, and runs of spaces and underscores become `-`.

In 0.5.0 the family table names these providers. Later releases add rows; read `PROVIDER_FAMILIES` for the current list.

| ID starts with                                                                                                                                                 | `provider` |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `gpt-`, `chatgpt-`, `o` and a number (`o1`, `o3-mini`), `dall-e-`, `whisper-`, `tts-1`, `text-embedding-3-`, `text-embedding-ada-`, `omni-moderation-`, `sora` | `openai`   |
| `gemini-`, `gemma-`, `imagen-`, `veo-`, `lyria-`, `embedding-`, or the ID is `aqa`                                                                             | `google`   |

Examples of the change, with model IDs from the 0.5.0 test catalog:

| Model                                                          | 0.4.x                                  | 0.5.0                  |
| -------------------------------------------------------------- | -------------------------------------- | ---------------------- |
| OpenAI `gpt-4o`, `owned_by: "system"`                          | `system`                               | `openai`               |
| OpenAI, no family match (`chat-latest`), `owned_by: "system"`  | `system`                               | `''`                   |
| OpenAI `ada:ft-…`, `owned_by: "user-…"`                        | `user-…`                               | `''`                   |
| SambaNova `gpt-oss-120b`, `owned_by` is an email               | the email                              | `openai`               |
| SambaNova, no family match (`GLM-5.3`), `owned_by` is an email | the email                              | `''`                   |
| Google AI `models/gemini-2.5-flash`, `owned_by: "google"`      | `models`                               | `google`               |
| OpenRouter `~anthropic/claude-opus-latest`                     | `~anthropic`                           | `anthropic`            |
| Cerebras `gpt-oss-120b`, `owned_by: "Cerebras"`                | `Cerebras`                             | `cerebras`             |
| Groq `owned_by: "OpenAI"`, `owned_by: "SDAIA"`                 | `OpenAI`, `SDAIA`                      | `openai`, `sdaia`      |
| Together `Qwen/QwQ-32B`, `RunDiffusion/…`, `Rundiffusion/…`    | `Qwen`, `RunDiffusion`, `Rundiffusion` | `qwen`, `rundiffusion` |
| `owned_by: "Alibaba Cloud"`                                    | `Alibaba Cloud`                        | `alibaba-cloud`        |
| No ID prefix, no `owned_by`, no family match                   | `Unknown`                              | `''`                   |

In the library's test catalog as shipped with 0.5.0, the family table names the provider of 99 OpenAI models and 2 SambaNova models, and 7 models get `''`: 5 from OpenAI and 2 from SambaNova.

`<ModelSelector>` shows nothing for an empty provider: the trigger drops the `()` after the model name, the row starts with its next detail, such as the context length, and the tooltip has no provider badge.

### Am I affected?

You are affected when your code compares, groups or stores `provider`. Run this in your project:

```sh
grep -rnE "\.provider !?==|switch \(.*provider|provider\]|groupBy.*provider|'Unknown'|\"Unknown\"" src
```

If it prints nothing, only the displayed text changes.

### What to do

1. Compare `provider` against lowercase slugs, such as `openai`, `meta-llama` and `alibaba-cloud`.
2. Treat `''` as unknown. Replace every check for `'Unknown'` with a check for `''`.
3. To name more families, pass this normalizer as the `normalizer` prop of `<ModelSelector>` or `useModels`. When `provider` is `''`, it matches your own rows against the ID.

<!-- snippet: provider-families -->

```ts
import { defaultModelNormalizer } from 'open-model-selector/utils'
import type { ModelNormalizer } from 'open-model-selector/utils'

// Your own families: [pattern tested against the model ID without a leading models/,
// lowercase provider slug]. Replace these example rows with your own.
const MY_FAMILIES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^acme-/i, 'acme'],
  [/^example-labs-/i, 'example-labs'],
]

export const normalizer: ModelNormalizer = (raw) => {
  const model = defaultModelNormalizer(raw)
  if (model.provider !== '') return model
  const id = model.id.replace(/^models\//, '')
  const row = MY_FAMILIES.find(([pattern]) => pattern.test(id))
  return row ? { ...model, provider: row[1] } : model
}
```

There is no way back to the 0.4.x values. They showed account ids, emails and `system` as provider names, and restoring them restores that bug.

<a id="display-names-and-context"></a>

## Display names and context length

### What changed

0.5.0 reads two more fields that some providers send.

- `name` now uses `display_name` when the response has no `name`. The order is `model_spec.name`, then `name`, then `display_name`, then the model ID. An empty `display_name` is skipped.
- `context_length` now uses `max_context_length` when the response has no `context_length` or `context_window`. The order is `context_length`, then `context_window`, then `max_context_length`, then `model_spec.availableContextTokens`.

In the library's test catalog as shipped with 0.5.0:

| Provider  | Field                | Before              | After                    |
| --------- | -------------------- | ------------------- | ------------------------ |
| Google AI | `display_name`       | `name` was the ID   | `name` is `display_name` |
| Together  | `display_name`       | `name` was the ID   | `name` is `display_name` |
| Mistral   | `max_context_length` | no `context_length` | `context_length` is set  |

Example: Google AI sends `{ "id": "models/gemini-2.5-pro", "display_name": "Gemini 2.5 Pro" }`. 0.4.x gave `name: "models/gemini-2.5-pro"`. 0.5.0 gives `name: "Gemini 2.5 Pro"`.

The search box matches the new names, and the "Name" sort orders by them.

### Am I affected?

You are affected when your code reads `name` or `context_length` from models of Google AI, Together or Mistral, or from any provider that sends `display_name` or `max_context_length`. Search for it:

```sh
grep -rnE "\.name\b|context_length" src
```

If you only display `name` and `context_length`, no code change is needed. The text on screen gets better.

### What to do

1. Stop matching `name` against model IDs. When you need the ID, use `id`.
2. Treat a missing `context_length` as unknown. Mistral models now have one, so a check for `undefined` takes the other branch.
3. Update snapshot tests that contain `name` or `context_length` for these providers.

<a id="created-dates"></a>

## Created dates and "Newest" sorting

### What changed

`created` is a Unix timestamp in seconds, and `0` now means unknown.

- `created` takes `released`, then `created`. When the response has neither, `created` is `0`. 0.4.x set it to the current time, so a model with no date showed up as the newest model.
- `useModels`, and `<ModelSelector>` when it fetches from `baseUrl`, clear a placeholder date. When a response has 10 or more models and every model has the same non-zero `created`, each model gets `created: 0`. The exported `clearSharedCreated` does this. It leaves the static `models` prop and direct normalizer calls alone.
- The "Newest" sort (`sortOrder="created"`) lists known dates first, newest to oldest, then models with `created: 0` by name.

In the library's test catalog as shipped with 0.5.0:

| Provider                       | What the response sends                   | 0.4.x `created`  | 0.5.0 `created` |
| ------------------------------ | ----------------------------------------- | ---------------- | --------------- |
| Vercel AI Gateway              | `released` and `created`                  | `created`        | `released`      |
| DeepSeek, Google AI, SambaNova | no `created`                              | the current time | `0`             |
| Mistral, NVIDIA                | one `created` value shared by every model | the shared value | `0`             |

Example: `{ "id": "acme/chat-1", "released": 1745798400, "created": 1755815280 }` gave `created: 1755815280` in 0.4.x and gives `created: 1745798400` in 0.5.0.

### Am I affected?

You are affected when your code reads `created` or sorts by it. Run this in your project:

```sh
grep -rnE 'sortOrder="created"|\.created\b' src
```

If it prints nothing, only the order of the "Newest" list changes.

### What to do

1. Treat `created === 0` as unknown. Never format it as a date: `new Date(0)` is 1970-01-01.
2. When you normalize a `/models` response yourself instead of through `useModels`, pass the normalized list through `clearSharedCreated`:

<!-- snippet: created-dates-normalize -->

```ts
import { clearSharedCreated, defaultModelNormalizer } from 'open-model-selector/utils'
import type { AnyModel } from 'open-model-selector/utils'

export function normalizeResponse(items: Record<string, unknown>[]): AnyModel[] {
  const models = clearSharedCreated(items.map((raw) => defaultModelNormalizer(raw)))
  return models
}
```

3. When you sort by `created` yourself, put unknown dates last:

<!-- snippet: created-dates-sort -->

```ts
import type { AnyModel } from 'open-model-selector/utils'

export function newestFirst(a: AnyModel, b: AnyModel): number {
  if (a.created === 0 && b.created === 0) return (a.name || a.id).localeCompare(b.name || b.id)
  if (a.created === 0) return 1
  if (b.created === 0) return -1
  return b.created - a.created
}
```

4. Update snapshot tests that contain `created` for these providers.

There is no way back to the 0.4.x values. The current time and a shared placeholder are not release dates, and restoring them restores that bug.

<a id="deprecation-dates"></a>

## Deprecation dates

### What changed

0.5.0 reads deprecation dates from more providers. `deprecation` is `{ date }`, taken from the first of these fields:

1. `model_spec.deprecation.date` (Venice, as in 0.4.x)
2. `shutdown_date` (OpenAI)
3. `expiration_date` (OpenRouter)
4. `deprecated_at`, a positive number of milliseconds since the epoch (Vercel AI Gateway). It becomes an ISO string, so `1798675200000` gives `"2026-12-31T00:00:00.000Z"`.
5. `deprecation`, as a string or as `{ date }` (Mistral)

Strings are kept as sent. Null and empty values are skipped.

An empty `model_spec.deprecation.date` gave `{ date: '' }` and an empty "Deprecating" badge in 0.4.x. 0.5.0 skips it, so `deprecation` is absent.

In the library's test catalog as shipped with 0.5.0, a deprecation badge now appears on 74 more rows:

| Provider          | Field             | Rows with a date |
| ----------------- | ----------------- | ---------------- |
| OpenAI            | `shutdown_date`   | 47               |
| OpenRouter        | `expiration_date` | 20               |
| Vercel AI Gateway | `deprecated_at`   | 7                |

At the catalog's capture, 2026-12-08 00:00 UTC, none of these dates was past. The earliest are OpenRouter 2026-12-08 and OpenAI 2026-12-11.

A date is past when it is before the current time. A date-only string such as `2026-12-08` means 00:00 UTC on that day, so it is not past at `2026-12-08T00:00:00Z` and is past one millisecond later. `<ModelSelector>` reads the clock once, when it mounts. The `showDeprecated={false}` filter, the deprecated-last order, the row badge, the row's screen-reader text and the tooltip all use that one reading, so they always agree.

An unparseable date is never past. 0.4.x hid a model with an unparseable date under `showDeprecated={false}`. 0.5.0 keeps it in the list with a "Deprecating" badge.

`isDeprecated` takes an optional second argument, `now`, in milliseconds since the epoch. It defaults to `Date.now()`.

### Am I affected?

Run this in your project:

```sh
grep -rnE 'showDeprecated=\{false\}|\.deprecation\b|isDeprecated' src
```

- With `showDeprecated={false}`, OpenAI, OpenRouter and Vercel AI Gateway models disappear from the list once their date passes.
- Code that reads `deprecation` now gets a date for these providers.

If it prints nothing, only the badges change.

### What to do

1. With `showDeprecated={false}`, expect models of these providers to leave the list on their date. To keep them listed, remove the prop: the default `true` moves past models to the end of the list with a "Deprecated" badge.
2. When you check dates yourself, take the time once and pass it to `isDeprecated` for every model, so every row agrees:

<!-- snippet: deprecation-dates-past -->

```ts
import { isDeprecated } from 'open-model-selector/utils'
import type { AnyModel } from 'open-model-selector/utils'

export function pastIds(models: AnyModel[], now: number = Date.now()): Set<string> {
  const ids = new Set<string>()
  for (const m of models) {
    if (m.deprecation && isDeprecated(m.deprecation.date, now)) ids.add(m.id)
  }
  return ids
}
```

3. Update snapshot tests that contain `deprecation` for these providers.

### Keep the old behaviour

Pass this normalizer as the `normalizer` prop of `<ModelSelector>` or `useModels`. It deletes `deprecation` unless the response sent `model_spec.deprecation`, so only Venice models keep a date, as in 0.4.x. It does not hide unparseable dates again.

<!-- snippet: deprecation-dates-keep -->

```ts
import { defaultModelNormalizer } from 'open-model-selector/utils'
import type { AnyModel } from 'open-model-selector/utils'

export function normalizer(raw: Record<string, unknown>): AnyModel {
  const model = { ...defaultModelNormalizer(raw) }
  const spec = raw.model_spec as { deprecation?: unknown } | undefined
  if (!spec?.deprecation) delete model.deprecation
  return model
}
```

<a id="prices"></a>

## Prices for Vercel AI Gateway and Together AI

### What changed

0.4.x read prices only from `pricing.prompt` and `pricing.completion` (OpenRouter and similar) and from Venice `model_spec.pricing`. Vercel AI Gateway and Together AI send `pricing.input` and `pricing.output`, so their models had no price. 0.5.0 reads them.

A `pricing` object is read as input/output when it has `input` or `output`, has neither `prompt` nor `completion`, and has no per-character, per-second or per-minute key (`speech_input_character_cost`, `speech_output_cost_per_second`, `transcription_duration_cost_per_second` or `transcribe.price_per_minute`). An object with one of those keys gives no per-token price at all. So the `model-types-keep` wrapper in [Model types](#model-types) shows no price for Vercel AI Gateway speech and transcription models priced per character or per second, as in 0.4.x. Groq Orpheus sends its per-character price as `prompt` with none of those keys, so that wrapper still shows it as a per-token price, as in 0.4.x. The fields map like this:

| Sent                                 | Text and rerank models | Embedding models | Image models          | TTS models                                            |
| ------------------------------------ | ---------------------- | ---------------- | --------------------- | ----------------------------------------------------- |
| `input`                              | `pricing.prompt`       | `pricing.input`  | not read              | `pricing.input`                                       |
| `output`                             | `pricing.completion`   | `pricing.output` | not read              | not read                                              |
| `cached_input` or `input_cache_read` | `pricing.cache_input`  | not read         | `pricing.cache_input` | `pricing.cache_input` (only with a per-token `input`) |
| `input_cache_write`                  | `pricing.cache_write`  | not read         | `pricing.cache_write` | not read                                              |

Image models read `pricing.prompt`, `pricing.completion`, `cache_input` or `input_cache_read`, and `cache_write` or `input_cache_write` from a `pricing` object without `input`/`output`, as `text` models do. TTS models read no price from it. See [Model types](#model-types).

All prices are USD per token, as in 0.4.x:

- An object with an `hourly` or `finetune` key is Together AI's. Its values are per million tokens, so 0.5.0 divides them by 1,000,000. `{ input: 0.6, hourly: 0, finetune: 0 }` gives `pricing.prompt` `6e-7`.
- Any other input/output object is Vercel AI Gateway's. Its values are per token and are used as sent. `{ input: '0.00000012' }` gives `pricing.prompt` `1.2e-7`.
- Numbers and numeric strings are both accepted. The unit follows the object's keys, never the value's type.
- Venice `model_spec.pricing` still wins for embedding and TTS models.
- Tiered, regional and `fast` prices are not read.

Three rules decide when a price is unknown:

1. When every `input` and `output` that is present in an input/output object is `0`, the price is unknown, not free. Every price field of that model, cache prices included, is `undefined`, and the tooltip shows "—" instead of "Free". Together AI sends `0` for models it does not price per token.
2. An ID that marks the model free keeps its `0` prices and shows "Free". The ID marks it free when it contains `-free` or `:free` at the end or before `-`, `/`, `.` or `:`, as in `acme/model-free` or `acme/model:free`.
3. A negative price in a top-level `pricing` object (both shapes), `metadata.pricing` or `cost` is `undefined`. OpenRouter sends `-1` for routers whose price varies. 0.4.x gave `pricing.prompt` and `pricing.completion` `-1`. 0.5.0 gives `undefined`. The tooltip showed "—" for them before and still does. Venice `model_spec.pricing` values are read as in 0.4.x.

`pricing.prompt` and `pricing.completion` objects are read as in 0.4.x, and `0` there still means free.

These prices are still not read in 0.5.0, so those models keep `undefined` prices:

- Video prices from every provider.
- Vercel AI Gateway speech priced per character (`speech_input_character_cost`) or per second (`speech_output_cost_per_second`).
- Vercel AI Gateway transcription priced per second (`transcription_duration_cost_per_second`).
- Vercel AI Gateway flat image prices (`pricing.image`).
- Vercel AI Gateway image and transcription models priced per token (`input`/`output` on an `image` or `asr` model). The cache prices next to them are read on an `image` model.
- Together AI per-megapixel image prices (`image_pixel.price_per_megapixel`).
- Together AI example image prices (`example_price`), transcription prices (`transcribe.price_per_minute`) and audio `input`, whose unit is unknown.
- Groq Orpheus speech `prompt` and `input_cache_read`, which are per character.

### Am I affected?

You are affected when you load models from Vercel AI Gateway, Together AI or OpenRouter. Run this in your project:

```sh
grep -rnE '\.pricing\b|formatPrice' src
```

- The tooltip of a Vercel AI Gateway or Together AI model now shows its price.
- Code that reads `pricing` now gets numbers for these providers.
- Code that checks for a negative price to find OpenRouter routers no longer finds them.

If it prints nothing, only the tooltips change.

### What to do

1. Treat `undefined` as an unknown price and `0` as free. Read the per-token input price of any model like this:

<!-- snippet: prices-input -->

```ts
import type { AnyModel } from 'open-model-selector/utils'

export function inputPrice(model: AnyModel): number | undefined {
  switch (model.type) {
    case 'text':
    case 'rerank':
    case 'image':
      return model.pricing.prompt
    case 'embedding':
    case 'tts':
      return model.pricing.input
    default:
      return undefined
  }
}
```

2. Replace checks for a negative price, such as `price < 0`, with `price === undefined`.
3. Update snapshot tests that contain `pricing` for Vercel AI Gateway, Together AI or OpenRouter models.

<a id="malformed-responses"></a>

## Responses whose items can't be normalized

### What changed

A malformed item in a `/models` response no longer crashes the selector, and a response in which no item can be normalized is now an error.

- A price `usd` sent as a string is read as a number in image `generation`, `upscale` and `resolutions`, upscale `generation` and ASR `per_audio_second`. `{ "generation": { "usd": "0.04" } }` gives `pricing.generation` `0.04`. 0.4.x kept the string, and rendering that row threw `toFixed is not a function`, which crashed the whole selector.
- A text, embedding or TTS `model_spec.pricing` entry whose `usd` is `null` or not numeric gives `undefined` (unknown). 0.4.x gave `0` for `null`, which showed as free, and `NaN` for a non-numeric value. Numeric strings were already read as numbers there.
- An image `pricing.resolutions` entry whose `usd` is `null` or not numeric is left out. 0.4.x set `null` to `0` and kept any other value as sent.
- A usable `id` or `model_id` is a non-blank string or a finite number. A number is converted with `String`, so `{ "id": 42 }` gives `id: "42"`. 0.4.x threw a `TypeError` for a numeric `id`, so that model was skipped. A missing, `null`, empty or whitespace-only `id` is not usable, and neither are `NaN`, `Infinity` or any other type. `model_id` is read when `id` is not usable. When neither is usable, `defaultModelNormalizer` throws `Model missing required id field`.
- An `owned_by` or `organization` that is not a string gives `provider: ''`. 0.4.x copied an object into `provider`, and React threw when it rendered the row.
- `useModels`, and `<ModelSelector>` when it fetches from `baseUrl`, count the items that fail. An item fails when it is not an object, when the normalizer throws, or when the model the normalizer returns has no usable `id`. Failed items are skipped.
- The same rule applies to the `id` a custom normalizer returns. A custom normalizer that returns `id: 42` gives `id: "42"`; 0.4.x kept the number.
- When every item of a non-empty response fails, `models` is `[]` and `error` is set. The message is `None of the 3 models in the response could be normalized. Each item needs an "id" (a non-empty string or a finite number), and the normalizer must not throw.`, with the real count. `<ModelSelector>` shows its error state. 0.4.x returned `models: []` and `error: null`, so the list was empty with no explanation.
- An empty response, such as `{ "data": [] }`, still gives `models: []` and `error: null`.
- When some items fail, development builds log one warning for the whole response, such as `[open-model-selector] Skipped 1 of 3 models that could not be normalized.`, followed by the first error. 0.4.x logged one `Failed to normalize model "<id>"` warning per item.
- A `responseExtractor` that returns something other than an array sets `error` to `Invalid response: responseExtractor must return an array`.

### Am I affected?

You are affected when any of these is true:

- You pass a custom `responseExtractor` or `normalizer` that drops ids, or a custom `normalizer` that returns an empty, whitespace-only or non-numeric `id`, or a numeric `id` that your code compares as a number.
- Your provider sends items without a usable `id` or `model_id`, such as Cohere, which names each model in `name`. Run this against your endpoint. A number above `0` means you are affected:

```sh
curl -s "$BASE_URL/models" -H "Authorization: Bearer $API_KEY" \
  | jq 'def usable: type == "number" or (type == "string" and test("\\S"));
      (if type == "array" then . else (.data // .models // []) end)
      | map(select(type != "object" or ((.id | usable) or (.model_id | usable) | not)))
      | length'
```

- Your tests match the old warning. Run this in your project:

```sh
grep -rn 'Failed to normalize model' src
```

If none of these is true, nothing changes for you.

### What to do

1. When your provider names models in `name` instead of `id`, pass a `responseExtractor` that sets a string `id`. Pass it as `<ModelSelector responseExtractor={responseExtractor} />` or `useModels({ responseExtractor })`:

<!-- snippet: malformed-responses-extractor -->

```ts
import { defaultResponseExtractor } from 'open-model-selector/utils'
import type { ResponseExtractor } from 'open-model-selector/utils'

export const responseExtractor: ResponseExtractor = (body) =>
  defaultResponseExtractor(body).map((item) => {
    if (item === null || typeof item !== 'object') return item
    if (item.id === undefined && typeof item.name === 'string') return { ...item, id: item.name }
    return item
  })
```

2. Make a custom `normalizer` return a model whose `id` is a non-blank string. When it returns a number, compare `model.id` as a string, such as `model.id === String(42)`.
3. Handle `error` from `useModels` the same way as a failed request. `<ModelSelector>` already does.
4. Replace `Failed to normalize model` in your tests with `Skipped`.
5. When you call `defaultModelNormalizer` yourself, catch its error per item. It still throws `Model missing required id field` for an item without a string id:

<!-- snippet: malformed-responses-normalize-each -->

```ts
import { defaultModelNormalizer } from 'open-model-selector/utils'
import type { AnyModel } from 'open-model-selector/utils'

export function normalizeEach(items: unknown[]): AnyModel[] {
  const models: AnyModel[] = []
  for (const raw of items) {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) continue
    try {
      models.push(defaultModelNormalizer(raw as Record<string, unknown>))
    } catch {
      // Skip an item that cannot be normalized.
    }
  }
  return models
}
```

There is no way back to the 0.4.x results. A string price and an object provider crashed the selector, and restoring them restores that crash.

<a id="toolbar-keyboard"></a>

## Keyboard keys on the sort and filter controls

### What changed

The Enter, ArrowUp, ArrowDown, Home and End keys now stay with the sort button, the type filter chip and the items in the filter menu. Before, the list handled these keys for every control inside the popover. Pressing Enter on the sort button or the filter chip selected the highlighted model and closed the popover. Arrow, Home and End keys on those controls moved the highlighted row. Now Enter on the sort button toggles the sort, Enter on the chip opens the filter menu, and Enter on a menu item applies that filter. The popover stays open and `onChange` does not fire. The highlighted row does not move.

### Am I affected?

Only if your tests or your users relied on the old behaviour. A test is affected when it focuses the sort button, the filter chip or a filter menu item, presses Enter, ArrowUp, ArrowDown, Home or End, and expects a model to be selected (`onChange` fires, the popover closes) or the highlighted row to move.

Tests find these controls by their accessible names (`Sort: name (A–Z)`, `Sort: newest first`, `Filter: All types`, `Filter: Image`), by the `menuitemradio` role, or by the `oms-sort-btn`, `oms-typefilter-btn` and `oms-typefilter-menuitem` classes. Run this in your project. It lists the files that use one of those controls, then the lines in them that press one of the five keys. Add your other test folders, such as `tests` or `e2e`, after `src`:

```sh
grep -rlE 'Sort:|Filter:|menuitemradio|oms-sort-btn|oms-typefilter' src \
  | xargs grep -HniE "[[{'\"](Enter|ArrowUp|ArrowDown|Home|End)[]}'\"]"
```

Read each printed key press and check which element has focus when it runs. If it prints nothing, you are not affected, unless your tests find these controls another way, such as `{ name: /sort/i }`. Search for those queries too.

### What to do

Nothing for normal use. To select the highlighted model from the keyboard, press Enter while focus is in the search field.

In each test the search found where focus is on the sort button, the filter chip or a filter menu item when the key is pressed:

1. When the test expects a model to be selected, focus the search field first, for example with `screen.getByPlaceholderText('Search models...').focus()`, then press Enter.
2. When the test expects the highlighted row to move, focus the search field before ArrowUp, ArrowDown, Home or End.
3. When the test presses Enter on the sort button, expect the sort to toggle. On the filter chip, expect the filter menu to open. On a filter menu item, expect that filter to apply. In all three, the popover stays open and `onChange` does not fire.

<a id="row-text-alternatives"></a>

## Text alternatives in model rows

### What changed

Each model row now has visually hidden text for the information it showed only as an icon. Screen readers read this text; sighted users see no change, and row heights stay the same.

- The vision pill reads `Vision`.
- The reasoning pill reads `Reasoning`.
- The code pill reads `Code`.
- The audio pill on video models reads `Audio`.
- The warning badge next to the name reads `Deprecated` once the deprecation date has passed, and `Deprecating <date>` before it, for example `Deprecating 2026-06-01`.

The text sits in `<span class="oms-sr-only">` elements, so it is part of each row's text and of each option's accessible name.

### Am I affected?

Only if your tests match a row by its exact text or exact accessible name. Search your tests for `getByRole('option'`, `getByText(` and `toHaveTextContent(` calls that target model rows, and for snapshots of the open list. You are affected if any of them match a full string, such as `{ name: 'GPT-4o' }` or a regex anchored at both ends, for a model that has a capability pill, an audio pill or a deprecation date. If you find none, you are not affected.

### What to do

Match the start of the name instead of the whole name:

<!-- snippet: option-name-prefix -->

```tsx
import { screen } from '@testing-library/react'

const option = screen.getByRole('option', { name: /^GPT-4o/ })
```

For text queries, pass `{ exact: false }` or a regex that is not anchored at the end. Update any snapshot of the open list to include the new words.

<a id="portal-theming"></a>

## Theming the popover and tooltip

### What changed

The popover (`.oms-popover-content`) and the model tooltip (`.oms-hover-content`) no longer declare the light theme variables on themselves. They inherit `--oms-*` from where they are rendered and fall back to the built-in light or dark defaults only when nothing upstream sets a value. In 0.4.x they redeclared the defaults, so values set on `html`, `body` or a wrapper never reached them.

A new optional prop, `portalContainer`, renders both into an element you choose. Without it they still render into `<body>`.

`--oms-popover-width` now sets the popover width. In 0.4.x the trigger width always won and the variable had no effect. Unset, the popover still matches the trigger width, at least 300px.

### Am I affected?

Search your stylesheets for `--oms-`, and your markup for a `dark` class on an element other than `html` or `body`. You are affected if any of these match:

- You set `--oms-*` on `.oms-popover-content` or `.oms-hover-content`. Those values now always win: in OS dark mode, under a `.dark` ancestor, and whatever order the stylesheets load in.
- You set `--oms-*` on `:root`, `html`, `body` or another ancestor of `<body>` content. The popover and tooltip now inherit those values.
- You set `--oms-*` under `.dark` on `html` or `body` (for example `.dark { --oms-accent: … }`). The popover and tooltip now inherit those dark values too; in 0.4.x the built-in dark palette replaced them.
- You set `--oms-popover-width` anywhere. It now changes the popover width.
- Your `.dark` class or theme variables sit on a wrapper element instead of `html` or `body`. The popover and tooltip still render into `<body>` and miss them until you pass `portalContainer`.

### What to do

- Check the popover and tooltip in light and dark mode. If they pick up variables that were meant for something else, scope those declarations to `.oms-reset`.
- If you set `--oms-popover-width` and want the 0.4.x width (the trigger width), remove the declaration.
- If your theme lives on a wrapper, render an empty element inside the wrapper and pass it as `portalContainer`. Hold it in state so the selector re-renders once the element exists:

<!-- snippet: portal-container -->

```tsx
import { useState } from 'react'
import { ModelSelector, type AnyModel } from 'open-model-selector'

declare const models: AnyModel[]

export function ThemedPicker() {
  const [portal, setPortal] = useState<HTMLElement | null>(null)
  const [value, setValue] = useState('')
  return (
    <div className="dark">
      <ModelSelector models={models} value={value} onChange={setValue} portalContainer={portal} />
      <div ref={setPortal} />
    </div>
  )
}
```

### Keep the old behaviour

Scope your `--oms-*` declarations to `.oms-reset`, `.oms-popover-content` and `.oms-hover-content` instead of `:root`, `html`, `body` or a wrapper. The popover and tooltip then ignore values set on their ancestors, as in 0.4.x. Remove any `--oms-popover-width` declaration to keep the trigger width.

<a id="colors"></a>

## Colours and Windows high-contrast mode

### What changed

Two default colours now meet WCAG AA contrast (4.5:1 for text) on the background and on the highlighted row:

| Variable                 | Mode  | 0.4.x               | 0.5.0             |
| ------------------------ | ----- | ------------------- | ----------------- |
| `--oms-destructive`      | light | `0 84.2% 60.2%`     | `0 72.2% 47%`     |
| `--oms-destructive`      | dark  | `0 62.8% 30.6%`     | `0 90.6% 70.8%`   |
| `--oms-muted-foreground` | light | `215.4 16.3% 46.9%` | `215.4 16.3% 43%` |

Error text, deprecation badges and the offline indicator use `--oms-destructive`. Secondary text uses `--oms-muted-foreground`. Dark `--oms-muted-foreground` is unchanged.

The star on a model that is not a favourite is no longer drawn at 40% opacity. It uses the full `--oms-muted-foreground` colour.

The outline of a favourite star is darker in light mode: `rgb(161 98 7)` (yellow-700) instead of `rgb(234 179 8)` (yellow-500). Dark mode keeps `rgb(234 179 8)`. The fill is unchanged.

In Windows High Contrast mode (`forced-colors: active`) the highlighted row gets a `Highlight` outline, pills, type badges, the popover and the tooltip get a `CanvasText` border, a favourite star is filled with `CanvasText`, disabled rows use `GrayText`, and focus outlines, including one around the search box, use `Highlight`.

### Am I affected?

Everyone gets the new stars and the high-contrast rules. For the colours, search your stylesheets for `--oms-destructive` and `--oms-muted-foreground`:

Each of these two variables that you set keeps your value. Each one you do not set gets the new default. Screenshot tests that include error text, deprecation badges, secondary text or the stars will change.

### What to do

Nothing. Update screenshot baselines that include the selector.

### Keep the old behaviour

Paste this CSS into a stylesheet that loads after `open-model-selector/styles.css`. It sets the 0.4.x values on `.oms-reset`, `.oms-popover-content` and `.oms-hover-content`, and puts back the faded star and the yellow-500 favourite outline. The dark blocks repeat the dark `--oms-muted-foreground` (unchanged in 0.5.0) so the light value does not apply in dark mode:

```css
.oms-reset,
.oms-popover-content,
.oms-hover-content {
  --oms-destructive: 0 84.2% 60.2%;
  --oms-muted-foreground: 215.4 16.3% 46.9%;
}

.dark .oms-reset,
.oms-reset.dark,
.dark .oms-popover-content,
.dark .oms-hover-content {
  --oms-destructive: 0 62.8% 30.6%;
  --oms-muted-foreground: 215 20.2% 65.1%;
}

@media (prefers-color-scheme: dark) {
  .oms-reset,
  .oms-popover-content,
  .oms-hover-content {
    --oms-destructive: 0 62.8% 30.6%;
    --oms-muted-foreground: 215 20.2% 65.1%;
  }
}

.oms-star-btn .oms-muted {
  opacity: 0.4;
}

.oms-star-filled {
  color: rgb(234 179 8);
}
```

The high-contrast outlines and borders apply only when `forced-colors: active` matches. Leave them in place.

<a id="to-num"></a>

## `toNum` and the number fields

### What changed

`toNum` returns `undefined` for a boolean, for `Infinity` and `-Infinity`, and for the string `'Infinity'`. 0.5.0 turned `true` into `1`, `false` into `0` and `'Infinity'` into `Infinity`. A finite number or numeric string still converts: `toNum('42')` is `42`.

Every field the normalizers read through `toNum` follows: `created`, `released`, context length and prices. A response that sends `"created": true` or `"context_length": Infinity` now gives the unknown value instead of `1` or `Infinity`.

### Am I affected?

You are affected when your code calls `toNum` on values that can be booleans, or relies on `Infinity` coming back. Search for it:

```sh
grep -rn "toNum" src
```

If it prints nothing, no change is needed. In the library's test catalog no model sends a boolean or an infinite number, so no normalized value changes.

### What to do

1. Treat `undefined` as unknown. Do not read `toNum(true)` as `1`.
2. Update tests that pass a boolean or `Infinity` to `toNum`.

### Keep the old behaviour

Use this function in place of `toNum`:

<!-- snippet: to-num-keep -->

```ts
export function oldToNum(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return undefined
  const n = Number(v)
  return Number.isNaN(n) ? undefined : n
}
```

<a id="epoch-dates"></a>

## Epoch deprecation dates

### What changed

`isDeprecated`, and the row and tooltip that display a deprecation date, read a date that is a string of digits only. A string of 9 to 11 digits is epoch seconds. A string of 12 to 14 digits is epoch milliseconds. Any other string takes the path it took in 0.5.0.

`String(Date.UTC(2025, 0, 1) / 1000)` is `"1735689600"`. `isDeprecated("1735689600")` is `true` after 2025-01-01 00:00 UTC, and the row shows `2025-01-01`. 0.5.0 could not parse it, so it never counted as past and the row showed the digits.

The normalizers also keep a whole number of 9 to 14 digits in `shutdown_date`, `expiration_date`, `deprecation` and the `date` of `deprecation` and `model_spec.deprecation`. The number becomes its digit string, so `{ "deprecation": { "date": 1735689600 } }` gives `deprecation: { date: "1735689600" }`. Other numbers are skipped. The `deprecated_at` field still becomes an ISO string.

In the library's test catalog no model sends an epoch date in these fields, so nothing changes there.

### Am I affected?

You are affected when a provider sends a numeric deprecation date, or your code passes a digit-only string to `isDeprecated`. Search for it:

```sh
grep -rnE "isDeprecated|\.deprecation" src
```

If it prints nothing, only the badges and the `showDeprecated={false}` filter change, and only for models that send an epoch date.

### What to do

Nothing. A model with a past epoch date now gets the badge and leaves the list under `showDeprecated={false}`. To keep it listed, remove that prop.

### Keep the old behaviour

Pass this normalizer as the `normalizer` prop of `<ModelSelector>` or `useModels`. It drops a deprecation date that is a digit-only string:

<!-- snippet: epoch-dates-keep -->

```ts
import { defaultModelNormalizer } from 'open-model-selector/utils'
import type { AnyModel } from 'open-model-selector/utils'

export function normalizer(raw: Record<string, unknown>): AnyModel {
  const model = { ...defaultModelNormalizer(raw) }
  if (model.deprecation && /^\d+$/.test(model.deprecation.date)) delete model.deprecation
  return model
}
```

<a id="unknown-values"></a>

## Unknown context length, `created` and names

### What changed

Four inputs now give the unknown value:

- A `context_length` of `0`, a negative number or `Infinity` is unknown. `context_length` is `undefined`. Each of `context_length`, `context_window`, `max_context_length` and `model_spec.availableContextTokens` is skipped when it is not a positive finite number, so `{ "context_length": 0, "context_window": 8192 }` gives `8192`.
- A `created` of `Infinity` is unknown. `created` is `0`.
- A `name`, `display_name` or `model_spec.name` that holds only whitespace is skipped, as an empty one was. The order is `model_spec.name`, then `name`, then `display_name`, then the model ID.

In the library's test catalog as shipped with 0.5.0, 59 models sent a context length of `0` and had `context_length: 0`. They now have no `context_length`:

| Provider          | Models | Before              | After       |
| ----------------- | ------ | ------------------- | ----------- |
| Vercel AI Gateway | 51     | `context_length: 0` | `undefined` |
| Together AI       | 8      | `context_length: 0` | `undefined` |

### Am I affected?

You are affected when your code reads `context_length`, or compares it with `0`. Search for it:

```sh
grep -rnE "context_length" src
```

If it prints nothing, rows of these models lose the empty context line and nothing else changes.

### What to do

1. Treat a missing `context_length` as unknown. Do not test it with `=== 0`.
2. Update snapshot tests that contain `context_length: 0`.

### Keep the old behaviour

Pass this normalizer as the `normalizer` prop of `<ModelSelector>` or `useModels`. It puts `context_length: 0` back on a text model that reports a context of `0`:

<!-- snippet: unknown-values-keep -->

```ts
import { defaultModelNormalizer } from 'open-model-selector/utils'
import type { AnyModel } from 'open-model-selector/utils'

export function normalizer(raw: Record<string, unknown>): AnyModel {
  const model = defaultModelNormalizer(raw)
  const reportsZero = [raw.context_length, raw.context_window, raw.max_context_length].some(
    (v) => v === 0 || v === '0',
  )
  if (reportsZero && 'context_length' in model && model.context_length === undefined) {
    return { ...model, context_length: 0 }
  }
  return model
}
```

<a id="embedding-prices"></a>

## Embedding prices, free model ids and negative prices

### What changed

Three price readers changed. Each changes the output of `defaultModelNormalizer`.

- An embedding model whose `pricing` has `prompt` or `completion` (the OpenRouter shape) now gets `pricing.input` from `prompt` and `pricing.output` from `completion`. 0.5.0 left both `undefined` for this shape. `pricing.input` and `pricing.output` stay in USD per token.
- A `model_id` field that marks the model free (`acme/model:free`, `acme/model-free`) now keeps a `0` price of `pricing.input` and `pricing.output`, as the `id` field already did. 0.5.0 read only `id`.
- A negative `pricing.input` or `pricing.output` is unknown, so it no longer blocks the all-zero rule. A model with `input: "0"` and `output: "-1"` now has no price, where 0.5.0 gave it a `0` prompt price.

### Am I affected?

You are affected when you load embedding models that send `pricing.prompt`, or models that send `model_id` or a negative `input` or `output` next to a `0`. Run this in your project:

```sh
grep -rnE "pricing\.(input|output|prompt|completion)" src
```

If it prints nothing, nothing changes for your code.

### What to do

1. Treat `undefined` as an unknown price and `0` as free, as in [Prices for Vercel AI Gateway and Together AI](#prices).
2. Update snapshot tests that contain `pricing` for embedding models or for models whose price is `0` next to a negative one.

<a id="flux-image-to-video"></a>

## Flux image-to-video models

### What changed

`inferTypeFromId` returns `video` for a `flux` ID that contains `-to-video`, such as `flux-pro-image-to-video`, `flux-3-text-to-video` and `flux-3-first-last-frame-to-video`. In 0.5.0 these IDs returned `image`, because the `flux` entry of `MODEL_ID_TYPE_PATTERNS` matched before the video entry. Flux image IDs, such as `flux-1.1-pro`, `flux-dev` and `flux-pro-image-to-image`, still return `image`.

The default normalizer reads a model's `type` from the response first. The `type` a provider sends is unchanged, so the test catalog has no model that changes type. Only a model whose type comes from its ID changes.

### Am I affected?

You are affected when your code calls `inferTypeFromId` or reads `MODEL_ID_TYPE_PATTERNS` and passes it a flux ID with `-to-video` in it. Run this in your project:

```sh
grep -rnE 'inferTypeFromId|MODEL_ID_TYPE_PATTERNS' src
```

If it prints nothing, no code reads the ID patterns directly, and the change reaches your lists only for a provider that sends no `type` for a flux video model.

### What to do

Nothing for models that a provider types itself, such as Venice, Together AI and Vercel AI Gateway.

Where your code handles a flux ID as `image`, handle flux IDs with `-to-video` as `video` instead.

<a id="price-padding"></a>

## `formatPrice` no longer pads sub-cent prices

### What changed

`formatPrice` trims trailing zeros after the decimal point and keeps at least two decimals. 0.5.0 always printed six decimals for a price under $0.01 per million tokens, so a trailing zero showed. The input (a per-token price) and every other output (`—`, `Free`) are unchanged.

| Per-token input | 0.5.0       | Now         |
| --------------- | ----------- | ----------- |
| `7.5e-9`        | `$0.007500` | `$0.0075`   |
| `9.99e-9`       | `$0.009990` | `$0.00999`  |
| `1.25e-10`      | `$0.000125` | `$0.000125` |
| `5e-7`          | `$0.50`     | `$0.50`     |
| `3e-6`          | `$3.00`     | `$3.00`     |

Prices of $0.01 per million or more already had two decimals and are unchanged. A price under $0.0000005 per million rounds to `$0.00`, where 0.5.0 printed `$0.000000`. The tooltip uses `formatPrice`, so it shows the trimmed text.

### Am I affected?

You are affected when your code or tests compare `formatPrice` output with a six-decimal string. Run this in your project:

```sh
grep -rnE '\$0\.[0-9]{6}\b' src
```

If it prints nothing, nothing changes for you.

### What to do

Update the expected strings in tests and snapshots to the trimmed text, for example `$0.007500` to `$0.0075`. Parse the output with a pattern that accepts two to six decimals.

### Keep the old behaviour

Wrap `formatPrice` to pad the number back to six decimals under $0.01 and two decimals otherwise:

<!-- snippet: price-padding-keep -->

```ts
import { formatPrice } from 'open-model-selector/utils'

export function formatPricePadded(value: string | number | undefined | null): string {
  const text = formatPrice(value)
  const match = /^\$(\d+\.\d+)$/.exec(text)
  if (!match) return text
  const num = Number(match[1])
  return '$' + num.toFixed(num < 0.01 ? 6 : 2)
}
```

<a id="cmdk-peer"></a>

## `cmdk` is no longer a peer dependency

### What changed

The list, its search ranking and its keyboard handling are now part of `open-model-selector`. `cmdk` is removed from `peerDependencies`, and the package imports nothing from it. The peer dependencies are `@radix-ui/react-popover`, `react` and `react-dom`.

Search ranks rows with a copy of the scorer from `cmdk` 1.1.1, so a query matches the same rows and ranks them as in 0.5.0, except that equal scores keep the list's own order (favourites first, then the chosen sort).

### Am I affected?

Everyone who installed `cmdk` for this package. Run this in your project to see whether your own code uses `cmdk`:

```sh
grep -rnE "from ['\"]cmdk['\"]|require\(['\"]cmdk['\"]\)" src
```

If it prints nothing, only `open-model-selector` needed `cmdk`.

### What to do

If the search printed nothing, uninstall `cmdk`:

```sh
npm uninstall cmdk
```

With yarn, run `yarn remove cmdk`; with pnpm, run `pnpm remove cmdk`.

If the search printed lines, your app imports `cmdk` itself. Keep it installed. Your own `cmdk` components work as before, and the selector does not use them.

<a id="style-hooks"></a>

## Styling hooks moved to `data-oms-*`

### What changed

The library CSS now selects list elements by `data-oms-*` attributes. In 0.6.x every element that still existed kept its `cmdk-*` attribute, and rows and groups kept `data-value`, as deprecated aliases. 0.7.0 removes them; see [The `cmdk-*` and `data-value` aliases are gone](#aliases-removed). A few other attributes and elements `cmdk` rendered are gone; [Hooks and structure that no longer exist](#removed-hooks) lists them.

| 0.5.0 (removed in 0.7.0) | 0.6.0                      | Element                                      |
| ------------------------ | -------------------------- | -------------------------------------------- |
| `[cmdk-root]`            | `[data-oms-root]`          | Root inside the popover                      |
| `[cmdk-input]`           | `[data-oms-input]`         | Search input                                 |
| `[cmdk-list]`            | `[data-oms-list]`          | Scrolling listbox                            |
| `[cmdk-group]`           | `[data-oms-group]`         | Group wrapper                                |
| `[cmdk-group-heading]`   | `[data-oms-group-heading]` | Group heading (`Favorites`, `All Models`)    |
| `[cmdk-group-items]`     | `[data-oms-group-items]`   | The `role="group"` element holding the rows  |
| `[cmdk-separator]`       | `[data-oms-separator]`     | Separator below `Use System Default`         |
| `[cmdk-empty]`           | `[data-oms-empty]`         | `No model found.`                            |
| `[cmdk-item]`            | `[data-oms-item]`          | Row (`role="option"`)                        |
| `[data-value]`           | `[data-oms-value]`         | Row value: the model id, or `system_default` |

On a group, `data-value` held its heading text, `Favorites` or `All Models`, as in 0.5.0. `data-value` on groups has no `data-oms-*` equivalent; select a group's rows with `[data-oms-group-items][aria-label='Favorites']`.

`data-selected` (`"true"` or `"false"`) on rows keeps its name. Two hooks are new and have no alias: `[data-oms-spacer]` (see [Large lists render a window of rows](#windowed-list)) and the `data-oms-count` attribute on the list. The README's "Styling hooks" table lists the same hooks.

### Am I affected?

You are affected when your CSS, your scripts or your tests select by a `cmdk-*` attribute or by `data-value`. Run this in your project. Add your stylesheet and test folders after `src`:

```sh
grep -rnE "cmdk-|data-value" src
```

If it prints nothing, you are not affected.

### What to do

Replace each 0.5.0 attribute with its 0.6.0 name from the table. One attribute replaces one attribute, so the specificity of each selector stays the same:

```diff
-.oms-popover-content [cmdk-item][data-selected='true'] {
+.oms-popover-content [data-oms-item][data-selected='true'] {
   background: hsl(var(--oms-accent) / 0.6);
 }
```

In tests, prefer roles and names, such as `getByRole('option', { name: /^GPT-4o/ })` and `getByRole('combobox', { name: 'Search models' })`, over attributes.

<a id="removed-hooks"></a>

## Hooks and structure that no longer exist

### What changed

These parts of the 0.5.0 DOM came from `cmdk` and have no replacement attribute. Nothing emulates them.

| 0.5.0                                                                                      | Use instead                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[cmdk-list-sizer]`, the wrapper `div` between the list and its groups                     | The groups are direct children of `[data-oms-list]`. Select `[data-oms-group]` directly.                                                                                                                              |
| `[cmdk-label]`, the hidden `<label>` that named the search input through `aria-labelledby` | The input has `aria-label="Search models"`. Find it with `getByRole('combobox', { name: 'Search models' })` or `[data-oms-input]`.                                                                                    |
| `[cmdk-loading]`                                                                           | 0.5.0 never rendered it. The loading state is `.oms-loading-state` (`role="status"`), inside the list.                                                                                                                |
| `--cmdk-list-height`, the content height `cmdk` set on the list with a `ResizeObserver`    | Nothing sets it. Size the list with `max-height` on `.oms-popover-content [data-oms-list]` (300px by default). To read the content height from script, read the list's `scrollHeight`.                                |
| `aria-activedescendant` on `[cmdk-list]`, a copy of the one on the input                   | The search input (`[data-oms-input]`) names the active row with `aria-activedescendant`. Read it there.                                                                                                               |
| A hidden Favorites group while a search matches no favourite                               | The Favorites group is not rendered at all then. `All Models` still stays in the DOM with `hidden` when nothing in it matches, as in 0.5.0.                                                                           |
| `tabindex="-1"` on `[cmdk-root]`                                                           | The root is not focusable. Focus stays on the search input while the popover is open.                                                                                                                                 |
| The `id` `cmdk` gave the search input                                                      | The input has no `id`. Find it with `getByRole('combobox', { name: 'Search models' })` or `[data-oms-input]`.                                                                                                         |
| A hidden `Use System Default` group while a search excludes that row                       | The group is not rendered at all then.                                                                                                                                                                                |
| A row `data-value` with leading or trailing spaces trimmed                                 | `data-value` and `data-oms-value` hold the model id exactly as the model has it. This differs from 0.5.0 only for ids that start or end with whitespace.                                                              |
| Rows as the only children of `[cmdk-group-items]`                                          | Above 100 matching rows, `[data-oms-spacer]` elements (`role="presentation"`, `aria-hidden`) sit between rows inside `[data-oms-group-items]`. Use `[data-oms-item][aria-posinset='1']` for the first row of a group. |

The group wrapper keeps its 0.5.0 shape: a `role="presentation"` element (`[data-oms-group]`) that holds the heading and the `role="group"` rows wrapper. Selectors that depend on `cmdk`'s nesting, such as `[cmdk-list] > [cmdk-list-sizer] > [cmdk-group]`, no longer match. Target the `data-oms-*` hooks directly.

### Am I affected?

You are affected when your CSS, scripts or tests use one of the names or attributes in the table, a child combinator through the list's wrapper, or a structural pseudo-class on rows. Run this in your project. Add your stylesheet and test folders after `src`:

```sh
grep -rnE "cmdk-list-sizer|cmdk-label|cmdk-loading|--cmdk-list-height|(cmdk|oms)-item\][^{,]*:(first|last|nth)-" src
```

If it prints nothing, your CSS and selectors are not affected. Snapshots are affected whatever this prints: every snapshot of an open list changes, at any list size. Rows and groups carry new `data-oms-*` attributes and `aria-posinset` and `aria-setsize`, the sizer is gone, and option ids have the form `<listId>-o<N>` instead of `cmdk`'s per-item `useId` value.

### What to do

Re-record every screenshot and DOM snapshot of an open list. Then rewrite each selector match with the "Use instead" column. Select the element you style by its own `data-oms-*` hook rather than by its place under the list:

```diff
-.oms-popover-content [cmdk-list] > [cmdk-list-sizer] > [cmdk-group] {
+.oms-popover-content [data-oms-group] {
   margin-bottom: 4px;
 }
-.oms-popover-content [cmdk-item]:first-child {
+.oms-popover-content [data-oms-item][aria-posinset='1'] {
   border-top: none;
 }
```

<a id="windowed-list"></a>

## Large lists render a window of rows

### What changed

When more than 100 rows match (counting `Use System Default` when it shows), the list renders only the rows in and near its visible area. The active row and the row whose star has focus also stay mounted. `[data-oms-spacer]` elements stand in for the other rows, so the scrollbar keeps its full length. Row heights are measured as rows render.

At 100 matching rows or fewer, every row renders, as in 0.5.0. Every row also renders when the list measures 0 px high, which is the case in jsdom and under `display: none`. Tests that run in jsdom see every row.

The listbox carries `data-oms-count`: the number of matching model rows, mounted or not, not counting `Use System Default`. Every option carries `aria-setsize` and `aria-posinset`, counted per group.

### Am I affected?

You are affected when tests in a real browser (Playwright, Cypress, a Storybook test runner, Vitest browser mode) load 100 or more models when `Use System Default` shows, or more than 100 without it, and then find a row by its text or count the rows. Run this in your project. Add your browser test folders, such as `e2e`, after `src`:

```sh
grep -rnE "role=['\"]?option|ByRole\(['\"]option|cmdk-item|data-oms-item" src
```

Check each match in a browser test that loads 100 or more models when `Use System Default` shows, or more than 100 without it. jsdom tests are not affected.

Users who search the page with the browser's find command find only the mounted rows of a long list. The search field finds every row.

### What to do

1. To find a row by its text, type into the search field first, so that 100 rows or fewer match. Or scroll the list until the row renders.

   <!-- snippet: windowed-list-pick -->

   ```tsx
   import { screen } from '@testing-library/react'
   import userEvent from '@testing-library/user-event'

   export async function pickModel(name: string): Promise<void> {
     const user = userEvent.setup()
     await user.type(screen.getByRole('combobox', { name: 'Search models' }), name)
     await user.click(await screen.findByRole('option', { name: (n) => n.startsWith(name) }))
   }
   ```

2. To count the matching rows, read `data-oms-count` from the listbox instead of counting `[role=option]`, `[data-oms-item]` or `[cmdk-item]` elements:

   <!-- snippet: windowed-list-count -->

   ```ts
   export function matchCount(root: ParentNode = document): number {
     const list = root.querySelector('[data-oms-list]')
     return Number(list?.getAttribute('data-oms-count') ?? 0)
   }
   ```

   The search announcer (`role="status"`) reads `N models found` 300 ms after the search changes, while the search is not empty. Its count includes `Use System Default` when that row matches, so it can be one more than `data-oms-count`.

3. Re-record screenshots and DOM snapshots of an open list. Lists of 100 matching rows or fewer change too (see [Hooks and structure that no longer exist](#removed-hooks)); a longer list also shows only the mounted rows and the spacers.

<a id="star-labels"></a>

## Star buttons name their model

### What changed

Each row's star button now names its model, so the stars have distinct names. VoiceOver with Safari does not read that name when the star has focus: the button sits inside its `role="option"` row, and ARIA treats an option's children as presentational. `<name>` is the row's display name, `model.name`.

| Row               | 0.5.x                   | 0.6.0                          |
| ----------------- | ----------------------- | ------------------------------ |
| Not a favourite   | `Add to favorites`      | `Add <name> to favorites`      |
| Favourite         | `Remove from favorites` | `Remove <name> from favorites` |
| Example: `GPT-4o` | `Add to favorites`      | `Add GPT-4o to favorites`      |

The button, its `aria-label` and its place in the row are otherwise unchanged.

### Am I affected?

You are affected when tests or automation (Testing Library, Playwright, Cypress, screen-reader scripts) find a star by its exact name. Run this in your project. Add your browser test folders, such as `e2e`, after `src`:

```sh
grep -rnE "Add to favorites|Remove from favorites" src
```

Every match that finds a star button is affected. If you find none, you are not affected.

### What to do

Find the star by the model's name, or match both releases' names with these patterns:

<!-- snippet: star-labels -->

```ts
/** A star that adds its model to Favorites, in 0.5.x (`Add to favorites`) and 0.6.0 (`Add GPT-4o to favorites`). */
export const ADD_STAR = /^Add (.+ )?to favorites$/
/** A star that removes its model from Favorites, in 0.5.x and 0.6.0. */
export const REMOVE_STAR = /^Remove (.+ )?from favorites$/
/** The 0.6.0 name of the star of the model named `name`. */
export const starName = (name: string, favorite: boolean): string =>
  favorite ? `Remove ${name} from favorites` : `Add ${name} to favorites`
```

Use them as the `name` of a role query, for example `getByRole('button', { name: starName('GPT-4o', false) })`, or `within(option).getByRole('button', { name: ADD_STAR })` inside one row.

<a id="current-option"></a>

## The current model's option says "current"

### What changed

The option of the current `value` now has visually hidden text after its name: `, current`, or `, current,` when the row shows a second line (provider, context length, price). With `value` set to `system_default`, the name of the `Use System Default` option starts with `Use System Default` and contains `current`. In 0.6.x browsers and Playwright computed `Use System Default , current`, with a space before the comma; from 0.7.0 they compute `Use System Default, current`, as jsdom does, because the comma moved to the end of the name ([#option-names](#option-names)). The word `current` sits in a `<span class="oms-sr-only">`, so it is part of the option's text and accessible name, and sighted users see no change.

`aria-selected` still marks the active row, the one Enter selects, not the current value. Only the one row of the current value has the text.

A model option's accessible name also no longer includes its star button's label. Each model option is named by its name, badges and details line through `aria-labelledby`. In 0.5.x a browser computed every model option's name from all of its content, so each one ended in `Add to favorites` or `Remove from favorites`, for example `GPT-4o openai 128K Add to favorites`. jsdom left the star out in both releases. The `Use System Default` option has no star and is still named by its content.

### Am I affected?

You are affected when a test finds the option of the current `value` by its exact accessible name or its exact text, or snapshots the open list with `value` set. Browser tests (Playwright, Cypress, Vitest browser mode) are also affected when they match a model option's name including `favorites`, or snapshot the accessibility tree of the open list. The most common case is `getByRole('option', { name: 'Use System Default' })` in a test that renders `value="system_default"`. Run this in your project:

```sh
grep -rnE "ByRole\(['\"]option['\"], *\{ *name: *['\"]" src
```

Check each match in a test that sets `value` to the row it finds. If you find none, you are not affected.

### What to do

Match the start of the name instead of the whole name:

<!-- snippet: current-option-name -->

```tsx
import { screen } from '@testing-library/react'

export const systemOption = (): HTMLElement =>
  screen.getByRole('option', { name: /^Use System Default/ })
```

Re-record snapshots of an open list that has `value` set.

<a id="open-on-value"></a>

## The list opens on the current model

### What changed

Opening the popover now makes the row of the current `value` active and scrolls it into view: the search input's `aria-activedescendant` names it and it has `aria-selected="true"`. This holds in a long list too, where that row is mounted wherever it is. In 0.5.x the first row (`Use System Default`, or the first favourite) was active on every open. Right after opening with a `value`:

- Enter selects the current model again: the popover closes and `onChange` fires with the same id.
- ArrowDown moves to the row after the current model, and ArrowUp to the row before it.

The first row is active on open when there is no `value`, and while the `value` row is not in the list: a model outside `type`, or a list that is still loading when the popover opens. Typing a search still makes the top result active, and clearing the search makes the first row active.

In 0.7.0 the list lands on the current model even when it opens before the models arrive. Until the user moves the highlight (an arrow key, `Home`, `End`, `Ctrl+N`/`J`/`P`/`K`, the pointer over another row, or typing a search), the `value` row becomes active and scrolls into view as soon as it is in the list. A `value` the host changes while the popover is open re-targets the highlight the same way. Once the user has moved, neither the models arriving nor a new `value` moves the highlight. In 0.6.x a popover opened while loading kept the first row active and never scrolled to the current model.

### Am I affected?

You are affected when a test renders the selector with `value` set, opens it and then presses ArrowDown, ArrowUp, Enter or a Ctrl+N/J/P/K key before typing, or checks which row is active right after opening. From 0.7.0 that includes a test that opens the popover before its models arrive, or changes `value` while the popover is open, and then checks the active row. Run this in your project. Add your browser test folders after `src`:

```sh
grep -rnE "ArrowDown|ArrowUp|\{Enter\}|'Enter'|\"Enter\"" src
```

Check each match in a test that passes `value`. Keyboard users who pressed ArrowDown a set number of times from the top now start at their current model; tell them in your release notes if your app documents the keys.

### What to do

In each affected test, press Home after opening to start from the first row, as in 0.5.x:

<!-- snippet: open-on-value-home -->

```tsx
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

export async function openAtFirstRow(): Promise<void> {
  const user = userEvent.setup()
  await user.click(screen.getByRole('combobox'))
  await user.keyboard('{Home}')
}
```

Or count the keys from the current model's row instead of from the first row. There is no prop that restores the 0.5.x start row.

In a test that opens the popover before its models arrive, wait for the models, then press Home or count the keys from the current model's row as above.

<a id="aliases-removed"></a>

## The `cmdk-*` and `data-value` aliases are gone

### What changed

0.7.0 removes the deprecated aliases that 0.6.x kept next to the `data-oms-*` hooks. No element carries a `cmdk-*` attribute or `data-value` any more, and there is no replacement flag. Each old selector has one new selector:

| 0.6.x alias (removed)  | 0.7.0                      | Element                                      |
| ---------------------- | -------------------------- | -------------------------------------------- |
| `[cmdk-root]`          | `[data-oms-root]`          | Root inside the popover                      |
| `[cmdk-input]`         | `[data-oms-input]`         | Search input                                 |
| `[cmdk-list]`          | `[data-oms-list]`          | Scrolling listbox                            |
| `[cmdk-group]`         | `[data-oms-group]`         | Group wrapper                                |
| `[cmdk-group-heading]` | `[data-oms-group-heading]` | Group heading (`Favorites`, `All Models`)    |
| `[cmdk-group-items]`   | `[data-oms-group-items]`   | The `role="group"` element holding the rows  |
| `[cmdk-separator]`     | `[data-oms-separator]`     | Separator below `Use System Default`         |
| `[cmdk-empty]`         | `[data-oms-empty]`         | `No model found.`                            |
| `[cmdk-item]`          | `[data-oms-item]`          | Row (`role="option"`)                        |
| `[data-value]`         | `[data-oms-value]`         | Row value: the model id, or `system_default` |

`data-value` on a group, which held its heading text, has no replacement. Select a group's rows with `[data-oms-group-items][aria-label='Favorites']`.

### Am I affected?

You are affected when your CSS, your scripts or your tests select by a `cmdk-*` attribute or by `data-value`. Run this in your project. Add your stylesheet and test folders after `src`:

```sh
grep -rnE "cmdk-|data-value|dataset\.value" src
```

If it prints nothing, you are not affected.

### What to do

Replace each alias with its 0.7.0 name from the table. One attribute replaces one attribute, so the specificity of each selector stays the same:

```diff
-.oms-popover-content [cmdk-item][data-selected='true'] {
+.oms-popover-content [data-oms-item][data-selected='true'] {
   background: hsl(var(--oms-accent) / 0.6);
 }
```

In script, read a row's value with `getAttribute('data-oms-value')` or `dataset.omsValue` instead of `dataset.value`. In tests, prefer roles and names, such as `getByRole('option', { name: /^GPT-4o/ })`, over attributes.

<a id="data-disabled"></a>

## `data-disabled` is gone

### What changed

Rows carried `data-disabled="false"` in 0.6.x. No row was ever disabled, so the attribute was always `false` and the library CSS rules that matched `[data-disabled='true']` never applied. 0.7.0 removes the attribute and those two rules. `aria-disabled="false"` stays on every row.

### Am I affected?

You are affected when your CSS or tests select `[data-disabled]` on a row. Run this in your project. Add your stylesheet and test folders after `src`:

```sh
grep -rnE "data-disabled|dataset\.disabled" src
```

If it prints nothing, you are not affected.

### What to do

Delete the selectors or assertions. A rule for `[data-disabled='true']` never matched a row, so deleting it changes nothing. A test that expects `data-disabled="false"` fails on `null`; delete the assertion, or assert `aria-disabled` instead.

<a id="tab-stop"></a>

## One Tab stop in the list

### What changed

In 0.6.x every row's star button was a Tab stop, and Tab from the search input or the toolbar went to the first star in DOM order. In a list of more than 100 matching rows, that star belongs to a row mounted above the visible area, so the list jumped up by about nine rows, or to the top.

In 0.7.0 the list is one Tab stop:

- Only the star of the highlighted row (the active option, which `aria-activedescendant` names) has `tabindex="0"`. Every other star has `tabindex="-1"`.
- Tab from the toolbar focuses that star, and the list scrolls its row fully into view, also in a long list. The scroll comes with keyboard focus (Tab or Shift+Tab) only: the focus a click or a tap puts on a star does not scroll the list. Starring a model can still scroll it: when the selector keeps its own favourites (no `onToggleFavorite`), the row moves between All Models and Favorites, focus follows its star, and the list scrolls to the row's new place. Chromium and Firefox did this in 0.6.x too.
- A click on a star puts focus on the star in WebKit as well. In 0.6.x a star click in WebKit left focus off the star, so the list did not follow the moved row there. Shift+Tab out of the list and Tab back in returns to the same star.
- When `Use System Default` is highlighted, no star is a Tab stop, so Tab skips the list.
- Hovering a row highlights it, as in 0.6.x, so after a hover Tab goes to the star of the row under the pointer.
- After a mouse-wheel scroll with no hover, the highlight stays where it was, so Tab scrolls the list back to the highlighted row.

A navigation key pressed on a focused star (`↑`, `↓`, `Home`, `End`, `Alt` or `Meta` with an arrow, `Ctrl+N`, `Ctrl+J`, `Ctrl+P`, `Ctrl+K`) moves focus back to the search input and moves the highlight from there. In 0.6.x focus stayed on the star. `Enter` and `Space` on a star still toggle the favourite, and focus follows the star when its row moves between Favorites and All Models.

### Am I affected?

You are affected when tests or automation press Tab to reach a star, tab from one star to the next, expect focus to stay on a star after an arrow key, or check focus or scroll position after a star click in WebKit. Run this in your project. Add your browser test folders, such as `e2e`, after `src`:

```sh
grep -rnE "\.tab\(|Tab['\"}]|oms-star-btn|to favorites|from favorites" src
```

Check each match that moves focus onto a star, between stars, or away from a star with a key. Keyboard users reach another row's star by moving the highlight to that row first.

### What to do

1. To reach a row's star with the keyboard, highlight the row first, then press Tab from the search input until focus is in the list:

   <!-- snippet: tab-stop-star -->

   ```tsx
   import { screen } from '@testing-library/react'
   import userEvent from '@testing-library/user-event'

   /**
    * With the popover open, highlights the option named `name` with ArrowDown,
    * then tabs to its star.
    */
   export async function focusStar(name: string): Promise<Element | null> {
     const user = userEvent.setup()
     const input = screen.getByRole('combobox', { name: 'Search models' })
     const option = await screen.findByRole('option', { name: (n) => n.startsWith(name) })
     const id = option.id
     await user.click(input)
     await user.keyboard('{Home}')
     for (let i = 0; i < 500 && input.getAttribute('aria-activedescendant') !== id; i++) {
       await user.keyboard('{ArrowDown}')
     }
     // A long list renders a window of rows: re-query the highlighted option.
     const active = document.getElementById(input.getAttribute('aria-activedescendant') ?? '')
     for (let i = 0; i < 5 && !active?.contains(document.activeElement); i++) await user.tab()
     return document.activeElement
   }
   ```

2. Replace a Tab from one star to the next with `↓` and Tab: `↓` returns focus to the search input and highlights the next row, and Tab past the toolbar reaches that row's star.
3. Where a test expects focus to stay on a star after an arrow key, `Home`, `End` or `Ctrl+N`/`J`/`P`/`K`, expect focus on the search input instead, and read the highlighted row from its `aria-activedescendant`.
4. Where a WebKit test clicks a star, expect focus on the star. Where the selector keeps its own favourites, expect the list to scroll to the row's new place.

<a id="filter-menu"></a>

## The type filter menu uses arrow keys; Escape closes only the menu

### What changed

The type filter chip and its menu follow the WAI-ARIA menu button pattern:

- Enter, Space or a click on the chip opens the menu and focuses the checked item, or the first item when none is checked. `↓` on the chip does the same, and `↑` opens the menu on the last item. In 0.6.x focus stayed on the chip and the arrow keys did nothing.
- In the menu, `↓` and `↑` move between the items and wrap at the ends, and `Home` and `End` go to the first and last item.
- The items are one Tab stop: only the focused item has `tabindex="0"`, the others have `tabindex="-1"`. In 0.6.x every item was its own Tab stop.
- Tab or Shift+Tab from the menu closes it. Tab moves on past the menu, and Shift+Tab returns to the chip.
- Escape with the menu open closes only the menu and focuses the chip. The popover stays open, and a second Escape closes it. In 0.6.x one Escape closed the menu and the popover together.
- Enter on an item applies that filter, closes the menu and focuses the chip, as in 0.6.x.
- The chip has `aria-controls`, which names the menu's `id`.

### Am I affected?

You are affected when tests or automation open the filter menu with the keyboard, tab between its items, press Escape in it, or expect focus to stay on the chip after it opens. Run this in your project. Add your browser test folders, such as `e2e`, after `src`:

```sh
grep -rnE "menuitemradio|Filter:|oms-typefilter" src
```

Check each match that presses a key or expects focus on the chip or on an item.

### What to do

1. Where a test opens the menu and then focuses an item, or tabs to it, press `↓` or `↑` from the opened menu instead. Focus is already on the checked item after the menu opens.
2. Where a test expects focus on the chip after the menu opens, expect focus on the checked item instead.
3. Where a test presses Escape in the menu and expects the popover to close, expect only the menu to close and focus on the chip. Press Escape a second time to close the popover.

<a id="keyboard-tooltip"></a>

## The highlighted row shows its details while you use the keyboard

### What changed

- After a navigation key (`↑`, `↓`, `Home`, `End`, `Ctrl+N`/`J`/`P`/`K`, in the search input or on a focused star) or a change to the search, the highlighted row's tooltip shows once nothing moves for 500 ms. After a navigation key the 500 ms start when the key is released, so a key held on its own shows none, also when its first repeat comes late. Releasing another key during the hold starts the 500 ms too. If no release reaches the page, as with some input tools, the tooltip shows 2.5 s after the key. In 0.6.x tooltips opened on pointer hover only.
- Each such key or search change hides the tooltip at once, except on the row the pointer rests on, and restarts the 500 ms. That row's tooltip stays for the usual hover hide delay. Typing or arrowing with less than 500 ms between keys therefore never shows one between keystrokes. A held character key or Backspace in the search still shows one when its first repeat comes later than 500 ms, until that repeat. Opening the popover, with or without a `value`, shows none until a key.
- While the tooltip shows for the keyboard, the highlighted option (the element the search input's `aria-activedescendant` names) has `aria-describedby` naming the tooltip's `id`. The tooltip keeps `role="tooltip"`, so the option's accessible description is the tooltip's text without its title: its prices, limits and description, each part separated ([#option-names](#option-names)). Whether a screen reader announces a description that appears after the pause depends on the reader; VoiceOver with Safari does not, either after the pause or with VO+Shift+H. A tooltip opened by hover is linked from its trigger only, as in 0.6.x.
- A pointer move or a wheel anywhere in the popover hands the list back to the pointer: the keyboard tooltip hides, and hover works as in 0.6.x, after 200 ms. A hover tooltip the pointer still rests on stays. A hover tooltip that a key hid does not come back until the pointer enters a row again.
- The keyboard tooltip also hides, and a pending one is cancelled, when focus leaves the search input: Tab to the sort button, the filter chip or a star, for example. A sort or a type filter from there shows none. An arrow key on a focused star returns focus to the input, so the tooltip shows again after the pause.
- One tooltip shows at a time. A tooltip shown for the keyboard hides a hover tooltip on another row, and no hover tooltip opens while it shows until the pointer moves; after the move, a row's tooltip opens when the pointer next enters it.
- One Escape closes the popover and the tooltip together. The list scrolling for any other reason than the key itself hides the tooltip, as it hides a hover tooltip.

### Am I affected?

You are affected when tests or automation press list keys or type in the search and then wait 500 ms or more (real or fake timers), count `role="tooltip"` elements, or read `aria-describedby` on the options. Keyboard users see the details on a pause; there is nothing to change for them. Run this in your project. Add your browser test folders, such as `e2e`, after `src`:

```sh
grep -rnE "tooltip|oms-hover-content|aria-describedby|advanceTimers|useFakeTimers" src
```

Check each match in a test that also opens the selector and presses a key or types in its search.

### What to do

1. Where a test expects no tooltip after keys or typing, check before 500 ms pass after the last one, or expect exactly one tooltip, for the highlighted row. Send `keyup` after `keydown`, as `userEvent.keyboard` does: after `fireEvent.keyDown` alone the tooltip shows after 2.5 s. With raw `dispatchEvent` calls, send the `keyup` in a later task than the `keydown`.
2. Where a test reads `aria-describedby` on an option, expect it on the highlighted option while its tooltip shows after a key, and on no option otherwise. Read it while focus is on the search input.
3. Where a test hovers a row after pressing keys, send a pointer move first, as a real pointer does. `userEvent.hover` does; `fireEvent.pointerEnter` or `fireEvent.mouseEnter` alone does not, and the keyboard's tooltip then stays while the hover one does not open.
4. Where a test counts tooltips after hovering one row and then pressing keys, expect one: the highlighted row's.

<a id="row-compare"></a>

## `Map`, `Set`, `Date` and class-instance fields update the row

### What changed

- A top-level `Map`, `Set`, `Date` or class-instance field on a model now compares by reference when the list decides whether to re-render a row. In 0.6.x such a field was serialised, so a changed `Map` or `Set` looked equal and the row kept stale data.
- A new `Date` with the same time now re-renders the row, because it is a new instance.
- Plain objects, null-prototype objects and arrays still compare by value.

### Am I affected?

You are affected when a custom normalizer or a hand-built model puts a `Map`, `Set`, `Date` or class instance in a model field. The built-in normalizers return plain values, so their output is not affected.

### What to do

1. Use plain values in model fields: strings, numbers, plain objects and arrays.
2. Where you keep such a field, replace its instance, not a mutation of it, to update a row.
3. Do not nest them in an array or plain object: a nested `Map`, `Set`, `Date` or class instance still does not update the row.

<a id="option-names"></a>

## Option names separate each detail

### What changed

- Each part of a model option's accessible name now ends with a visually hidden comma when another part follows: the model name, the type badge, the deprecation state, `current`, the provider, the context length, price or duration, and each capability. Chromium computes `Rich Model, current, anthropic, 200k, Vision, Code`, where 0.6.x computed `Rich Model , current, anthropic • 200k Vision Code`. A deprecated model reads `Deprecated Model, Deprecated, acme, 32k`. A row with only a name keeps its name, for example `Bare Model`.
- The `•` between the provider and the next detail is hidden from screen readers.
- The type badge reads in its displayed case in Chromium's accessibility tree, for example `Flux Pro, IMAGE, bfl, $0.04`; other browsers were not checked natively. jsdom reads `image`.
- jsdom computes the same names, with a space after each comma. In 0.6.x jsdom ran the details together, for example `Rich Model, current, anthropic200kVisionCode`.
- `Use System Default` reads `Use System Default, current` when it is the current value, in browsers and jsdom alike.
- The keyboard tooltip's text, which is the highlighted option's accessible description, separates each pill, badge, label and value pair and section the same way, and leaves out the model name. The tooltip's title, which shows the model name, is now `aria-hidden`, so `getByRole('heading')` no longer finds it. Chromium computes `Vision, Code, 200k Context, anthropic, Input: $2.50 / 1M, Output: $10.00 / 1M`. jsdom loads no stylesheet, so there the description ends with a comma.
- Each comma is an element inside the part it follows, drawn at zero size, so sighted users see no change. A part's `textContent` therefore ends with the comma: the name part holds `Rich Model,`, and the type badge holds `image,`. The classes on these parts (`.oms-item-name-text`, `.oms-badge-type`, `.oms-sep`) are internal and can change in any release: do not select by them.

### Am I affected?

You are affected when a test or automation matches an option's whole accessible name, whole text or accessible description, reads the text of a part of a row or tooltip (`textContent`, or Playwright's `toHaveText` and `getByText(name, { exact: true })` on the name element), finds the tooltip's title by its heading role, or snapshots the open list or its accessibility tree. Run this in your project. Add your browser test folders, such as `e2e`, after `src`:

```sh
grep -rnE "ByRole\(['\"]option['\"]|AccessibleName|AccessibleDescription|ariaSnapshot|toHaveText|exact: true|ByRole\(['\"]heading['\"]|oms-item-name-text|oms-badge-type" src
```

Check each match that compares a whole name, description or text. If you find none, you are not affected.

### What to do

1. Match an option by the start of its name, the model name, instead of the whole name.
2. Identify an option by its model id, in `data-oms-value`, and read the model's name from your own model data instead of the row's text.
3. Find the tooltip's title by its text inside `getByRole('tooltip')`, not by its heading role.
4. Re-record snapshots of the open list and of its accessibility tree.

<!-- snippet: option-names-match -->

```tsx
import { screen, within } from '@testing-library/react'
import type { AnyModel } from 'open-model-selector'

/** The option whose name starts with the model name. */
export const richOption = (): HTMLElement => screen.getByRole('option', { name: /^Rich Model\b/ })

/** The model an option shows. */
export const modelOf = (option: HTMLElement, models: AnyModel[]): AnyModel | undefined =>
  models.find((model) => model.id === option.getAttribute('data-oms-value'))

/** The title of the tooltip that shows. */
export const tooltipTitle = (name: string): HTMLElement =>
  within(screen.getByRole('tooltip')).getByText(name)
```
