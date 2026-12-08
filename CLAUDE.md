# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

| Task                                                                      | Command                                                        |
| ------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Build (dual CJS/ESM + types, validates `"use client"` banner)             | `npm run build`                                                |
| Watch rebuild                                                             | `npm run dev`                                                  |
| Typecheck only                                                            | `npm run typecheck`                                            |
| Lint (ESLint flat config, blocks on any warning)                          | `npm run lint`                                                 |
| Format with Prettier (writes files)                                       | `npm run format`                                               |
| Format check (no write)                                                   | `npm run format:check`                                         |
| Run all Vitest projects (unit + component + storybook/browser)            | `npm test`                                                     |
| Run coverage (gates PRs via thresholds in `vitest.config.ts`)             | `npm run test:coverage`                                        |
| Run a single test file                                                    | `npx vitest run src/utils/format.test.ts`                      |
| Filter a single test by name                                              | `npx vitest run -t "formats per-token price"`                  |
| Single Vitest project                                                     | `npx vitest run --project unit` (or `component` / `storybook`) |
| Storybook dev                                                             | `npm run storybook` (port 6006)                                |
| Capture real provider `/models` responses into `test-fixtures/providers/` | `node scripts/capture-provider-snapshots.cjs` (reads `.env`)   |
| Bundle-size budget for `dist/` (gzip + brotli; `-- --update` rewrites it) | `npm run build && npm run perf:size`                           |
| Check `MIGRATION.md` layout and typecheck its `ts`/`tsx` blocks           | `npm run build && npm run check:migration`                     |
| Check `dist/` loads with no `process` global (browser, no bundler)        | `npm run build && npm run check:esm`                           |
| Generate perf datasets into `perf/results/`                               | `npm run perf:data`                                            |
| Build the perf harness page (production React)                            | `npm run perf:build`                                           |
| Perf guard: scenarios + count gates against `perf/budgets.json`           | `npm run perf:guard`                                           |
| Re-record perf count budgets (React 19 only)                              | `npm run perf:baseline -- --iterations 5`                      |
| Perf gate unit tests                                                      | `node --test perf/runner/gate.test.mjs`                        |

Node 24 is the dev/publish baseline (`.nvmrc`); the dev toolchain needs Node >=22.22.2 (`devEngines`). CI runs Node 22 and 24 × React 18 and 19.

Running `npm test` uses three Vitest projects configured in `vitest.config.ts`:

- `unit` — Node env, matches `src/**/*.test.ts` and `scripts/**/*.test.ts`
- `component` — jsdom env, matches `src/**/*.test.tsx`, setup at `vitest.component-setup.ts`
- `storybook` — Playwright/chromium browser, runs `*.stories.tsx` as tests via `@storybook/addon-vitest`. Requires `npx playwright install chromium` locally; CI installs it explicitly.

Perf lives in `perf/` (see `perf/README.md`) and never runs under `npm test` or coverage. `.github/workflows/perf.yml` runs on PRs that touch `src/`, `perf/`, the package manifests, the fixture dataset, `tsup.config.ts` or the workflow itself, and on every push to main. It runs the scenarios on React 19 and writes the count table (and report-only timings) to the job summary. A count over its budget in `perf/budgets.json` fails `npm run perf:guard` locally and in CI; a deliberate change is re-baselined with `npm run perf:baseline` in the same PR.

`npm run prepublishOnly` chains lint → typecheck → test → build → check:esm → check:migration, so `npm publish` runs the whole gate once (`publish.yml` installs Playwright and verifies the tag, then publishes; it does not repeat those steps). `preversion` chains typecheck → test → build. `npm version` is gated by `scripts/check-changelog.cjs`, which fails closed: it needs a previous tag, a readable `git diff <last tag> -- CHANGELOG.md`, and an added `## [<new-version>]` heading in that diff (uncommitted edits count). `scripts/validate-use-client.cjs` checks every ESM `.js` file in `dist/` for the `"use client"` directive, chunks included, except the utils entry and chunks only it imports.

Dev-only code (warnings) goes inside `try { if (process.env.NODE_ENV !== 'production') { … } } catch (e) { rethrowUnlessMissingProcess(e) }` (`src/utils/env.ts`), written out at each site: bundlers replace the bare expression and drop the block in production, and an unbundled browser import swallows the `ReferenceError` instead of crashing. Never use `typeof process`, optional chaining or a shared `isDev` constant, and add each new warning string to `DEV_WARNINGS` in `scripts/check-esm-env.mjs`, which fails on any `process.env.NODE_ENV` read in `dist/` outside that guard.

`MIGRATION.md` ships in the npm package and has one section per behaviour change: an `<a id="…"></a>` anchor, a `## ` title, then `### What changed`, `### Am I affected?`, `### What to do` and, only where restoring makes sense, `### Keep the old behaviour`, in that order. Each section has a row in the summary table that links to its anchor, and every `## ` after the table has an anchor. Write plainly and imperatively; the words "may" and "consider" are rejected. `npm run check:migration` (CI, after `Build`) enforces this layout via `scripts/migration-snippets.cjs`, then typechecks every `ts`/`tsx` fence against `dist/*.d.ts` as `open-model-selector` and `open-model-selector/utils`. Each fence is compiled as its own module, so it must import or declare everything it uses; name a fence with `<!-- snippet: <name> -->` on the line above it (names are unique). Every fence must be tagged with exactly one of `ts`, `tsx`, `sh`, `css`, `html`, `json`, `diff` or `text` (case-sensitive, nothing after the tag); only `ts`/`tsx` are typechecked, and any other tag, including an untagged fence, fails the check.

## Architecture

This is a published React library (`open-model-selector` on npm). It exports a model-picker combobox and the normalization plumbing behind it. Two build targets matter:

**Two entry points with different RSC semantics** — configured in `tsup.config.ts`:

1. `src/index.ts` → `dist/index.{js,cjs}` — all React component modules. tsup prepends `"use client";` on the **ESM** build only; `scripts/validate-use-client.cjs` asserts the directive is present at the top of every non-utils `.js` chunk in `dist/`. The CJS build intentionally does not emit the directive (esbuild would place it after the runtime preamble, making it a no-op) — modern bundlers resolve ESM via the `exports` map, and emitting a misleading no-op was worse than being silent.
2. `src/utils/index.ts` → `dist/utils.{js,cjs}` — **no** `"use client"`. This is the RSC-safe sub-path (`open-model-selector/utils`). Anything that's safe to call in a Server Component (pure formatters, normalizers, type-inference helpers) lives under `src/utils/` and must remain free of React imports or `"use client"` modules. Do not move React code here, and do not import from `../components` or `../hooks` inside `src/utils/`.

If you add a new JS entry to the main tsup config, verify the banner ends up in the output (esbuild only emits the banner on entries, not on shared chunks — splitting is enabled).

### Normalizer pipeline

The public-facing flow is `fetch /models` → `responseExtractor` → `normalizer` per item → `AnyModel[]`. Both are pluggable via `<ModelSelector>` / `useModels` props.

- `defaultResponseExtractor` handles `{ data: [...] }`, `{ models: [...] }`, or a top-level array.
- `defaultModelNormalizer` in `src/utils/normalizers/index.ts` dispatches to per-type normalizers (`normalizeTextModel`, `normalizeImageModel`, …) using a **6-tier type resolution** (commented in-file): canonical `raw.type` (incl. `rerank`) → non-text alias in `TYPE_ALIASES` (e.g. `reranking`→`rerank`, Vercel `transcription`→`asr` and `speech`→`tts`) → output modalities, read from the first of `architecture.output_modalities` (OpenRouter), `output_modalities` (Groq, DeepSeek) and `modalities.output` (Vercel); text+image output resolves to `image` when the ID matches the image entry of `MODEL_ID_TYPE_PATTERNS` and to `text` otherwise, and either result skips the later tiers → `inferTypeFromId` regex match (`src/utils/normalizers/type-inference.ts`) → text-aliased type (`chat`/`language`/`base`/`moderation` → `text`) → default `text`.
- Tier ordering is load-bearing: text aliases resolve _after_ the ID heuristic so e.g. Mistral's `mistral-embed` (whose `type` is `"base"`) is still classified as `embedding` via its ID rather than being swallowed by the `base`→`text` alias.

### Venice `model_spec` flattening

`extractBaseFields` (`src/utils/normalizers/base.ts`) reads both `raw.model_spec.*` (Venice's nested shape) and flat top-level fields, with `model_spec` winning for Venice-specific fields (`betaModel`, `privacy`, `offline`, `modelSource`, `traits`, `deprecation`). Per-type normalizers mirror this pattern when reading pricing/capabilities/constraints. When adding support for a new provider, prefer composing `extractBaseFields` + per-type normalizer rather than writing a freestanding normalizer.

`is_favorite` is a **client-side overlay**, never returned by any API. All normalizers must default it to `false`; `<ModelSelector>` hydrates the real value from `localStorage` at render (or delegates to the caller via the controlled `onToggleFavorite` prop).

### Provider names

`provider` is a lowercase slug, or `''` when unknown. `extractBaseFields` takes the first usable value of the id's `vendor/` prefix, `organization` and `owned_by` (`explicitProvider` in `base.ts`), then falls back to the model-family table `PROVIDER_FAMILIES` in `src/utils/normalizers/provider-families.ts`. Account ids (`user-`/`org-`/`acct_`), emails, `system`, `openai-internal` and a `models/` prefix are never used.

How to add a provider family:

1. Add a `[RegExp, slug]` row to `PROVIDER_FAMILIES`. Anchor it at the start of the id and end it on `-` or `$`; write the slug in lowercase.
2. Run `npx vitest run --project unit src/utils/normalizers scripts/migration-claims.test.ts`. These are the tests CI runs against the table. `provider-families.test.ts` fails if the row disagrees with a vendor the dataset already reports; the MIGRATION claims check behaviour, not the table's size.
3. If the dataset snapshot changes, review the `blankProvider` / `providerValues` diff, then update it with `-u` on `src/utils/normalizers/fixture-dataset.test.ts`.

The table is maintainer-owned, frozen, and never mutated at runtime.

### Provider compatibility tests

`src/utils/normalizers/provider-compat.test.ts` runs `defaultModelNormalizer` against small hand-written specimens modelled on real provider `/models` entries. Whole-response coverage comes from `src/utils/normalizers/fixture-dataset.test.ts`, which normalizes the **committed, scrubbed dataset** in `test-fixtures/dataset/<provider>.json` and snapshots type distribution and pricing/context/created/provider summaries. Those snapshots deliberately pin today's behaviour (including known bugs), so fixes show up as reviewed snapshot diffs.

The raw captures in `test-fixtures/providers/` are gitignored and never committed. Refresh flow: put keys in `.env` (see `.env.example`), run `node scripts/capture-provider-snapshots.cjs`, then `npm run build && node scripts/build-fixture-dataset.cjs` (scrubs account identifiers, fails closed on emails/tokens/`org-`/`user-` ids) and commit the regenerated dataset. A refresh invalidates every snapshot and perf baseline, so do it as its own reviewed PR. `node scripts/build-fixture-dataset.cjs --check` verifies the dataset is up to date. When adding a new provider, capture it, regenerate the dataset, then extend `TYPE_ALIASES` or `MODEL_ID_TYPE_PATTERNS` as needed rather than branching inside the normalizer.

### Storybook as testing harness

Stories in `src/components/*.stories.tsx` are executed as browser tests by Vitest, except `provider-live.stories.tsx`, which is tagged `['autodocs', '!test']` so `npm test` stays hermetic (no network, no keys) — it runs only under `npm run storybook`. It hits real APIs through Vite dev-server proxies defined in `.storybook/main.ts` (`/proxy/openai`, `/proxy/venice`, …) — this is how CORS is bypassed for live-data stories. API keys are read from `.env` by `.storybook/main.ts` and added server-side as an `Authorization: Bearer` header on each proxy entry; they are never defined into the browser bundle. Only boolean `import.meta.env.STORYBOOK_HAS_<PROVIDER>_KEY` flags are exposed, which drive the stories' "no key configured" UI. The dev proxy spends the maintainer's keys for anyone who can reach it, so don't run `storybook dev --host` on an untrusted network. Any story that fetches over the network (absolute `baseUrl`, `/proxy/…`, or managed mode without static `models`) must carry `tags: ['!test']`.

### CI matrix

`.github/workflows/ci.yml` runs the test suite against **React 18 and 19**. When editing component code, verify nothing depends on React 19-only APIs without a 18-compatible fallback. React 18 doesn't ship its own types, so `@types/react` is a devDep and the matrix downgrades it alongside `react` on the React-18 leg.

### Scoped styling

All CSS in `src/styles.css` is scoped under `.oms-reset` and uses the `--oms-` custom-property prefix. Variable values are space-separated HSL triplets (Shadcn convention) — they're wrapped in `hsl(...)` at use sites so alpha composition works (`hsl(var(--oms-accent) / 0.5)`). Do not add `:root`-level rules or hex/rgb values for theme variables.
