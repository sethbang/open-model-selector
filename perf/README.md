# Perf harness

Measures what large model lists cost `<ModelSelector>` ([issue #1](https://github.com/sethbang/open-model-selector/issues/1)),
using production React in a real Chromium. Nothing here is part of the published package, and
nothing here runs under `npm test` or coverage. Those only pick up `src/**` and `scripts/**`.

```sh
npm run perf:build    # vite build of the harness page, once per variant
npm run perf:guard    # 5 iterations, n = 300,1000,3000, no CPU throttle, self-checks
node perf/runner/run.mjs --mode profile --throttle 4 --iterations 10   # local tuning
npx tsc -p perf       # typecheck the harness page (the root tsconfig excludes perf/)
```

Results go to `perf/results/` (gitignored): `guard.json` / `profile.json`, plus the built pages
`harness-full/` and `harness-noTooltip/`. Rebuild after every source change: the runner serves
whatever was last built, and `env.harnessBuiltAt` records when that was.

Playwright's Chromium must be installed (`npx playwright install chromium`).

## How it works

- **Production build, not the dev server.** `perf/harness/vite.config.ts` runs `vite build` with
  `process.env.NODE_ENV = "production"`. Vite 8 compiles `.tsx` with Oxc out of the box, and the
  config pins `oxc.jsx` to the automatic runtime, so no `@vitejs/plugin-react` is needed. The
  built bundle contains no `jsxDEV`.
- **Profiling build of react-dom.** `react-dom/client` is aliased to `react-dom/profiling`, so
  `<Profiler onRender>` fires in production. On React 18 bare `react-dom` is aliased too, because
  React 18's `react-dom/client` only re-exports bare `react-dom`. On React 19 only the exact
  `react-dom/client` specifier is aliased, because the React 19 profiling bundle imports bare
  `react-dom` itself. The vite config picks the aliases from the installed react-dom major.
- **Row render counter.** A harness-only Vite `transform` plugin inserts
  `globalThis.__perfRowRender?.()` as the first statement of the function that
  `src/components/model-item.tsx` passes to `React.memo`. It counts only renders that get past the
  memo comparator. If the `}: ModelItemProps) {` anchor is not found exactly once, the build fails,
  so a signature change can't silently stop the counter. The library source is not modified.
- **Variants.** `full` is the component as shipped. `noTooltip` resolves `./model-tooltip`
  (imported by `model-item.tsx`) to `harness/stubs/tooltip-passthrough.tsx`. A variant is fixed at
  build time, and `mount()` throws if it asks for a different one.
- **Dataset.** The page bundles every `test-fixtures/dataset/*.json` and normalizes each row with
  `defaultModelNormalizer`. It dedupes by `id`, in sorted file order then row order, which gives
  1928 unique models. Sizes past that cycle the list, with `~k` appended to ids and ` #k` to
  names. `env.datasetSha` is a sha256 over the dataset files.

### `window.__perf`

| Member                                 | Meaning                                                                                                                                               |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mount({ n, variant, props? })`        | `createRoot` + `<Profiler>` + `<ModelSelector models>` with inline `onChange`/`onToggleFavorite`, a unique `storageKey` and cleared `localStorage`.   |
| `rerender(opts?)`                      | Re-render the parent with the same `models` array and fresh inline callbacks. `{ stable: true }` reuses the previous callbacks (identical row props). |
| `unmount()`, `resetCounters()`         |                                                                                                                                                       |
| `snapshot()`                           | `{ commits, actualMs, rowRenders, mountedRows, domNodes }`, accumulated since the last reset.                                                         |
| `profilingActive`                      | `true` once `<Profiler onRender>` has fired. A plain production react-dom never calls it.                                                             |
| `react`, `variant`, `datasetBaseCount` | `React.version` as loaded in the page, the build variant, and the deduped dataset size.                                                               |

Metric definitions:

- `commits`, `actualMs`: the number of `<Profiler onRender>` calls and the sum of their `actualDuration`.
- `rowRenders`: the number of `ModelItem` render-function calls inside the memo boundary.
- `mountedRows`: the number of `[cmdk-item]` rows that are not the system-default item. With the
  popover open and no query, this is n today. With the popover closed it is 0, because the content
  is unmounted.
- `domNodes`: `document.getElementsByTagName('*').length`.

### Runner (`perf/runner/run.mjs`)

```
--mode guard|profile      guard: throttle 1, 5 iterations, variant full, self-checks
                          profile: throttle 4, 10 iterations, variants full,noTooltip
--n 300,1000,3000         list sizes
--iterations <k>
--throttle <rate>         CDP Emulation.setCPUThrottlingRate
--variants full,noTooltip
--out <file>              default perf/results/<mode>.json
--report-only             print failed self-checks but exit 0
```

Each (variant, n) pair in each iteration gets a fresh browser context: viewport 1280×800,
`reducedMotion: 'reduce'`, pointer parked at (0, 0). It first runs a discarded warm-up
(mount → open → unmount), then these scenarios in order:

| Scenario         | Action                                                       | Extra metrics                  |
| ---------------- | ------------------------------------------------------------ | ------------------------------ |
| `mount`          | `mount()` with the popover closed                            | `mountMs`                      |
| `firstOpen`      | click the trigger, wait for readiness                        | `clickMs`, `openMs`, `readyMs` |
| `rerender`       | popover open, `rerender()` (fresh inline callbacks)          | `rerenderMs`                   |
| `rerenderStable` | popover open, `rerender({ stable: true })` (identical props) | `rerenderMs`                   |

**Readiness** is decided in the page. `[role=listbox]` must be present and the `[role=option]`
count unchanged from the previous animation frame. Then two consecutive frames must pass with no
`MutationObserver` record on `document.body`. If that doesn't happen within 10 s, the run fails.

- `openMs`: click until the first frame that shows the listbox with options.
- `readyMs`: click until readiness.

Readiness never depends on how many rows are mounted, so it still holds once rows are virtualized.
The runner waits 350 ms between scenarios, so the search announcer's debounced commit (300 ms)
isn't counted in the next scenario.

**Guard self-checks.** The run exits 1 unless `--report-only` is passed. It checks:

- `profilingActive` is true.
- `mount` has `rowRenders = 0`.
- `firstOpen` has `rowRenders > 0` and `mountedRows = n`.
- `rerenderStable` has `rowRenders = 0`.
- Every count metric (`commits`, `rowRenders`, `mountedRows`, `domNodes`) is identical across
  iterations.

There are no budgets yet.

**Result JSON:**

```
{ env: { react, chromium, node, os, throttle, datasetSha, profilingActive, harnessBuiltAt, iterationWallMs },
  runs: [{ scenario, n, variant, iteration, metrics: Record<string, number> }] }
```

Commit counts differ between React majors (see below), so any budget has to be kept per major.

## Spike results (2026-12-08, Apple M1 Max, macOS 15 / Darwin 24.6.0)

Setup: Node 26.13.0, Playwright 1.65.2 (Chromium 159.0.8154.6, headless), Vite 8.4.1, React
19.3.1 unless stated. Five runs per question. Values are listed per run in iteration order, or as
median (min..max).

**(a) `profilingActive` is true on both majors.**

- React 19.3.1: `true` in all 5 guard iterations.
- React 18.3.1 (`npm install --no-save react@18 react-dom@18`, rebuilt): `true` in all 5 guard
  iterations.

The React 18 bundle contains a single react-dom (`react-dom.profiling.min.js`), because the
config aliases both specifiers on 18. Commit counts differ by major:

| Scenario    | React 19 commits | React 18 commits |
| ----------- | ---------------- | ---------------- |
| `mount`     | 2                | 4                |
| `firstOpen` | 6                | 7                |

`rerender` is 1 commit on both majors.

**(b) 4× CPU throttle slows first open by about 2–4×.** These are profile-mode medians over 5
runs at throttle 1 and at throttle 4, variant `full`:

| n    | `openMs` 1× → 4×       | `readyMs` 1× → 4×      | `actualMs` 1× → 4×    |
| ---- | ---------------------- | ---------------------- | --------------------- |
| 300  | 44.1 → 145.7 (3.30×)   | 91.2 → 194.7 (2.13×)   | 20.1 → 45.1 (2.24×)   |
| 1000 | 125.2 → 478.4 (3.82×)  | 174.9 → 578.7 (3.31×)  | 40.8 → 130.9 (3.21×)  |
| 3000 | 388.0 → 1579.1 (4.07×) | 475.9 → 1848.1 (3.88×) | 112.9 → 399.5 (3.54×) |

At n = 300 the ratio is closer to 2×, because the two fixed quiet frames in `readyMs` are not
CPU-bound. `noTooltip` behaves the same way, from 2.07× (`readyMs`, n = 300) to 3.95×
(`openMs`, n = 3000).

**(c) First-open counts at n = 1000 are identical in all 5 runs.** `mountedRows` = 1000,
`domNodes` = 14344, `rowRenders` = 1000 and `commits` = 6 in every run. The same holds for every
count metric at every n, for `full` on both React majors and for `noTooltip` on React 19. The timings vary as usual:

- `actualMs` per run: 46.6, 52.7, 45.1, 31.3, 53.8
- `readyMs` per run: 174.2, 193.8, 177.5, 175.5, 178.1

**(d) Readiness at n = 3000 finishes well inside 10 s.** `readyMs` per run:

| Throttle     | Run 1 | Run 2 | Run 3 | Run 4 | Run 5 |
| ------------ | ----- | ----- | ----- | ----- | ----- |
| none (guard) | 474   | 462   | 458   | 478   | 475   |
| 4× (profile) | 1877  | 1809  | 1884  | 1785  | 1848  |

**(e) One full guard iteration takes about 7.8 s.** That is 3 sizes × `full` × 4 scenarios, plus
a warm-up and a fresh context per size.

- React 19 iterations: 7926, 7842, 7804, 7876, 7832 ms (39.3 s for the 5-iteration run).
- React 18 iterations: 7746, 7661, 7786, 7721, 7677 ms.
- Profile mode with both variants: about 15.4 s per iteration at 1× and about 25.8 s at 4×.

**(f) The row counter discriminates.** With the popover open, `rerender()` with fresh inline
callbacks (today's code) gives `rowRenders` = n in all 5 runs at every n (300, 1000, 3000).
`rerender({ stable: true })` with identical props gives `rowRenders` = 0 in all 5 runs at every n.

- Both give 1 commit.
- React 19, n = 3000: `actualMs` is 49.1 with fresh callbacks and 3.7 with stable ones.

A wrapper around the memoised export would have read n in both cases.

### Deviations and fallbacks

- **Vite version.** `vite` is pinned at exactly `8.4.1`, the version Storybook and Vitest already
  install. An older pin would downgrade the copy those tools share.
- **React 18 aliasing.** The exact-specifier alias alone would bundle two react-dom copies on
  React 18, because React 18's `client.js` re-exports bare `react-dom`. So the config also aliases
  bare `react-dom` when the installed major is 18. This was verified by building and running on
  18.3.1.
- **`rerender` signature.** `rerender()` takes an optional `{ stable: true }`. This is the
  identical-props control for (f), because functions can't be passed in through `page.evaluate`.
