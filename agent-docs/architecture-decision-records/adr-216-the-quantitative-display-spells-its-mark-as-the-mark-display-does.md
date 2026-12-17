---
status: Accepted
summary: "The quantitative display spells its mark as the mark display does: `mark` (`bar`, `point`, `line`, `span`), `y` picking the stored summary, one `size`, and `extent`, all in the plot vocabulary"
---

# ADR-216: The quantitative display spells its mark as the mark display does

## Status

Accepted (2026-10-07). Amends
[ADR-174](adr-174-a-quantitative-plot-names-its-mark.md)'s `heatmap`. Amended by
[ADR-238](adr-238-every-display-speaks-vega-lite.md).

## Context

ADR-174 gave the quantitative display `mark` and `interpolate` "in the mark
display's and Vega-Lite's words", and three of its words were still its own.
`heatmap` named what the mark display draws as a `span` under a color scale
(ADR-113's amendment), so `marks: [{ mark: 'heatmap' }]` was refused where
`mark: 'heatmap'` loaded. `scoreField` named what every mark spells
`encoding.y`, and ADR-178 had already removed it from Manhattan for that
reason. `size` was a point's diameter and `lineWidth` a line's width, where a
mark has one `encoding.size` read by whichever mark draws. `summaryScoreMode`
offered `avg` where every aggregate says `mean`. And none of `mark`,
`interpolate`, `size` or `origin` was in the plot vocabulary, so the most-used
quantitative display's plot type could not be changed through Edit plot or the
agent's `plot`, though the Plot type menu wrote it.

## Decision

- **`mark` is `bar`, `point`, `line` or `span`.** `renderingOf` draws a `span`
  as the density strip, and `markOf` reads v4's `density` as one. No lift for
  `heatmap`: it shipped in v5 betas alone, and the in-tree configs, specs and
  guides move by hand.
- **`y` is the field plotted**, a `featureField` defaulting to `score`, in
  the plot vocabulary already for MAF's X-Y plot; the slot table is
  `yFieldConfigSchemaFields`. No lift for `scoreField`, a v5 spelling.
- **`size` is one `maybeNumber`**: a point's diameter and a line's width, unset
  drawing 2 px and 1 px. v4's `lineWidth` lifts into it. The point-size and
  line-width menus both write it and reset to unset.
- **`summaryScoreMode`'s `avg` is `mean`**, the enum's and the code's word; a
  v4 config's `avg` lifts in the schema's `preProcessSnapshot`. The menu label
  stays "Average".
- **`mark`, `interpolate`, `size` and `origin` join `PLOT_VOCABULARY`**, each
  with its line.

`y` picks the stored summary as the mark display's does: `score`, `minScore` or
`maxScore` (ADR-123). A feature adapter reads `score` for any of the three, a
raw record answering its score for each. `y` is a fetch key as written, so a
summary pick refetches. `extent` (`'min-max'` or `'none'`, Vega-Lite's boxplot
word) says whether the bin's min-to-max span is drawn; the single-source display
defaults to `min-max`, the multi track and GC content to `none`. v4's
`summaryScoreMode` lifts onto `y` and `extent` through the display's `retired`
spellings (`LinearWiggleDisplay/retired.ts`), which also reach the slot inside a
v4 `renderers` block. The menu's "Bin summary" radio reads Mean, Minimum and
Maximum, writes `y`, and hides while `y` names another field; "Show min and max"
is a checkbox. `encoding.size` is a point's diameter and `encoding.strokeWidth`
a line's width, each a `WiggleSize` whose bare number is its `value`; neither
maps a field. The density strip's mark is spelled `rect` (ADR-238).

## Consequences

- Edit plot on a quantitative track shows and takes `mark`, `interpolate`,
  `y`, `size`, `origin` beside `rows`, `rowColor`, `color` and `scales`; the
  mark display's plot gains `origin`, which it declared already.
- `WiggleScoreConfigMixin` no longer carries `size`; the quantitative display
  reads it beside `lineWidth`, both off the one slot.
- A v4 config with `lineWidth: 3` draws its points 3 px wide too once
  switched to points, since the mark has one size.
- The internal rendering names (`xyplot`, `density`, `scatter`) stay, as
  ADR-174 kept them.

## Rejected alternatives

- **Moving the wiggle display onto `marks[]`**: "not now" on 2026-09-30,
  declined in [ADR-227](adr-227-the-wiggle-display-keeps-its-shapes-and-shares-render-cores-kernels.md).
  This ADR converges the spelling, not the renderer.
- **A separate `lineWidth` beside `size`.** Two sizes for one mark, where
  the mark display reads one.
