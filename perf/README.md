# Perf harness

Measures what large model lists cost `<ModelSelector>` ([issue #1](https://github.com/sethbang/open-model-selector/issues/1)),
using production React in a real Chromium. Nothing here is part of the published package, and
nothing here runs under `npm test` or coverage. Those only pick up `src/**` and `scripts/**`.

```sh
npm run perf:data     # generate perf/results/data-<n>[-nodesc].json from test-fixtures/dataset
npm run perf:build    # vite build of the harness page, once per variant
npm run perf:guard    # 5 iterations, n = 300,1000,3000, no CPU throttle, self-checks + count gates
npm run perf:baseline -- --iterations 5   # re-record perf/budgets.json (React 19 only)
npm run perf:correctness -- --browser chromium   # scroll-correctness check (chromium|webkit|firefox)
node perf/runner/run.mjs --mode profile --throttle 4 --iterations 5   # local tuning, both variants
node --test perf/runner/gate.test.mjs     # gate unit tests
npx tsc -p perf       # typecheck the harness page (the root tsconfig excludes perf/)

npm run build && npm run perf:size        # bundle-size budget (perf/size-budget.json)
```

Results go to `perf/results/` (gitignored): `guard.json`, `guard-summary.md`, `profile.json`, the
datasets, and the built pages `harness-full/` and `harness-noTooltip/`. Rebuild after every source
change: the runner serves whatever was last built, and `env.harnessBuiltAt` records when that was.

Playwright's Chromium must be installed (`npx playwright install chromium`).

## Scroll correctness (`perf/runner/correctness.mjs`)

`npm run perf:correctness -- --browser chromium|webkit|firefox` checks, in a real browser, that
keyboard scrolling keeps the active option fully visible in the windowed list. It needs
`npm run build && npm run perf:data && npm run perf:build` first (`dist` supplies the library's own `isDeprecated`) and drives the same harness page. At n = 300, 1000
and 3000 it runs four cases: no consumer CSS, a consumer restyle of row padding to `14px 12px`
(raised specificity, as in `src/components/list-keyboard.stories.tsx`; the check asserts the
computed padding is 14 px first), the same restyle injected after the list is open, and a popover width change from 320 to 480 px after open. Each
case presses End, Home and End, then ArrowUp 40 times from the end, then remounts with `value` set to
the 20th row from the end and reopens ("open on value": the list must open on that row). Every step must leave the
expected option active (End is the last row, Home the system-default row, both derived from the
mounted catalog through `window.__perf.catalog()`, never from the windowed DOM), resolve
`aria-activedescendant`, and keep the option inside the listbox rect (0.5 px tolerance). It prints
a table and exits non-zero on any failure.

At n = 3000 four Tab cases check the list's one Tab stop (`MIGRATION.md#tab-stop`; `Alt+Tab` in
WebKit, whose plain Tab skips buttons on macOS). `tab-entry` scrolls to the middle, hovers a row
and tabs from the search input: focus must land on that row's star, with the star and its row inside the listbox, and
`scrollTop` moved by less than one viewport. `tab-entry-wheel` rests the pointer in the listbox's
padding, then tabs after ArrowDown x3 and a wheel scroll far down, and after End and a scroll back
to the top: each time the active row's star must have focus with its row inside the listbox. With
the system row active, Tab must leave the list. `star-keys` (mounted without `onToggleFavorite`, so
a favourite moves its row) tabs to a highlighted row's star and presses Enter: focus follows the
star into Favorites and it is the only `tabindex="0"` star; ArrowDown then returns focus to the
search input and moves the highlight. `sort-tab` highlights the last row, changes the sort with the
keyboard, then tabs: the active row's star must have focus with its row inside the listbox (setup
asserts the row is out of view before Tab). `star-click` clips a row at the listbox's bottom edge,
hovers the visible top of its star and clicks it: the model must be favourited, with the popover
open and nothing selected (a scroll on that focus would move the star from under the pointer).
`star-tap` does the same with a finger, at both edges, on the active row; on Chromium it also sends
a tap that moves 1 px. A tap's focus comes after `pointerup`, unlike a click's.

At the smallest n, `tooltip-focus` checks that the keyboard tooltip (`MIGRATION.md#keyboard-tooltip`)
hides when focus leaves the search input and stays away after a sort or a type filter, and
`held-key` that holding ArrowDown shows none, with a first repeat after 700 ms.

At n = 3000 `open-while-loading` (`MIGRATION.md#open-on-value`) mounts with `models=[]` and
`value` on row 2000 (`window.__perf.mount({ …, delayMs: 500 })` passes the models 500 ms after
the mount), opens at once and asserts that only the system row is there and active (a late click
fails the setup). When the models arrive, the row of `value` must be active, named by
`aria-activedescendant` and fully inside the listbox.

CI runs Chromium after the perf guard (`.github/workflows/perf.yml`). WebKit and Firefox are run by
hand before each release (`npx playwright install webkit firefox`, then the command with
`--browser webkit` and `--browser firefox`); a failure there blocks the release.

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

### Datasets (`perf/data/make-dataset.mjs`)

`npm run perf:data` reads every `test-fixtures/dataset/*.json` (sorted by file name), dedupes the
raw rows by `id` (1928 unique models), shuffles them with mulberry32 seeded with 42, and writes:

- `perf/results/data-<n>.json` for n = 300, 1000, 3000. Past 1928 rows the shuffled list cycles,
  with `~k` appended to `id` and ` #k` to `name` on the k-th repeat.
- `perf/results/data-<n>-nodesc.json`: the same rows with `description` removed (top level and
  `model_spec`).

Deprecation dates are clamped to 1999-01-01 (on or before the day the file was captured) or
2101-01-01 (still ahead), so a row's past/future status never flips with the clock. This covers
`deprecation.date`, `model_spec.deprecation.date`, `shutdown_date`, `expiration_date` and
`deprecated_at` (epoch ms, clamped to the same two instants in ms).

Rows stay in provider shape. The page normalizes them with `defaultModelNormalizer`, so a
normalizer change does not change the data. `datasetSha` is a sha1 over the six files in a fixed
order. It is printed by `perf:data`, recorded in every result's `env`, and stored in
`budgets.json`. A refresh of `test-fixtures/dataset` changes it and the gate then reports
`re-baseline required`.

### `window.__perf`

| Member                                 | Meaning                                                                                                                                                                                                        |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mount({ n, variant, data?, props? })` | Fetches `data-<n>[-nodesc].json`, then `createRoot` + `<Profiler>` + `<ModelSelector models>` with inline callbacks, a unique `storageKey` and cleared `localStorage`. `data` is `full` (default) or `nodesc`. |
| `rerender(opts?)`                      | Re-render the parent with the same `models` array and fresh inline callbacks. `{ stable: true }` reuses the previous callbacks (identical row props).                                                          |
| `countRows()`                          | Number of matching model rows (the system-default row excluded), read from the listbox's `data-oms-count`. Backs `mountedRows` and `matchedRows`.                                                              |
| `unmount()`, `resetCounters()`         |                                                                                                                                                                                                                |
| `snapshot()`                           | `{ commits, actualMs, rowRenders, mountedRows, domNodes }`, accumulated since the last reset.                                                                                                                  |
| `profilingActive`                      | `true` once `<Profiler onRender>` has fired. A plain production react-dom never calls it.                                                                                                                      |
| `react`, `variant`                     | `React.version` as loaded in the page, and the build variant.                                                                                                                                                  |

Metric definitions:

- `commits`, `actualMs`: the number of `<Profiler onRender>` calls and the sum of their `actualDuration`.
- `rowRenders`: the number of `ModelItem` render-function calls inside the memo boundary.
- `mountedRows`: the number of matching model rows (the listbox's `data-oms-count`, which leaves out
  "Use System Default"). With the popover open and no query, this is n. With the popover closed it
  is 0, because the content is unmounted. Above 100 matches only a window of these rows is
  mounted, so this is the logical count, not the DOM's.
- `domNodes`: `document.getElementsByTagName('*').length`: what is actually mounted.
- `matchedRows` (typing scenarios): the same count once the list has settled. Reported, never
  gated: it follows the filter's semantics, not its cost.

## Scenarios (`perf/runner/scenarios.mjs`)

Each scenario mounts its own `<ModelSelector>`, measures one interaction and unmounts. Elements are
found by role and accessible name only: the trigger is `button[role=combobox]`, the search field is
the `combobox` named "Search models", the list is `[role=listbox]` and rows are `[role=option]`.

| id               | What it does                                                                     | n               | Timeout      |
| ---------------- | -------------------------------------------------------------------------------- | --------------- | ------------ |
| `open`           | mount (popover closed), then click the trigger until readiness                   | 300, 1000, 3000 | 10 s         |
| `typeShort`      | open, then type `gpt` one key at a time; per-keystroke metrics                   | 300, 1000, 3000 | 10 s per key |
| `typeDesc`       | open, then type `reasoning model` one key at a time, on `full` and `nodesc` data | 300, 1000       | 30 s per key |
| `rerender`       | open, then `rerender()` ×3 with fresh inline callbacks; per-call metrics         | 300, 1000, 3000 | 10 s         |
| `rerenderStable` | open, then `rerender({ stable: true })`: the row counter's negative control      | 300, 1000, 3000 | 10 s         |
| `arrowNav`       | open, then 20 × ArrowDown in the search field                                    | 1000            | 10 s per key |

`open` runs on both harness variants (`full`, `noTooltip`); everything else on `full` only. Guard
and baseline mode run `full` only.

- **Readiness after opening:** `[role=listbox]` is present with at least one `[role=option]` (not
  all n: above 100 matches only a window mounts), the `[role=option]` count is unchanged from the
  previous animation frame, then two consecutive frames pass with no
  `MutationObserver` record on `document.body`. `openMs` is click until the first frame that shows
  the listbox with options; `readyMs` is click until readiness.
- **Per keystroke:** reset counters, press the key with a real CDP key event (Playwright
  `keyboard.press`), wait until the list has settled (as above, except that zero options is a
  valid settled state), then wait until the Profiler commit count has not changed for 350 ms
  (bounded by the scenario timeout), then snapshot. `keyMs` runs from the `keydown` to
  readiness, so it includes the two quiet frames (about 33 ms). The counts cover the commit-quiet
  wait too: a keystroke can schedule one more commit that lands after the list looks settled
  without changing the DOM (seen on about 1 key in 75), and the search announcer commits 300 ms
  after the match count changes. Both belong to the keystroke, and reading counts at readiness
  made `commits` differ between iterations.
- **Typing metrics:** `keyMs` is the median over the keys and `maxKeyMs` the slowest key.
  `commits`, `rowRenders` and `actualMs` are summed over the keys; `mountedRows`, `domNodes` and
  `matchedRows` are read after the last key. Each run also carries a `keystrokes` array with
  `keyMs`, `actualMs`, `commits`, `rowRenders` and `matchedRows` per key, so a change in ms can be
  attributed to the number of matches.
- **`rerender` metrics:** `rerenderMs` and `actualMs` are medians over the three calls; `commits`
  and `rowRenders` are per call. With fresh inline callbacks this is `rowRenders` = n today.

Each (variant, n) pair in each iteration gets a fresh browser context: viewport 1280×800,
`reducedMotion: 'reduce'`, pointer parked at (0, 0), and a discarded warm-up (mount → open →
unmount) before the scenarios.

**Self-checks.** These run in every mode and exit 1 unless `--report-only` is passed:

- `profilingActive` is true.
- `open`: `rowRenders` = 0 after mounting with the popover closed, then `rowRenders` > 0 and
  `mountedRows` = n once open.
- `rerenderStable`: `rowRenders` = 0. `rerender`: the three calls agree.
- Typing: the search field ends up holding the query, the query filtered something, and on `full`
  data it matches at least one row.
- `arrowNav`: the selected option moved exactly 20 steps, counted over the matching rows (earlier
  groups' `aria-setsize` plus the option's `aria-posinset`), since rows above the window unmount.

## Runner (`perf/runner/run.mjs`)

```
--mode guard|profile|baseline
            guard:    throttle 1, 5 iterations, variant full, self-checks, count gates
            profile:  throttle 4, 10 iterations, variants full,noTooltip, self-checks only
            baseline: as guard, then writes perf/budgets.json instead of gating
--n 300,1000,3000         list sizes
--iterations <k>
--throttle <rate>         CDP Emulation.setCPUThrottlingRate (profile mode only)
--variants full,noTooltip  profile mode only (the budgets cover variant full)
--out <file>              default perf/results/guard.json or profile.json
--budgets <file>          default perf/budgets.json
--from <result.json>      baseline mode: build budgets from an existing guard result
--report-only             self-check and count-gate failures are printed but exit 0
```

`perf:guard` as enforced today (5 iterations, all current scenarios, variant `full`) takes about
6.5 minutes wall time on an M1 Max. The per-iteration times are in `env.iterationWallMs`. The
budgets in `perf/budgets.json` were recorded on Node 26; the counts do not depend on the Node
version, because the page runs in Chromium and Node only serves files and drives it.

In guard and baseline mode `--variants` must be `full`: the budgets are recorded for that variant,
and the runner rejects `noTooltip` there. Use profile mode to compare the two.

**Result JSON:**

```
{ env: { react, chromium, node, os, throttle, datasetSha, profilingActive, harnessBuiltAt, iterationWallMs },
  runs: [{ scenario, n, variant, data?, iteration, metrics: Record<string, number>, keystrokes? }] }
```

## Gating (`perf/runner/gate.mjs`)

Only counts are gated: `commits`, `rowRenders`, `mountedRows`, `domNodes`. Timings appear in the
summary table and never fail a run, even if `budgets.json` lists one.

`perf/budgets.json` is `{ datasetSha, recorded, react19: { "<scenario key>": { <count>: n } } }`.
A scenario key is `<id>[.<harness variant>][.<data variant>]@<n>`, leaving out the default `full`,
for example `open@1000` or `typeDesc.nodesc@300`. `npm run perf:baseline` writes the median of
each count over the iterations, and refuses to write budgets if a self-check failed or a count
differed between iterations.

In guard mode, after the self-checks:

- Every count must repeat exactly between iterations.
- A count over its budget fails, naming `<scenario key>.<metric>`.
- A count more than 15% under its budget prints a notice to lock the improvement in with
  `npm run perf:baseline`.
- A `datasetSha` different from the budgets' gives the single failure `re-baseline required`.
- **Flat DOM:** `domNodes` for `open@3000` must be at most 1.5× `open@300`, whenever both ran. The
  list renders a window above 100 matches, so its DOM must not grow with n. This check needs no
  budget and applies on every React major.
- Results from a React major other than 19 are reported, not gated. Commit counts differ between
  majors (6 vs 7 for `open`), and CI measures React 19 only.

The gate's markdown (count table with budgets, timing table) goes to
`perf/results/guard-summary.md` and, in GitHub Actions, to the job summary.

**Report-only mode.** `PERF_COUNT_GATES=report` (or `--report-only`) turns count-gate failures and
iteration-to-iteration count differences into notices. The wiring self-checks still fail.
`.github/workflows/perf.yml` enforces count gates. The budgets were recorded on a Mac, and the
first CI run (ubuntu-24.04, Node 24, React 19) matched every budgeted count exactly, with no
variation across iterations. If a count ever differs between macOS and CI, set
`PERF_COUNT_GATES: report` on the workflow step while you re-baseline or drop that metric.

| Metric                                             | Status                     |
| -------------------------------------------------- | -------------------------- |
| `rowRenders`, `mountedRows`, `domNodes`, `commits` | enforced locally and in CI |
| timings (`*Ms`)                                    | reported, never gated      |

## Bundle size (`scripts/check-size.cjs`)

`npm run perf:size` gzips (level 9) and brotli-compresses (quality 11) every `dist/*.{js,cjs,css}`
and compares the sizes with `perf/size-budget.json`. It exits 1 when:

- a file is over its budget + max(3%, 512 B) in either encoding;
- a file has no budget entry, or a budgeted file was not built;
- `dist/utils.js` or `dist/utils.cjs` imports React (`from "react` or `require("react`, spaces
  optional), since `open-model-selector/utils` must stay importable from a Server Component;
- `dist/utils.js` or `dist/utils.cjs` contains a `"use client"` directive, which would turn the
  RSC-safe entry into a client module.

- `dist/index.js` is over its `minGzipCap` (17,900 B for 0.7.0; it was 17,444 B for 0.6.x), measured as the size after
  minifying with the pinned `esbuild` devDependency and gzipping at level 9. The cap has no slack
  and the check prints the measured value next to it.

`npm run perf:size -- --update` rewrites the budget from the current `dist/` and keeps `minGzipCap`
as it is: raising the cap is a human decision made by editing `perf/size-budget.json`. CI runs the check
after Build on the Node 24 / React 19 leg of `ci.yml` and in `perf.yml`.

## Baseline summary (0.3.1, 2026-12-08, Apple M1 Max)

Recorded before any source change. Sources: `perf/baselines/0.3.1-local-unthrottled.json`
(throttle 1) and `perf/baselines/0.3.1-local.json` (throttle 4), both profile mode, 5 iterations,
React 19.3.1, Chromium 159. Each cell is the median in ms, written `1× / 4×`. Typing cells are the
median per keystroke (`keyMs`, including the two quiet frames). The tooltip share is
`(full − noTooltip) / full` of open `readyMs`.

| n    | open `readyMs` | open, noTooltip | tooltip share | `typeShort` per key | `typeDesc` per key | `typeDesc` nodesc per key | `rerender` |
| ---- | -------------- | --------------- | ------------- | ------------------- | ------------------ | ------------------------- | ---------- |
| 300  | 95 / 228       | 97 / 212        | −1% / 7%      | 63 / 128            | 93 / 210           | 60 / 62                   | 9 / 27     |
| 1000 | 194 / 658      | 180 / 628       | 7% / 5%       | 107 / 371           | 162 / 553          | 63 / 108                  | 28 / 97    |
| 3000 | 480 / 1906     | 475 / 1908      | 1% / 0%       | 242 / 992           | not run            | not run                   | 85 / 314   |

- **First open is the largest single cost** and grows roughly linearly with n: about 0.5 s at
  n = 3000 unthrottled and 1.9 s at 4×. Every row mounts (`mountedRows` = n).
- **Per-keystroke cost is about half of first open** at each n (`typeShort` at 3000: 242 ms vs
  480 ms unthrottled, 992 ms vs 1906 ms at 4×). `gpt` still matches 220 / 734 / 2184 rows, so the
  list barely shrinks. React render time is a small part of it (Profiler `actualMs` about 6 ms per
  key at n = 3000, 4×, and `rowRenders` = 0 while typing): the time goes to the list's own
  filtering, sorting and DOM work.
- **Descriptions are what make `typeDesc` slow.** On `nodesc` data the same query matches 0 rows
  and costs 60–108 ms per key, against 93–553 ms with descriptions (98 and 313 matches).
- **`rerender` with fresh inline callbacks re-renders every row** (`rowRenders` = n, 1 commit):
  85 ms at n = 3000 unthrottled, 314 ms at 4×. Identical props render 0 rows.
- **The tooltip is not a measurable share of first open.** `full` vs `noTooltip` differs by −1% to
  7% of `readyMs`, inside run-to-run noise. The rows themselves are the cost.

## Harness validation (2026-12-08, Apple M1 Max, macOS 15 / Darwin 24.6.0)

Checks run against an early version of the harness, which bundled the fixtures in file order
(sizes past the deduped count cycled without shuffling). The counts differ slightly from the
generated datasets used since; the conclusions hold.

Setup: Node 26.13.0, Playwright 1.65.2 (Chromium 159.0.8154.6, headless), Vite 8.4.1, React
19.3.1 unless stated. Five runs per question. Values are listed per run in iteration order, or as
median (min..max).

**Profiling is active on React 18 and 19.** `profilingActive` is true on both majors.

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

**A 4× CPU throttle slows first open by about 2–4×.** These are profile-mode medians over 5
runs at throttle 1 and at throttle 4, variant `full`:

| n    | `openMs` 1× → 4×       | `readyMs` 1× → 4×      | `actualMs` 1× → 4×    |
| ---- | ---------------------- | ---------------------- | --------------------- |
| 300  | 44.1 → 145.7 (3.30×)   | 91.2 → 194.7 (2.13×)   | 20.1 → 45.1 (2.24×)   |
| 1000 | 125.2 → 478.4 (3.82×)  | 174.9 → 578.7 (3.31×)  | 40.8 → 130.9 (3.21×)  |
| 3000 | 388.0 → 1579.1 (4.07×) | 475.9 → 1848.1 (3.88×) | 112.9 → 399.5 (3.54×) |

At n = 300 the ratio is closer to 2×, because the two fixed quiet frames in `readyMs` are not
CPU-bound. `noTooltip` behaves the same way, from 2.07× (`readyMs`, n = 300) to 3.95×
(`openMs`, n = 3000).

**First-open counts are deterministic.** At n = 1000 they are identical in all 5 runs: `mountedRows` = 1000,
`domNodes` = 14344, `rowRenders` = 1000 and `commits` = 6 in every run. The same holds for every
count metric at every n, for `full` on both React majors and for `noTooltip` on React 19. The timings vary as usual:

- `actualMs` per run: 46.6, 52.7, 45.1, 31.3, 53.8
- `readyMs` per run: 174.2, 193.8, 177.5, 175.5, 178.1

**Readiness at n = 3000 finishes well inside the 10 s timeout.** `readyMs` per run:

| Throttle     | Run 1 | Run 2 | Run 3 | Run 4 | Run 5 |
| ------------ | ----- | ----- | ----- | ----- | ----- |
| none (guard) | 474   | 462   | 458   | 478   | 475   |
| 4× (profile) | 1877  | 1809  | 1884  | 1785  | 1848  |

**One guard iteration took about 7.8 s when it covered four scenarios.** That was 3 sizes × `full` × 4 scenarios, plus
a warm-up and a fresh context per size.

- React 19 iterations: 7926, 7842, 7804, 7876, 7832 ms.
- React 18 iterations: 7746, 7661, 7786, 7721, 7677 ms.
- Profile mode with both variants: about 15.4 s per iteration at 1× and about 25.8 s at 4×.

**The row counter discriminates.** With the popover open, `rerender()` with fresh inline
callbacks (today's code) gives `rowRenders` = n in all 5 runs at every n (300, 1000, 3000).
`rerender({ stable: true })` with identical props gives `rowRenders` = 0 in all 5 runs at every n.

- Both give 1 commit.
- React 19, n = 3000: `actualMs` is 49.1 with fresh callbacks and 3.7 with stable ones.

A wrapper around the memoised export would have read n in both cases.

### Implementation notes

- **Vite version.** `vite` is a direct devDependency at `^8.4.1`, the version Storybook and Vitest
  already install, so the harness shares their copy. Dependabot updates it together with the
  Vitest group.
- **React 18 aliasing.** The exact-specifier alias alone would bundle two react-dom copies on
  React 18, because React 18's `client.js` re-exports bare `react-dom`. So the config also aliases
  bare `react-dom` when the installed major is 18. This was verified by building and running on
  18.3.1.
- **`rerender` signature.** `rerender()` takes an optional `{ stable: true }`. This is the
  identical-props control for the row-counter check above, because functions can't be passed in through `page.evaluate`.
- **Datasets moved out of the page bundle.** The early harness bundled and cycled the fixtures in
  the page. The page now fetches the generated `data-<n>[-nodesc].json`, so the data is shared
  with the runner's `datasetSha` and can carry the `nodesc` variant.
- **`mount` is a self-check, not a scenario.** Its `rowRenders` = 0 check runs inside `open`, whose
  metrics also carry `mountMs`. `firstOpen` is now `open`, and `rerenderStable` stays as the row
  counter's negative control.
- **React import check.** `perf:size` matches `from "react` and `require("react` with optional
  spaces, so minified output is caught too.
