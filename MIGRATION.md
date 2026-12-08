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
| Text alternatives in model rows               | Pending.        | one line        | [#row-text-alternatives](#row-text-alternatives)         |
| Theming the popover and tooltip               | Pending.        | small           | [#portal-theming](#portal-theming)                       |
| Colours and Windows high-contrast mode        | Pending.        | none            | [#colors](#colors)                                       |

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

Pending.

### Am I affected?

Pending.

### What to do

Pending.

<a id="portal-theming"></a>

## Theming the popover and tooltip

### What changed

Pending.

### Am I affected?

Pending.

### What to do

Pending.

<a id="colors"></a>

## Colours and Windows high-contrast mode

### What changed

Pending.

### Am I affected?

Pending.

### What to do

Pending.
