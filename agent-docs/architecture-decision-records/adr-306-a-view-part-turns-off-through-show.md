---
status: Accepted
summary: "A view's parts take ADR-238's rule: each turns off through `show` on an object named for it (`header.show`, `importForm.show`), every flat v4 name lifts through one `respelled` table per view, and a test refuses a new boolean named for a verb (`hideHeader`) or `…Visible`"
---

# ADR-306: A view's part turns off through `show`

## Status

Accepted (2026-12-23). Extends
[ADR-238](adr-238-every-display-speaks-vega-lite.md) from displays to views.

## Context

Displays turn a part off through `show`. Views kept flat booleans, in both
senses: the linear genome view had `hideHeader` beside `showCenterLine`, and the
breakpoint split view called the same header `showHeader`. `jbrowse validate`
said nothing about an old view key.

## Decision

| View | v4 | Now |
|---|---|---|
| LinearGenomeView | `hideHeader`, `hideHeaderOverview` | `header.show`, `header.overview.show` |
| LinearGenomeView | `hideNoTracksActive` | `emptyMessage.show` |
| LinearGenomeView | `showCenterLine`, `showCytobandsSetting`, `showTrackOutlines` | `centerLine.show`, `cytobands.show`, `trackOutlines.show` |
| BreakpointSplitView | `showHeader` | `header.show` |
| CircularView | `hideTrackSelectorButton`, `disableImportForm` | `trackSelectorButton.show`, `importForm.show` |
| CircularView, SpreadsheetView | `hideVerticalResizeHandle` | `resizeHandle.show` |

- **A part with a fixed default is a closed config object**, `viewPartConfigSchema`
  or the linear view's header. One that starts from this browser's last choice is
  an MST model, as `translation` is: a config object leaves a default out of the
  snapshot, and a shared session has to carry its author's choice. `null` resets
  either kind. The `lgv-*` keys keep their names.
- **`header.show` off hides the overview too**, and each keeps its own setting.
- **The old names are data**: a `respelled` table on the view's launch keys. The
  partition lifts them with the displays' `applyRetiredSpellings`, so a new
  spelling wins only for the member it writes. The validator, the JSON schema and the v4 migration table
  read the same table. `showGridlines` and `colorByCDS`, which the linear view
  lifted by hand, moved into it.
- **The linear view keeps v4.3.0's getters and setters for its header, message,
  center line, ideogram and outlines**, bar the raw `showCytobandsSetting`. The
  multilevel-linear-view2 plugin reads `hideHeader`, and a missing getter
  reads as "shown" with no error. The circular and spreadsheet names had no
  setter and no reader, and went.
- **The session's highlights and the embedded menu bar follow**:
  `highlightBands: { show, labels: { show } }` for `highlightsVisible` and
  `highlightLabelsVisible`, and `menuBar: { show }`. No stable release wrote
  these, so none lifts. The session keeps its `highlightsVisible` getters and
  setters, which the MSA and Protein3d plugins read.
- **`disableAddTracks` stays**: it is a permission core's guards ask for, and
  v4 embeds pass it.
- **A behavior turns off through `enabled`, on an object named for it**
  (2026-12-27): the root config's `analytics.enabled` and the BED adapters'
  `geneHeuristic.enabled`, with `formatAbout.uris.show` for the locations the
  About dialog prints. v4's `disableAnalytics`, `disableGeneHeuristic` and
  `hideUris` are `retired` on their schemas with the value inverted, and
  `renamedBooleanSlots.test.ts` loads a config, a saved session and a share
  link in the old names.
- **`scripts/switchNames.ts` finds a boolean named for a verb, `…Visible` or `…Hidden`**,
  on a view, the session or a display, and `configSpellingRulings.test.ts` fails on one without
  an entry in `SWITCH_NAME_RULINGS`.

## Rejected

| Proposal | Why not |
|---|---|
| A name built on "no tracks", or `placeholder`, for `emptyMessage` | The first is no clearer beside `tracks`; the second also names a text box's hint |
| `ideogram` for `cytobands` | The menu says ideogram, but the assembly slot, the adapter and the `lgv-showCytobands` key all say cytobands |
| `header.cytobands`, under the overview that draws them | `cytobands` starts from a stored choice and the header does not |
| `highlights: { show, items }` | `session.highlights` is a list plugins read and write |
| `overview` beside `header` | The strip draws only with the header, so it nests under it |
| Keeping "vertical" in `resizeHandle` | Each view has one handle |
| A bare boolean (`header: false`), or `null` | A part turned off by its value loses its other settings, and `null` resets (ADR-238) |
| Lifting in each view's own `preProcessSnapshot` | It runs before the partition unwraps v4's nested `init`, so an old key there was dropped |
| `interactiveOverlay`, `linkViews`, `scalebarOnly`, `minimized`, `pinned` as parts | Each is a mode or state: the overlay's curves draw either way |
| `onlyDisplayRelevantRegionsInCircularView` as a part | It filters which regions the circle lays out |
| `axis.grid.show`, `rows.axis.tree.show` and the like for the bare `axis.grid`, `axis.labels`, `rows.axis.tree`, `rows.axis.labels` | Vega-Lite's spelling, and none has other settings to lose when off |
| `strand: 'both' \| 'forward' \| 'reverse'` for the search adapters' `searchForward` and `searchReverse` | Two switches that are both on by default, which the search panels draw as two checkboxes; only both-off is useless |
| `enabled` on `scrollZoom`, `numberGrouping`, `developerMode`, `navigation.follow`, `forceLoad` | Each is already positive and holds nothing else |
| An ESLint rule in place of the schema test | It would miss launch keys, and would flag adapters and root config, which the rule does not cover |

## Consequences

- A session saved by v5.0.0 opens in rc.2 with these parts at their defaults.
