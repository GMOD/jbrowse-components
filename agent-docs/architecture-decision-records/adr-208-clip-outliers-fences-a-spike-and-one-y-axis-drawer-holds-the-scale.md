---
status: Accepted
summary: "Clip extreme outliers stops an open axis end only at a fence (`fenceOutliers`), and the Score submenu and its dialogs become one Y axis... drawer that writes `scales.y` live. Amends ADR-179, ADR-182 and ADR-183."
---

# ADR-208: Clip outliers fences a spike, and one Y axis drawer holds the scale

## Status

Accepted (2026-10-04). Amends ADR-179, ADR-182 and ADR-183. Amended by
[ADR-238](adr-238-every-display-speaks-vega-lite.md): the y fence is
`encoding.y.scale.fenceQuantile`.

## Context

The axis is the output of the quantile, `zero`, the pinned ends, the group and
nice-rounding, and the Score menu spread those across two radio submenus, two
checkboxes, three dialogs and the Show menu, showing neither what each did nor
the data it acted on.

Measured in the dev app on volvox, Start axis at 0 worked: MultiWig over ctgA
went from 0–300 to 20–300. That is the whole effect there, because coverage
climbs from about 27 over the contig's first bins and the axis spans the values
in view, as Vega-Lite's `zero: false` and ggplot2's data-range limits both do.
It moves nothing where the values reach or cross 0, most ChIP, RNA and coverage
BigWigs, or where a pinned min overrides it, since `getNiceDomain` applies a
pinned end after `zero` (`packages/wiggle-core/src/scale.ts`). None of that was
visible.

At the wiggle default of 0.99, MultiWig autoscaled to the quantile ends
118–266, niced to 0–280, while its tallest bin reached about 303, so five bins
wore red strips for standing 8% over the axis. A quantile removes its share of
whatever is in view whether or not anything there is unusual, which ADR-179's
coverage amendment had already found.

## Decision

**The quantile fences the extremes rather than replacing them.**
`fenceOutliers` takes the extremes in view, the `quantileExtent` ends and
`zero`: an end stays at its extreme unless that would stretch the axis past
twice the span the quantile ends draw, 0 included where the axis reaches it,
and then stops at the fence. With `zero` on and one-signed data that is
`min(max, 2 × q)`. Quantile ends that meet span their own size, as a flat
domain widens in `getNiceDomain`. `autoscaleDomainFromSpans` (wiggle and the
mark display) and `computeVisibleCoverageDomain` (the coverage band) call it,
each stating `zero`. Color ramps and Hi-C keep clipping at the quantile
itself: a saturated color hides nothing its key does not say, where a cut bar
loses its height and wears red, and Hi-C's 0.95 wants the saturation.

**On a log axis the top's fence is measured in log2** (2026-12-24,
`logTop`): as far above the positive values' upper quantile as their lower
one lies below it, and never under one doubling. Twice the quantile is one doubling there, which cut ENCODE's
BRCA1 ChIP peak of 460 at 16. The span is the values' own, not the drawn axis's,
since one empty bin puts the bottom at 1, above most of a p-value track. The
bottom is not fenced.

**On a signed log axis both fences are measured in symlog's own units**
(2027-01-02, `fenceSymlogOutliers`): `fenceOutliers` over the quantile ends put
through the scale's transform at its `constant`, and the answer put back. One
spike still leaves the values under it half the axis, now half of a log-like
one, so on data of one sign the top is `q × (2 + q / constant)`, about 33 times
the quantile `q` at the default constant. It had kept the linear fence, with no
reason recorded, so picking Signed log for a tall peak raised the axis by
nothing: five bins of 1000 over a background of 0 to 9 drew to 18 on both, and
draw to 300 now. Each sign takes the same rule from its own quantile. The
default constant is a thousandth of the domain, which the fence sets, so the two
are solved together. Because the transform bends toward 0, an axis that reaches
0 cuts nothing the linear fence keeps, and a large `constant` approaches the
linear fence. The constant is the one the display's own range would draw with: a
pinned end or a shared axis that widens the domain flattens the curve after the
fence is set, as neither moves the linear or log fence.

A wiggle heatmap keeps the linear fence on a signed log scale
(`wiggleAutoscaleViews`), for the reason color ramps clip at the quantile: a
saturated color hides nothing its key does not say, and the wider domain paled
every row to make room for one peak. Its log scale keeps `logTop`. A mark
display's color ramp resolves its own domain and never read this fence.

The coverage band's opt-in clip keeps the linear fence on every scale. It has
its own function over covered bins (`computeVisibleCoverageDomain`), which reads
no scale type, and following symlog alone would leave its log axis the tighter
of the two; both should move together if either does.

**One row, one drawer widget, one config object.** Every control in the old
submenu wrote `scales.y`, so one row, Y axis..., opens `ScoreAxisWidget` in the
side drawer, beside the view rather than over it, and each control writes the
slot as it changes, so the plot answers while the reader watches:

- Scale (linear, log, symlog); Min and Max, debounced 300 ms and flushed on
  blur or close, held back while the text is not a number rather than read as
  empty. An empty one shows where `autoscaledDomain` put that end
  (`auto (280)`).
- Include 0 (`zero`) and Clip extreme outliers (`domainQuantile`), both moving
  only an end nothing fixes (`zeroApplies`, `followsData`), so both leave the panel
  once Min and Max are set or where the adapter bounds its scores, as GC content
  does at 0 and 1; Include 0 also on a log axis. Include 0 and the guides are offered where the scale
  rules a band (`scoreRulesDrawn`), which a density plot does not.
- Share axis with, the peer list `autoscaleWith` writes; Grid lines; Reference
  lines, each row writing once every row reads.
- Reset to defaults writes `baseDisplayConfig`'s `scales.y` back whole, so an
  admin's declared axis survives.

Each write calls the track's `persistConfigurationNow()`, so undo steps one
edit at a time. The display is a `safeReference`: hiding the track or closing
the view empties it, and the widget says so. The menu row's label names no
setting ("Y axis..."). The coverage band's row is Coverage axis..., beside its own
Color alleles above...; a density plot's is Score range.... Summary score mode
moves under Resolution, the other setting about how bins are read.

The wiggle plugin registers the widget through
`@jbrowse/wiggle-core/scoreAxisWidget`, a subpath that keeps its React out of
the package entry; alignments and the mark display open it by name, and every
product bundling either bundles wiggle.

The Y axis drawer applies each change at once. A submenu, a hybrid and the
Settings form (ADR-252) are declined as worse. Range folds into Scale beside
Grid lines, and Reference lines is a section with its add button in the heading.
A control that cannot act leaves the panel rather than greying out under a
reason. The explanations live in the header's help, and a line's color is a
swatch. The fields and line rows follow a write from off the panel, such as an
undo or Reset. The outlier fence clips
only extreme outliers, not a slight deviation.

## Consequences

- A wiggle plot with no spike draws to its extremes with no strip. A spike
  leaves the values under it at least half the axis, where the quantile gave
  them all of it. The coverage band's default stays 1; its opt-in Clip extreme
  outliers fences, the rule ADR-179 declined as the band's default because a
  pile-up wider than 1% of the view escapes it.
- `makeScoreSubMenu`, `makeScaleTypeSubMenu`, `makeClipOutliersItem`,
  `makeSetMinMaxScoreItem`, `makeAutoscaleGroupItem`, `makeSetScoreRulesItem`,
  `makeCrossHatchItem`, `ScoreSubMenuOptions` and `SetMinMaxDialog` leave
  `@jbrowse/wiggle-core`, which nothing in the tree or the sibling plugin
  checkouts imported; `makeScoreAxisMenuItem` and the three row labels arrive.
  `computeAutoscaleDomain` takes `zero` as a required fourth argument.
- The docs' click paths name the panel's controls (`Y axis... → Range`), and
  the spec recipe writes one step per `scales.y` member.

## Rejected alternatives

- **A switch: the quantile once the max passes k times it, else the
  extremes.** As a pan carries the max across the threshold the axis jumps by
  that factor; the fence is continuous in the data.
- **A log axis autoscaling over positive values alone**, so an empty bin no
  longer floors it at 1. Built and captured 2026-12-24: a BRCA1 p-value track's
  background, down to 1e-5, became a solid block under its peaks, and SKBR3 and
  COLO829 coverage spent a decade or more below 1 on nothing. A reader who wants
  values under 1 types a Min.
- **The extremes by default, Clip outliers opt-in** (IGV's default). ADR-179
  rejected it as "No automatic clipping": a spiky BigWig reads as flat out of
  the box.
- **Unticking 0 fits the bulk of the data**, the lowest 1% or 5% left out. It
  needs a threshold nobody can defend, and puts red strips on ordinary data,
  the complaint this decision answers. No grammar trims automatically; a
  reader who wants the bulk types a Min, ggplot2's `coord_cartesian`.
- **Include 0 inside the Set min/max dialog** (this branch's first answer). It
  seated the conflict beside the fields without removing it, Clip outliers had
  the same conflict and stayed behind, and applying on Submit hid what the box
  did.
- **Include 0 back in the menu beside Clip outliers**, a reviewer's answer to
  that. It kept the mix of submenus, checkboxes and dialogs Colin called a
  mess.
- **A modal Y axis dialog with OK, Cancel and Apply.** It covers the track it
  edits; the drawer sits beside it, so each change shows at once.
- **A preview line, "with 0: 0 – 300 · without 0: 20 – 300".**
  `autoscaleRange` already has `zero` inside the fence, so the flipped arm is
  wrong exactly when a spike is in view.
- **A Min field choosing auto, 0 or a number.** `zero` is symmetric, raising a
  negative maximum to 0 as well, and is Vega-Lite's word.
