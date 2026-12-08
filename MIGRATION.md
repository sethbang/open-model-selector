# Migration guide

Upgrading `open-model-selector` from 0.4.x to 0.5.0.

How to use this file: find each row of the summary table that matches your setup and follow its link to the section. In that section, run the check under "Am I affected?"; if it matches, apply "What to do", and apply "Keep the old behaviour" only if you need the 0.4.x result back.

## Summary

| Change                                        | Who is affected | Effort          | Section                                                  |
| --------------------------------------------- | --------------- | --------------- | -------------------------------------------------------- |
| Model types                                   | Pending.        | none / one line | [#model-types](#model-types)                             |
| Provider names                                | Pending.        | small           | [#provider](#provider)                                   |
| Display names and context length              | Pending.        | none            | [#display-names-and-context](#display-names-and-context) |
| Created dates and "Newest" sorting            | Pending.        | one line        | [#created-dates](#created-dates)                         |
| Deprecation dates                             | Pending.        | none / one line | [#deprecation-dates](#deprecation-dates)                 |
| Prices for Vercel AI Gateway and Together AI  | Pending.        | none            | [#prices](#prices)                                       |
| Responses whose items can't be normalized     | Pending.        | small           | [#malformed-responses](#malformed-responses)             |
| Keyboard keys on the sort and filter controls | Tests only      | none            | [#toolbar-keyboard](#toolbar-keyboard)                   |
| Text alternatives in model rows               | Tests only      | one line        | [#row-text-alternatives](#row-text-alternatives)         |
| Theming the popover and tooltip               | Custom themes   | small           | [#portal-theming](#portal-theming)                       |
| Colours and Windows high-contrast mode        | Everyone        | none            | [#colors](#colors)                                       |

<a id="model-types"></a>

## Model types

### What changed

Pending.

### Am I affected?

Pending.

### What to do

Pending.

<a id="provider"></a>

## Provider names

### What changed

Pending.

### Am I affected?

Pending.

### What to do

Pending.

<a id="display-names-and-context"></a>

## Display names and context length

### What changed

Pending.

### Am I affected?

Pending.

### What to do

Pending.

<a id="created-dates"></a>

## Created dates and "Newest" sorting

### What changed

Pending.

### Am I affected?

Pending.

### What to do

Pending.

<a id="deprecation-dates"></a>

## Deprecation dates

### What changed

Pending.

### Am I affected?

Pending.

### What to do

Pending.

<a id="prices"></a>

## Prices for Vercel AI Gateway and Together AI

### What changed

Pending.

### Am I affected?

Pending.

### What to do

Pending.

<a id="malformed-responses"></a>

## Responses whose items can't be normalized

### What changed

Pending.

### Am I affected?

Pending.

### What to do

Pending.

<a id="toolbar-keyboard"></a>

## Keyboard keys on the sort and filter controls

### What changed

The Enter, ArrowUp, ArrowDown, Home and End keys now stay with the sort button, the type filter chip and the items in the filter menu. Before, the list handled these keys for every control inside the popover. Pressing Enter on the sort button or the filter chip selected the highlighted model and closed the popover. Arrow, Home and End keys on those controls moved the highlighted row. Now Enter on the sort button toggles the sort, Enter on the chip opens the filter menu, and Enter on a menu item applies that filter. The popover stays open and `onChange` does not fire. The highlighted row does not move.

### Am I affected?

Only if your tests or your users relied on the old behaviour: a test that presses Enter on the sort button or the filter chip and expects `onChange` to fire. Search your tests for key presses on those controls. If you find none, you are not affected.

### What to do

Nothing for normal use. To select the highlighted model from the keyboard, press Enter while focus is in the search field. In a test, focus the search field before you press Enter.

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
