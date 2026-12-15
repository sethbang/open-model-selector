# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
This project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.7.0] — 2026-12-15

### Removed

- **Breaking (styling): the `cmdk-*` attributes and `data-value`.** The deprecated aliases 0.6.0 kept next to the `data-oms-*` hooks are gone from every element, so a selector or test that uses `[cmdk-item]`, `[data-value]` and the rest must move to the `data-oms-*` names. See [MIGRATION.md](MIGRATION.md#aliases-removed).
- **Breaking (styling): `data-disabled` on rows.** The attribute was always `false` and the two CSS rules for `[data-disabled='true']` never applied. See [MIGRATION.md](MIGRATION.md#data-disabled).

### Changed

- **Breaking (keyboard): one Tab stop in the list.** Only the highlighted row's star is in the Tab order, so Tab from the search input or the toolbar lands on it and scrolls its row into view. The focus a click or a tap puts on a star does not scroll the list; a list that keeps its own favourites still scrolls to the starred row's new place, because focus follows the star. A star click in WebKit now focuses the star, as in Chromium and Firefox, so the list follows the row there too. In 0.6.x Tab went to the first mounted star, which in a long list made the view jump. With `Use System Default` highlighted, Tab skips the list. An arrow key, `Home`, `End` or `Ctrl+N`/`J`/`P`/`K` on a focused star returns focus to the search input and moves the highlight from there. See [MIGRATION.md](MIGRATION.md#tab-stop).
- **Breaking (accessibility): every part of an option's name is spoken separately.** A visually hidden comma now ends each part of a model option's accessible name that another part follows (name, type badge, deprecation state, `current`, provider, context length or price, each capability), and the `•` is hidden from screen readers: Chromium reads `Rich Model, current, anthropic, 200k, Vision, Code` where 0.6.x read `Rich Model , current, anthropic • 200k Vision Code`, and jsdom computes the same names instead of running the details together. The keyboard tooltip's text, the highlighted option's description, is separated the same way and no longer repeats the model name. Sighted users see no change; a part's `textContent` now ends with the comma. See [MIGRATION.md](MIGRATION.md#option-names).
- **Breaking (keyboard): the type filter works as a menu.** Opening the filter menu focuses the checked item, `↑`, `↓`, `Home` and `End` move between the items, and the items are one Tab stop. Escape with the menu open closes only the menu and returns focus to the chip; a second Escape closes the popover. In 0.6.x focus stayed on the chip, the arrow keys did nothing, every item was a Tab stop and one Escape closed the popover. See [MIGRATION.md](MIGRATION.md#filter-menu).

### Fixed

- **Breaking (keyboard): the list lands on the current model when the models arrive after opening.** Opened before the models load, the list now makes the `value` row active and scrolls it into view when it arrives, instead of keeping `Use System Default` active at the top. A `value` the host changes while the popover is open re-targets the highlight the same way. Both apply only until the user moves the highlight (a navigation key, the pointer or a search). See [MIGRATION.md](MIGRATION.md#open-on-value).
- **A top-level `Map`, `Set`, `Date` or class-instance model field now counts as changed.** The row comparator serialised every object field, so such a field compared equal after it changed and the row showed stale data. Plain objects and arrays still compare by value; every other object compares by reference, so replace the field's instance to update a row. Nested inside an array or plain object, they still do not update the row. See [MIGRATION.md](MIGRATION.md#row-compare).

### Added

- **Stability promise for 1.0.** The README has a new Stability section, marked as taking effect at 1.0.0. It freezes every export, prop, type, `onChange` argument, normalized model field, `data-oms-*` hook, `data-selected`, `--oms-*` variable, the `.oms-*` classes the docs teach, keyboard behaviour and accessible names. It excludes which provider or type an id resolves to (`PROVIDER_FAMILIES`, `MODEL_ID_TYPE_PATTERNS` and `TYPE_ALIASES` can change in patches), every unlisted `.oms-*` class, and how the highlighted row's details reach assistive technology. It states the type-growth rule: a minor can add a `ModelType` member, so give switches over it a default branch.
- **Keyboard users see the highlighted row's details.** After an arrow key, `Home`, `End`, `Ctrl+N`/`J`/`P`/`K` or a search change, the highlighted row's tooltip (prices, limits, description) shows once nothing moves for 500 ms, counted from the release of a navigation key, so an arrow key held on its own shows none. While it shows, the highlighted option's `aria-describedby` names it. Whether a screen reader reads it depends on the reader; VoiceOver with Safari does not. The next key hides it at once, and so does moving focus out of the search input. A pointer move or a wheel in the popover hands the list back to the pointer, only one tooltip shows at a time, and one Escape closes the popover and the tooltip together. In 0.6.x tooltips opened on hover only. See [MIGRATION.md](MIGRATION.md#keyboard-tooltip).

### Known limitations

- **VoiceOver with Safari does not read two things:** the star button's name when the star has focus, and the keyboard tooltip's details. Both are planned to be fixed before 1.0.

## [0.6.1] — 2026-12-12

### Fixed

- **A row updates when a refetch changes any field it shows.** A row and its tooltip now update when a refetch changes any field of their model, such as capabilities or constraints, not only prices.
- **A `system_default` model id no longer traps the list.** A model whose id is `system_default` no longer sends the keyboard or the pointer back to the Use System Default row.

### Performance

- **Less work while a long list scrolls.** Each row's height-estimate kind is computed once per model object instead of on every re-estimate of the list's row offsets.

## [0.6.0] — 2026-12-12

### Fixed

- **A non-JSON response body gives a fixed error.** A 200 response whose body is not JSON now sets `error.message` to `Invalid response: the body is not JSON` instead of the browser's parse error, which could quote the start of the body. The original error is logged with `console.warn` in development only.
- **`toNum` rejects booleans and non-finite values.** `toNum(true)` and `toNum('Infinity')` return `undefined` instead of `1` and `Infinity`. See [MIGRATION.md](MIGRATION.md#to-num).
- **Epoch deprecation dates are read.** `isDeprecated` and `formatDeprecationDate` accept a digit-only string of epoch seconds (9 to 11 digits) or milliseconds (12 to 14 digits), and the normalizers keep a numeric epoch `deprecation` date as its digit string. See [MIGRATION.md](MIGRATION.md#epoch-dates).
- **Flux image-to-video IDs are `video`.** `inferTypeFromId` returns `video` for `flux-…-to-video` IDs such as `flux-pro-image-to-video`, not `image`. Models that send their own `type` are unchanged. See [MIGRATION.md](MIGRATION.md#flux-image-to-video).
- **The image tooltip no longer shows an empty `Generation:` row.** An image model with no flat per-image price (only per-token prices, or none) shows no `Generation: —` line.
- **Row tooltips stay inside a `portalContainer` wrapper that clips them.** A wrapper clips the tooltip when it has an `overflow` other than `visible` and also is, or contains, the tooltip's containing block (an element with a `transform`, `translate`, `rotate`, `scale`, `perspective`, `filter`, `backdrop-filter`, paint or layout `contain`, or a matching `will-change`). The individual `translate`, `rotate` and `scale` properties are what Tailwind v4's `translate-*`, `rotate-*` and `scale-*` utilities set. In that case the tooltip flips left and shifts up within the wrapper's visible rect. In every other case it is placed against the viewport as in 0.5.0, except that a tooltip taller than the space available now stops at the top edge instead of starting above it.
- **A row re-renders when only its model's prices change.** A refetch that changes `pricing` alone now updates the row and its tooltip.
- **A replaced search query is fully ranked.** Pasting a query, or selecting the search text and typing a new one, ranks every matching row. In 0.5.0 the rows the previous query had hidden appeared unsorted after the ranked ones.
- **`aria-activedescendant` names the active row after every automatic change.** On open, after a search change or a cleared search, and when the list changes under the active row (a type filter or new `models` that remove it), the search input's `aria-activedescendant` names the row that becomes active: on open the current model's row (see Changed), otherwise the first row. In 0.5.0 it was unset, named a row that was not active, or named a removed row.
- **The popover has a name.** Screen readers announce it as the dialog `Select a model` instead of an unnamed dialog.
- **The list needs no `scrollIntoView` polyfill in jsdom.** Arrow keys, and opening with a `value`, no longer throw where `Element.prototype.scrollIntoView` is missing (plain jsdom). In 0.5.0 `cmdk` called it on every arrow key.
- **The current model is identifiable inside the list.** The option of the current `value`, including `Use System Default`, adds a visually hidden `, current` to its name. `aria-selected` still marks the active row. See [MIGRATION.md](MIGRATION.md#current-option).
- **Option names no longer repeat the star's label.** Each model option is named by its name, badges and details line (`aria-labelledby`), so browsers no longer end every option's name with `Add to favorites` or `Remove from favorites`. See [MIGRATION.md](MIGRATION.md#current-option).
- **Starring the active row keeps it active and keeps focus on its star.** The row moves to Favorites and stays active, and a star that had focus (a click, or Enter on the focused star) keeps focus in the row's new place. In 0.5.0 the first row became active and focus fell to the page body.

### Changed

- **Unknown context length, `created` and names.** A `context_length` of `0`, a negative one or `Infinity` is unknown (`undefined`), an `Infinity` `created` is `0`, and a whitespace-only name falls through to the next name source. In the test catalog 59 models lose a `context_length` of `0`. See [MIGRATION.md](MIGRATION.md#unknown-values).
- **Embedding models read `pricing.prompt` and `pricing.completion`.** An embedding model with the OpenRouter price shape now gets `pricing.input` and `pricing.output` from them. See [MIGRATION.md](MIGRATION.md#embedding-prices).
- **A `model_id` that marks the model free keeps its `0` prices**, as an `id` does. See [MIGRATION.md](MIGRATION.md#embedding-prices).
- **A negative `input` or `output` next to a `0` is unknown**, so the all-zero rule applies: the model has no price instead of a `0` prompt price. See [MIGRATION.md](MIGRATION.md#embedding-prices).
- **`formatPrice` no longer pads sub-cent prices.** It trims trailing zeros after the decimal point and keeps at least two decimals, so a per-token price of `7.5e-9` gives `$0.0075`, not `$0.007500`. The tooltip shows the trimmed text. See [MIGRATION.md](MIGRATION.md#price-padding).
- **Long lists render only the rows near view.** Above 100 matching rows the list mounts the rows in and near its visible area, the active row and the row whose star has focus; spacers stand in for the rest. Row heights are measured, so restyled rows and a resized popover keep the active row in view. Every row option carries `aria-setsize` and `aria-posinset`, counted per group. jsdom (and any list that measures 0 high) still renders every row. The 0.4.0 `content-visibility: auto` row rule is removed. See [MIGRATION.md](MIGRATION.md#windowed-list).
- **The list is the package's own listbox.** The search input handles the list keys as `cmdk` 1.1.1 did: ArrowUp and ArrowDown, Ctrl+N/J/P/K, Home and End, Alt+Arrow (next or previous group), Meta+Arrow (last or first row) and Enter, with no wrap and nothing while an IME composes. The input is named by `aria-label="Search models"` instead of a hidden `<label>`, and the listbox is still named `Suggestions`. See [MIGRATION.md](MIGRATION.md#removed-hooks).
- **The list opens on the current model.** Opening the popover makes the row of the current `value` active and scrolls it into view, in a long list too, so ArrowDown continues from it and Enter re-selects it. With no `value`, or a `value` that is not in the list, the first row is active as before. See [MIGRATION.md](MIGRATION.md#open-on-value).
- **Star buttons name their model**: `Add <name> to favorites` and `Remove <name> from favorites` instead of `Add to favorites` and `Remove from favorites`. See [MIGRATION.md](MIGRATION.md#star-labels).
- **Equal-scoring search results keep the list's order.** Rows with the same search score stay in list order: favourites first, then the chosen sort. In 0.5.0 their order came from `cmdk` moving rows in the DOM and could change between searches. Rows with different scores rank as in 0.5.0.

### Added

- **`data-oms-*` styling hooks** on the root, input, list, groups, group headings, group rows, separator, empty state and rows, and `data-oms-value` (the model id) on rows. The library CSS uses them. `[data-oms-spacer]` marks the spacers of a long list, and the listbox's `data-oms-count` attribute holds the number of matching model rows. See the README's "Styling hooks" table and [MIGRATION.md](MIGRATION.md#style-hooks).

### Deprecated

- **The `cmdk-*` attributes and `data-value` on list elements.** Every element that still exists keeps its `cmdk-*` attribute, and rows and groups keep `data-value`, in 0.6.x next to the `data-oms-*` hooks; 0.7.0 removes them. See [MIGRATION.md](MIGRATION.md#style-hooks).

### Removed

- **Breaking: the `cmdk` peer dependency.** The peer dependencies are `@radix-ui/react-popover`, `react` and `react-dom`. Run `npm uninstall cmdk` unless your app imports `cmdk` itself. See [MIGRATION.md](MIGRATION.md#cmdk-peer).
- **Breaking (styling): `cmdk`'s list structure.** The `[cmdk-list-sizer]` wrapper, the hidden `[cmdk-label]`, the `--cmdk-list-height` variable, the list's copy of `aria-activedescendant`, `tabindex` on the root, the input's `id` and the hidden empty Favorites and system groups are gone, with no alias. Groups are direct children of the list. Option ids are now `<listId>-o<N>` (N is the model's position in the unsearched list) instead of `cmdk`'s per-item `useId` value, so every snapshot of an open list changes. A row's `data-value` is now the raw model id; `cmdk` trimmed it. See [MIGRATION.md](MIGRATION.md#removed-hooks).

### Performance

- **Long lists open and filter much faster than in 0.5.0.** Only the rows near the view are mounted once a list passes 100 rows. Measured in the repo's perf harness (Chromium, React 19.3.1 profiling build, 4× CPU throttle, medians; 0.5.0 built from its `v0.5.0` tag in the same harness):
  - Opening 3,000 models takes 63 ms instead of 2,175 ms, with 349 DOM nodes instead of 49,442.
  - Typing a search over 3,000 models takes 81 ms per key instead of 731 ms.
  - Opening 1,000 models takes 51 ms instead of 841 ms, and 300 models 43 ms instead of 293 ms.

## [0.5.0] — 2026-12-08

Upgrading from 0.4.x? Read [MIGRATION.md](MIGRATION.md). It has one section per behaviour change below, with a check to run and the fix to apply.

### Added

- **`portalContainer` prop.** Pass an element and `<ModelSelector>` renders the popover and the row tooltips into it instead of `<body>`. Use it when your `.dark` class or `--oms-*` variables sit on a wrapper. The tooltip stays next to its row when the container is inside an element with a `transform`. See [MIGRATION.md](MIGRATION.md#portal-theming).
- **`PROVIDER_FAMILIES` export.** The read-only, frozen table of `[pattern, provider slug]` rows that names the provider from the model ID when the response names none. See [MIGRATION.md](MIGRATION.md#provider).
- **`clearSharedCreated` export.** Sets `created` to `0` on every model when a list of 10 or more shares one non-zero `created`. `useModels` already applies it; call it when you normalize a response yourself. See [MIGRATION.md](MIGRATION.md#created-dates).
- **`isDeprecated(date, now?)`.** The optional `now` (milliseconds since the epoch, default `Date.now()`) lets every row use one clock reading. See [MIGRATION.md](MIGRATION.md#deprecation-dates).
- **`MIGRATION.md` ships in the package.** Its code blocks are typechecked against the published types.
- **Per-token prices and context length on image and TTS models.** New optional fields: `ImageModel.context_length`, `ImageModel.pricing.prompt`, `.completion`, `.cache_input` and `.cache_write`, and `TtsModel.context_length` and `TtsModel.pricing.cache_input`. Prices are read from the top-level `pricing` object only (not `metadata.pricing`, `cost` or `model_spec.pricing`), in USD per token, whenever the provider sends them, also on models that were already `image` or `tts` in 0.4.x (such as Vercel AI Gateway Flux models that send a context window, Mistral and Together AI speech models and OpenRouter `-image-preview` models). A TTS model gets `pricing.cache_input` only next to a per-token `pricing.input`, so Groq Orpheus stays unpriced. The row and tooltip show them; a `context_length` of `0` is stored but not shown, as for text. See [MIGRATION.md](MIGRATION.md#model-types).
- **`open-model-selector/package.json` is exported**, so tools can read the package manifest through the `exports` map.

### Changed

- **Breaking (behaviour): some models get a new type.** Vercel AI Gateway `type: "transcription"` is `asr` and `type: "speech"` is `tts`. IDs containing `transcribe` are `asr`. Models with text and image output and an image ID, such as `gemini-3-pro-image`, are `image`. Groq `output_modalities: ["speech"]` is `tts`. `nvidia/ai-synthetic-video-detector` is `text`, not `video`. These models leave `type="text"` lists, and a saved `value` that points at one shows the placeholder there. A model that moves to `image` or `tts` keeps the per-token prices and `context_length` its provider sends, and its row and tooltip show them. See [MIGRATION.md](MIGRATION.md#model-types).
- **Breaking (behaviour): `provider` is a lowercase slug, or `''` when unknown.** It comes from the ID's `vendor/` prefix, then `organization`, then `owned_by`, then `PROVIDER_FAMILIES`. It never holds an account id, an email, `system`, `models` or `Unknown`. Compare against slugs such as `openai` and check for `''` instead of `'Unknown'`. The selector shows no provider text for `''`. See [MIGRATION.md](MIGRATION.md#provider).
- **Breaking (behaviour): `created` is `0` when the date is unknown.** 0.4.x used the current time. `created` now prefers `released`, `useModels` clears a placeholder date shared by a whole response, and the "Newest" sort lists unknown dates last, by name. Treat `0` as unknown and never format it as a date. See [MIGRATION.md](MIGRATION.md#created-dates).
- **Breaking (behaviour): a response in which no item can be normalized is an error.** When every item of a non-empty response fails (not an object, the normalizer throws, or the result has no usable `id`), `useModels` returns `models: []` and an `error` that names the count (a development build also logs the first underlying error), and `<ModelSelector>` shows its error state. An empty response is still an empty list with no error. When only some items fail, development builds log one `Skipped N of M models that could not be normalized.` warning instead of one `Failed to normalize model` warning per item. A `responseExtractor` that returns something other than an array is an error. A finite numeric `id` returned by a normalizer is kept and converted to a string; a missing, blank, `NaN` or `Infinity` `id`, or one that is neither a string nor a number, fails. See [MIGRATION.md](MIGRATION.md#malformed-responses).
- **Deprecation dates are read from more providers.** OpenAI `shutdown_date`, OpenRouter `expiration_date`, Vercel AI Gateway `deprecated_at` and Mistral `deprecation` now fill `deprecation.date`. With `showDeprecated={false}`, those models leave the list once their date passes. An empty date gives no `deprecation`, and an unparseable date is never past. See [MIGRATION.md](MIGRATION.md#deprecation-dates).
- **Display names and context length are read from more fields.** `name` falls back to `display_name` (Google AI, Together) and `context_length` falls back to `max_context_length` (Mistral). Search and the "Name" sort use the new names. See [MIGRATION.md](MIGRATION.md#display-names-and-context).
- **A negative price is unknown.** A negative value in a top-level `pricing` object, `metadata.pricing` or `cost`, such as OpenRouter's `-1` for routers whose price varies, gives `undefined` instead of `-1`. Venice `model_spec.pricing` values are unchanged. See [MIGRATION.md](MIGRATION.md#prices).
- **Theme variables reach the popover and the tooltip.** They no longer redeclare the light defaults, so `--oms-*` set on `html`, `body`, a `.dark` ancestor or the `portalContainer` element now applies to them. `--oms-popover-width` now sets the popover width; unset, it still matches the trigger, at least 300px. See [MIGRATION.md](MIGRATION.md#portal-theming).
- **Default colours meet WCAG AA contrast, and Windows High Contrast mode is supported.** `--oms-destructive` (light and dark) and light `--oms-muted-foreground` are darker or lighter as needed, the non-favourite star is no longer faded, and the light favourite outline is yellow-700. Values you set yourself are kept. Update screenshot baselines. See [MIGRATION.md](MIGRATION.md#colors).

### Fixed

- **Vercel AI Gateway and Together AI prices are read.** A `pricing` object with `input`/`output` and no `prompt`/`completion` now fills `pricing.prompt`/`completion` (text and rerank), `pricing.input`/`output` (embedding) and `pricing.input` (TTS priced per token), plus the cache prices `cached_input`/`input_cache_read` and `input_cache_write`. Together AI's object (it has `hourly` or `finetune`) is per million tokens and is divided by 1,000,000. Vercel's is per token. Tiered, regional and `fast` prices are ignored, and an object with a per-character, per-second or per-minute key gives no per-token price. When every `input` and `output` in that object is `0` (Together AI sends this for models it does not price per token), the model gets no price and shows "—", unless its ID marks it free (`-free` or `:free`). A `pricing.prompt`/`completion` of `0` is still free. See [MIGRATION.md](MIGRATION.md#prices).

  Still not priced, so those models keep `undefined` prices:

  - Video prices from every provider.
  - Vercel AI Gateway speech priced per character (`speech_input_character_cost`) or per second (`speech_output_cost_per_second`).
  - Vercel AI Gateway transcription priced per second (`transcription_duration_cost_per_second`).
  - Vercel AI Gateway flat image prices (`pricing.image`).
  - Vercel AI Gateway image and transcription models priced per token (`input`/`output` on an `image` or `asr` model). Image models show only their cache prices.
  - Together AI per-megapixel image prices (`image_pixel.price_per_megapixel`).
  - Together AI example image prices (`example_price`), transcription prices (`transcribe.price_per_minute`) and audio `input`, whose unit is unknown.
  - Groq Orpheus speech `prompt`, which is per character.

- **Malformed `/models` items no longer crash the selector.** An image, upscale or ASR price `usd` sent as a string, such as Venice `{ "usd": "0.04" }`, is read as a number. Before, rendering that row threw and took down the whole selector. An `owned_by` or `organization` that is not a string gives `provider: ''` instead of crashing the row. An image `resolutions` entry whose `usd` is `null` or not numeric is left out instead of becoming `0`. A text, embedding or TTS `usd` that is `null` or not numeric gives no price instead of `0` or `NaN`. A price that is `Infinity` (such as `"1e400"`) or a blank string gives no price instead of `$Infinity` or free. A finite numeric `id` or `model_id` is kept as a string (`42` gives `"42"`); 0.4.x threw and skipped the model. A blank, `NaN`, `Infinity` or non-string, non-number `id` is not usable. See [MIGRATION.md](MIGRATION.md#malformed-responses).
- **The ESM build loads in a browser without a bundler.** Importing `dist/index.js` with no `process` global threw `ReferenceError: process is not defined`. It now loads and renders, with development warnings off. Bundled development builds still log the warnings, and production bundles still drop them.
- **Enter, arrow, Home and End keys stay on the sort button, the type filter chip and the filter menu items.** Enter on those controls selected the highlighted model and closed the popover, and the other keys moved the highlighted row. Now Enter activates the focused control and the popover stays open. Tests that pressed these keys on those controls and expected a selection need updating. See [MIGRATION.md](MIGRATION.md#toolbar-keyboard).
- **Model rows have text for screen readers.** The vision, reasoning, code and audio pills read `Vision`, `Reasoning`, `Code` and `Audio`, and the warning badge reads `Deprecated` or `Deprecating <date>`. The text is visually hidden. Tests that match a row's full text or accessible name need updating. See [MIGRATION.md](MIGRATION.md#row-text-alternatives).
- **The model tooltip shows a deprecation date as a date, with tight spacing.** Venice's `"2026-12-23T00:00:00.000Z"` reads `2026-12-23` in the tooltip and in the row's screen-reader text. The title and description no longer keep the browser's default margins, which left a large gap under the title. `model.deprecation.date` is unchanged. Both were present since 0.4.0.
- **The `prepare` script no longer errors when husky is not installed**, such as after `npm ci --omit=dev` in a clone of this repository. It ran `husky` directly and now skips it quietly. Installs from the npm registry never run `prepare`, so they are unaffected.

### Internal

- `npm publish` runs the whole gate once through `prepublishOnly` (lint, typecheck, tests, build, `check:esm`, `check:migration`), and `publish.yml` no longer repeats those steps.
- The `npm version` changelog check fails closed: it needs a previous tag, a readable `CHANGELOG.md` diff and an added `## [<version>]` heading.
- `validate-use-client` checks every ESM chunk, not only entries.
- `npm run check:esm` checks that `dist/` loads with no `process` global and that every `process.env.NODE_ENV` read sits inside the dev-warning guard. `npm run check:migration` checks the layout of `MIGRATION.md` and typechecks its code blocks. CI runs both.
- CI runs Playwright jobs in the official Playwright container, runs the perf guard with 2 iterations, and cancels superseded pull request runs.
- The dataset snapshot test pins the clock and also counts headline prices, display names, deprecations, distinct dates and blank providers.

## [0.4.0] — 2026-12-08

### Added

- **Built-in `rerank` model type** — new `RerankModel` interface (same fields as `TextModel`) and `normalizeRerankModel`. `defaultModelNormalizer` classifies Together AI's `type: "rerank"`, Vercel AI Gateway's `type: "reranking"`, and models whose ID contains `rerank` or `re-rank` (case-insensitive), for catalogs without a `type` field such as plain OpenAI-compatible endpoints; `BAAI/bge-reranker-v2-m3` is now a reranker. The rerank pattern is checked before the embedding pattern, so an ID containing both words is classified as `rerank`. Rerank rows show a `rerank` badge and the same context/pricing metadata and tooltip as text models.
- **Custom types in the type filter menu** — a normalizer that returns a type outside the built-in set now gets its own entry in the in-menu type filter, labelled with the raw type string. If that string collides with a built-in label (for example a custom `"Text"`), the entry reads `Text (custom)`. The chip now also shows when the catalog has one built-in type plus a custom type.
- **`ModelTypeFilter` type export** — `ModelType | (string & {})`, the type of `typeFilter` and of `onTypeFilterChange`'s argument.

### Changed

- **Breaking for typed code: `ModelType` gains `'rerank'`, and `AnyModel` gains `RerankModel`.** Exhaustive `switch` statements with a `never` check and `Record<ModelType, …>` maps need a `rerank` case or key.
- **Breaking for typed code: `typeFilter` and `onTypeFilterChange` widen to `ModelTypeFilter`.** A handler typed `(next: ModelType | null) => void`, or a `useState<ModelType | null>` setter passed directly, no longer compiles. Widen the state:

  ```tsx
  const [typeFilter, setTypeFilter] = useState<ModelTypeFilter | null>(null)
  <ModelSelector typeFilter={typeFilter} onTypeFilterChange={setTypeFilter} … />
  ```

- **Breaking: Node.js >=20 is required** (`engines.node` was `>=18.0.0`). Node 18 is no longer supported. Node 20 is also end-of-life but still works: both entry points were smoke-tested from the packed tarball on Node 20 and 22, via `require` and `import`. CI runs Node 22 and 24.
- **Breaking (behaviour): rerank models are no longer classified as `text`.** `type="text"` and `<TextModelSelector>` no longer list them, code that branches on `model.type === 'text'` won't see them, and a saved `value` pointing at a reranker in a text-only selector shows the placeholder. `TYPE_ALIASES.rerank` is now `'rerank'` (was `'text'`) and `reranking` is new. `MODEL_ID_TYPE_PATTERNS` gains `[/re-?rank/i, 'rerank']` as its first entry, which shifts the index of every other entry. An explicit canonical `type` (for example `"text"`), a non-text alias, or OpenRouter `architecture.output_modalities` indicating image-only or audio-only output still wins over the ID pattern; a text alias such as `"chat"` or `"language"` does not. To keep the old classification, wrap the normalizer (editing `TYPE_ALIASES` won't help, because `rerank` matches as a canonical type before aliases are checked):

  ```ts
  const normalizer: ModelNormalizer = (raw) => {
    const m = defaultModelNormalizer(raw)
    return m.type === 'rerank' ? { ...m, type: 'text' } : m
  }
  ```

- **Breaking (behaviour): `type` filters a static `models` array too** (and so do `<TextModelSelector>`, `<ImageModelSelector>` and `<VideoModelSelector>`). Previously it only filtered fetched models. Static models whose `type` is missing or doesn't match, including custom types, are hidden, and a `value` outside `type` shows the placeholder.
- **Breaking (behaviour): search ranks name, ID, provider and type matches above description matches.** These short fields are fuzzy-matched; descriptions now match when every search word appears in them (case-insensitive, any order, the model's type counts as a word), instead of being fuzzy-matched. Typing `gpt-4o` lists `openai/gpt-4o` first. Mixed queries such as `claude vision` (one word in the name, one in the description) still match. Typos, abbreviations, and spacing or punctuation differences that occur only in a description no longer match, so short queries match far fewer rows (`gpt` against 1,000 models from real provider catalogs: 734 → 264 rows), and the screen-reader result count changes accordingly. A whitespace-only search now keeps the list in its original order.
- **Inline callbacks no longer re-render rows.** `onChange`, `onToggleFavorite`, `onSortChange` and `onTypeFilterChange` are held behind stable identities, so `useCallback` isn't needed. The latest committed render's callback is always the one called.

### Fixed

- **Sort and type-filter controls work when only the callback is passed.** `onSortChange` or `onTypeFilterChange` without `sortOrder` / `typeFilter` used to freeze the control; the component now also updates its own state. A nullish `sortOrder` at runtime (for example from untyped JavaScript or a cast) also leaves sorting uncontrolled; in TypeScript, pass `undefined` or omit the prop. `typeFilter={null}` remains controlled and means "All types".
- **The search field has an accessible name** ("Search models"). cmdk points the input's `aria-labelledby` at its own label element, which overrode the `aria-label`, so the field had no name.
- The `type` fix for static lists is listed under Changed, because it can hide models that used to show.

### Performance

- **Faster first open for long lists.** Model rows use `content-visibility: auto` with exact intrinsic sizes (deprecated rows are sized separately), so off-screen rows skip style, layout and paint until they scroll into view. Time from click until the list settles went from 194 → 128 ms at 1,000 models and 480 → 261 ms at 3,000, and with 4× CPU throttling from 658 → 331 ms and 1,906 → 943 ms. These are medians of 5 runs of a production build (React 19 with the profiling react-dom) in headless Chromium 159 on an Apple M1 Max; see `perf/baselines/0.3.1-local*.json` and `0.4.0-local*.json`. Browsers without support render every row as before. To opt out: `.oms-popover-content [cmdk-item][cmdk-item] { content-visibility: visible; }`. If you restyle rows (fonts or padding), also set `contain-intrinsic-size` on that selector so off-screen placeholders match your row height. First open still grows with list size, because every row is still mounted; windowing is planned for a future release.
- **Typing is cheaper per keystroke**, mostly because search matches fewer rows (see Changed); the description check is also a plain substring test instead of a fuzzy score.
- **Parent re-renders with fresh inline callbacks no longer re-render every row** (row renders per parent re-render: n → 0).
- Bundle size versus 0.3.1 (gzip): main entry +0.8 KB (ESM ≈14.1 → 14.9 KB, zlib level 9), `/utils` +0.15 KB, stylesheet +0.1 KB.

### Internal

- Dev toolchain upgrade (Storybook 11, Vitest 5, jsdom 31, tsup 9). This is the first release built with tsup 9.
- Normalizer tests run against a committed, scrubbed dataset of real provider `/models` responses, with snapshots of type distribution and pricing/context summaries.
- Performance harness (`perf/`): a production build measured in Chromium, with count gates on commits, row renders, mounted rows and DOM nodes, plus a bundle-size budget (`npm run perf:size`). Runs in CI; never part of `npm test`.
- `npm version` now pushes the release commit and its tag together (`git push --follow-tags`).

### Known limitations

- No consumer `filter` prop for search.
- Custom normalizer types still need a cast, because `BaseModel.type` stays `ModelType`:

  ```ts
  const normalizer: ModelNormalizer = (raw) =>
    ({ ...defaultModelNormalizer(raw), type: raw.kind as ModelType }) as AnyModel
  ```

- ID-based classification for other types still has known misclassifications; a broader fix is planned (rerank detection by ID is already in this release).
- First open is still linear in the number of models; windowing is planned for a future release.

## [0.3.1] — 2026-12-07

### Fixed

- **Venice inpaint pricing** — inpaint models now read their price from `model_spec.pricing.inpaint.usd` (falling back to `pricing.generation.usd`). Previously Venice inpaint models that report their price under `pricing.inpaint` rendered with no price. A numeric-string `usd` value is now coerced to a number via `toNum`.
- **`toBool`, `toStr`, `toStrArray` are now exported** from both `"open-model-selector"` and `"open-model-selector/utils"`. The 0.3.0 changelog promised these exports but they were missing from the entry points.

### Changed

- **React / React DOM peer range widened to `^18.0.0 || ^19.0.0`** (was `^18.0.0 || ^19.2.5`). CI now tests React 19.0.0 explicitly, so the floor is verified rather than assumed.

### Internal

- CI runs on Node 22 and 24 (Node 20 is EOL) across a React 18/19 matrix, plus `react-floor` (React 19.0.0) and `latest-peers` jobs. Prettier is enforced in CI; Dependabot and a weekly scheduled CI run were added.
- Publish workflow fixed: runs on Node 24 with `npm@11` for trusted publishing (npm 12's engines (`^22.22.2 || ^24.15.0 || >=26`) exclude some Node 22/24 minors, so the publish job pins npm 11).
- Component tests pass on Node >=25 (verified locally; CI covers Node 22 and 24) (Node's webstorage global was shadowing jsdom's `localStorage`).
- Tests are hermetic: no network calls, and live-provider stories are excluded from `npm test`.
- Storybook dev proxy injects provider API keys server-side instead of baking them into the bundle.
- `npm audit fix` (dev dependencies only).

## [0.3.0] — 2026-04-20

### Added

- **In-menu type filter chip** — when the catalog contains 2+ model types and the `type` prop is unset, a "Filter" chip appears next to the sort button. Click to narrow the list to one type. New props: `typeFilter`, `onTypeFilterChange`, `showTypeFilter`.
- **Strict coercion helpers** — `toBool`, `toStr`, `toStrArray` alongside `toNum`. Used internally to replace unsafe `as` casts throughout the normalizers; exported from both `"open-model-selector"` and `"open-model-selector/utils"`.
- **Venice `supportsMultipleImages`** — added to `TextCapabilities`; extracted from `model_spec.capabilities`.
- **Lint + format + pre-commit tooling** — ESLint 9 (flat config, typescript-eslint + react-hooks + jsx-a11y), Prettier, Husky + lint-staged. `npm run lint` is a new CI gate.

### Fixed

- **OpenRouter cache pricing no longer silently dropped** — `normalizeTextModel` now reads OpenRouter's `input_cache_read` and `input_cache_write` fields in addition to `cache_input`/`cache_write`.
- **Capability fields reject non-boolean shapes** — an API response like `{ supportsVision: { enabled: true } }` now resolves to `undefined` instead of being cast to `true`.
- **Sort button ARIA** — `aria-label` describes the current sort state (not the next action); `aria-pressed` reflects whether "newest" is active.
- **Pill contrast** — capability pills (vision/reasoning/code/etc.) now meet WCAG AA in both light and dark mode.
- **Dark-mode tooltip portal** — `.oms-hover-content` gets explicit dark-mode overrides (background/border/shadow) in both media-query and class-based dark mode.
- **Reduced-motion spinner** — the loading spinner pulses instead of rotating when `prefers-reduced-motion: reduce`.

### Changed

- **BREAKING: `TextModel.context_length` is now `number | undefined`** — previously the field defaulted to `0` when no context-length source resolved, which was indistinguishable from a model with genuinely zero context. Now `undefined` signals "unknown". Consumers doing `if (model.context_length > 0)` are unaffected; anything branching on `=== 0` will need to handle `undefined`.
- Icons in `icons.tsx` default to `aria-hidden="true"` (overridable via props).
- `<ModelSelector>` warns in dev mode when rendered with neither `models` nor `baseUrl`.
- `now` reference for deprecation filtering is captured once at mount (was refreshed on every popover open — caused memo cascades).
- `handleModelSelect` reads from a live ref so its identity is stable across favorite toggles. `ModelItem`'s custom memo comparator works again.
- tsup no longer emits a no-op `"use client"` banner on the CJS build (ESM still gets it; esbuild places the CJS banner after the runtime preamble where it has no effect).
- CI runs `npm run test:coverage` — thresholds (70% statements/functions/lines, 65% branches) now actually gate PRs. Baseline: 95.79 / 90.36 / 96.09 / 98.3.

## [0.2.0] — 2026-02-20

### Added

- **Multi-provider type resolution** — `defaultModelNormalizer` now uses a 6-tier classification strategy to correctly identify model types across providers that use non-standard vocabulary:
  1. Direct match against canonical types (Venice)
  2. Non-text alias mapping (Together AI: `"audio"`→`"tts"`, `"transcribe"`→`"asr"`)
  3. Architecture-based inference from `output_modalities` (OpenRouter)
  4. Heuristic inference from model ID patterns
  5. Text-aliased type (Together AI: `"chat"`→`"text"`, Mistral: `"base"`→`"text"`, Vercel: `"language"`→`"text"`)
  6. Default to `"text"`
- **`TYPE_ALIASES` export** — maps provider-specific type strings (`chat`, `language`, `base`, `moderation`, `rerank`, `audio`, `transcribe`) to canonical `ModelType` values; exported from both `"open-model-selector"` and `"open-model-selector/utils"` so consumers can inspect or extend
- **Extended `MODEL_ID_TYPE_PATTERNS`** — new heuristic patterns: `embedqa`, `imagen`, `gpt-image`, `image-preview`, `kling`
- **Provider compatibility test suite** (`provider-compat.test.ts`) — 418 lines covering type resolution for Together AI, Vercel AI Gateway, Mistral AI, OpenRouter, OpenAI, Nvidia NIM, Helicone, and Venice AI response shapes, plus `defaultResponseExtractor` wrapper shapes
- **Live provider Storybook stories** (`provider-live.stories.tsx`) — interactive stories for testing against 12 real provider APIs: OpenAI, OpenRouter, Together, Groq, Cerebras, Nvidia, Mistral, DeepSeek, SambaNova, Venice, Helicone, and Vercel
- **`.env.example`** — environment variable template for 13 API provider keys used by Storybook live stories and the snapshot capture script
- **Provider snapshot capture script** (`scripts/capture-provider-snapshots.cjs`) — fetches and stores real provider API responses for test fixture generation
- **`.env` parser utility** (`scripts/parse-env.cjs`) — shared `.env` file parser used by both Storybook config and the snapshot capture script
- **Storybook provider proxy support** — `.storybook/main.ts` now loads `.env` keys and configures Vite proxies for cross-origin provider API access during development

## [0.1.0] — 2026-02-06

Initial release of `open-model-selector`.

### Added

- **`<ModelSelector>` component** — accessible combobox for selecting AI models, built with cmdk and Radix Popover
  - Managed mode: fetches models from any OpenAI-compatible `/v1/models` endpoint
  - Controlled mode: accepts a static `models` array
  - Fuzzy search by name, provider, ID, and description
  - Favorites with localStorage persistence (uncontrolled) or external state (controlled via `onToggleFavorite`)
  - Sorting by name (A-Z) or newest, controllable or uncontrolled
  - "Use System Default" sentinel option (`SYSTEM_DEFAULT_VALUE`)
  - Popover placement (`side` prop: top, bottom, left, right)
  - Custom `placeholder` text
  - `className` and `ref` forwarding
  - Configurable `storageKey` for localStorage namespace isolation
  - `showSystemDefault` toggle
  - `onChange` callback receives the model ID **and** the full model object (`AnyModel | null`) — no secondary lookup needed
- **`useModels` hook** — fetches and normalizes models from an OpenAI-compatible API
  - `baseUrl` and `apiKey` props for endpoint configuration
  - Custom `fetcher` prop for SSR, proxies, and testing (ref-stored — no memoization needed)
  - Custom `responseExtractor` for non-standard response shapes
  - Custom `normalizer` for non-standard model shapes
  - AbortController cleanup on unmount
  - Re-fetches on `baseUrl` or `apiKey` change
- **`defaultModelNormalizer`** — handles OpenAI, Venice.ai, and OpenRouter response shapes
  - Extracts provider from slash-separated IDs or `owned_by`
  - Resolves `context_length`, `context_window`, and Venice `model_spec.availableContextTokens`
  - Normalizes pricing from `pricing`, `metadata.pricing`, `cost`, and Venice `model_spec.pricing` formats
  - Falls back to `model_id` when `id` is missing
- **`defaultResponseExtractor`** — handles `{ data: [...] }`, `{ models: [...] }`, and top-level array responses
- **`formatPrice`** — formats per-token prices into per-million-tokens dollar strings with adaptive precision
- **`formatContextLength`** — formats token counts into compact strings (e.g. `128k`, `1M`, `1.5M`)
- **Separate `open-model-selector/utils` entry point** — pure utility functions without `"use client"` directive, safe for React Server Components
  - Normalizers: `defaultModelNormalizer`, `defaultResponseExtractor`, per-type normalizers (`normalizeTextModel`, `normalizeImageModel`, …)
  - Formatters: `formatPrice`, `formatContextLength`, `formatFlatPrice`, `formatAudioPrice`, `formatDuration`, `formatResolutions`, `formatAspectRatios`
  - Helpers: `isDeprecated`
  - All model types re-exported for normalizer consumers
- **Scoped CSS** — all variables use `--oms-` prefix; never pollutes `:root` or host app styles
  - Light theme defaults
  - Dark mode via `@media (prefers-color-scheme: dark)` and `.dark` class ancestor
  - Portal-safe dark mode for popover and tooltip content
- **Model tooltip** — hover over a model name to see description, context length, provider badge, and input/output pricing
- **Comprehensive test suite** — unit, component (jsdom), and Storybook (Playwright) test projects
- **Storybook stories** — Default, PreselectedModel, SystemDefault, CustomPlaceholder, SortByNewest, ControlledFavorites, EmptyState, LoadingState, ErrorState, PopoverTop, WideContainer, DarkMode, MinimalModels, and VeniceLive
- **GitHub Actions CI** — automated npm publish on GitHub release creation
- **TypeScript** — full type exports (33 types):
  - **Base**: `ModelType`, `BaseModel`, `Deprecation`, `AnyModel`
  - **Text**: `TextModel`, `TextPricing`, `TextCapabilities`, `TextConstraints`
  - **Image**: `ImageModel`, `ImagePricing`, `ImageConstraints`
  - **Video**: `VideoModel`, `VideoConstraints`
  - **Inpaint**: `InpaintModel`, `InpaintPricing`, `InpaintConstraints`
  - **Embedding**: `EmbeddingModel`, `EmbeddingPricing`
  - **TTS**: `TtsModel`, `TtsPricing`
  - **ASR**: `AsrModel`, `AsrPricing`
  - **Upscale**: `UpscaleModel`, `UpscalePricing`
  - **Component / Hook**: `ModelSelectorProps`, `TextModelSelectorProps`, `ImageModelSelectorProps`, `VideoModelSelectorProps`, `UseModelsProps`, `UseModelsResult`, `FetchFn`
  - **Normalizer**: `ModelNormalizer`, `ResponseExtractor`
- **Dual CJS/ESM output** — built with tsup, sourcemaps and `.d.ts` included

[Unreleased]: https://github.com/sethbang/open-model-selector/compare/v0.7.0...HEAD
[0.7.0]: https://github.com/sethbang/open-model-selector/compare/v0.6.1...v0.7.0
[0.6.1]: https://github.com/sethbang/open-model-selector/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/sethbang/open-model-selector/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/sethbang/open-model-selector/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/sethbang/open-model-selector/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/sethbang/open-model-selector/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/sethbang/open-model-selector/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/sethbang/open-model-selector/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/sethbang/open-model-selector/releases/tag/v0.1.0
