---
status: Accepted
summary: "An unpinned end of a value scale or color ramp follows one number, `domainQuantile` (1 means the loaded extremes), replacing `autoscale`, `numStdDev`, `numQuantile` and `localsd`; the Score menu's Autoscale radio becomes a Clip outliers checkbox"
---

# ADR-179: An open scale end follows one quantile

## Status

Accepted (2026-09-26). Amended by
[ADR-208](adr-208-clip-outliers-fences-a-spike-and-one-y-axis-drawer-holds-the-scale.md):
below 1, `scales.y`'s quantile fences the extremes rather than replacing them.

## Context

`scales.y` chose what an unpinned end follows through an enum and two numbers:
`autoscale: local | localsd | localpercentile`, `numStdDev` for the second and
`numQuantile` for the third. [ADR-175](adr-175-a-color-ramps-open-end-follows-the-data-as-y-does.md)
had just given the color ramps the same pair less `localsd`. Two spellings of
one policy, three slots for one number, and a mode no grammar has: `localsd`
is a mean-plus-sigma band that assumes a bell around the mean, on data
(coverage, copy number, conservation) that is one-sided and spiky, which is
what the percentile was added to handle.

The grammars were checked before the spelling was chosen. ggplot2 has
`limits` and `oob` (`oob_censor`, `oob_squish`, `oob_keep`) and no automatic
robust domain: a reader computes `quantile(x, .99)` and pins it. Vega and
Vega-Lite have `domain`, `domainMin`, `domainMax`, `domainMid`, `domainRaw`
and `clamp`; their "quantile scale" is a discrete range over quantile
boundaries, a different thing. Observable Plot the same set. GenomeSpy,
Gosling, IGV and pyGenomeTracks pin or take the extremes. So no grammar
names this policy, and a genome browser needs one: a BigWig with one
repeat pile-up draws as a flat line under the plain extremes, and a track
that starts that way reads as broken.

## Decision

**One number, `domainQuantile`, beside `domainMin`, `domainMax` and
`domainMid`**, on `scales.y` and on every color ramp (FeatureColor,
MarkColor, AlignmentsColor, HicColor). `1` follows the loaded values'
extremes; below it each sign's magnitudes are clipped at that quantile,
anchored at 0, so a sparse minority tail stays visible and all-positive data
keeps its bottom at 0. The value clipped above that draws at the top, which is
ggplot2's `oob_squish` and Vega's `clamp`.

**One rule, `quantileExtent`** (`@jbrowse/core/util/quantileExtent`, the
renamed `rampExtent`): the nearest-rank quantile by quickselect, exact where
the histogram `scales.y` used to walk collapsed skewed data into its bottom
bucket. Hi-C's contact counts went through the same quickselect at a floor
rank, one rank lower for most counts; since 2026-09-26 they take this rule's
rank through `quantileOf`. The wiggle
family, the mark display, the coverage band and every ramp read it; the
coverage band clips the peaks of the bins in view and gains the option, having
offered only `local` and `localsd` before.

**`localsd` and `numStdDev` are gone.** A v4 session's `autoscale` lifts to
`domainQuantile`: `localpercentile` to 0.99, the others to 1. The v5-beta
spellings (`scales.y.autoscale`, `numQuantile`, the ramps' `autoscale`) lift to
nothing and fail loudly, since every one of those objects is `closed`; Hi-C's
retired `useColorPercentile` checkbox lands on `domainQuantile`.

**Defaults stay the display's**: the wiggle plot at 0.99 and the Hi-C color at
0.95, the coverage band, the mark display and the other ramps at 1. The Score
menu offers **Clip outliers**, a checkbox that writes the display's declared
quantile where that is below 1 and 0.99 otherwise, and 1 to turn it off;
Hi-C's "Emphasize faint contacts" is the same checkbox under its own name.

### The comparative ramps take no quantile

SyntenyColor, on the synteny views and the multi-way display's `ribbons`,
declares no `domainQuantile`. Its open end is the widest span the view has seen,
each fetch's extremes unioned and only widening so a pan rescales nothing, which
leaves no values to rank. `domainMin` and `domainMax` pin a ramp one outlier
stretches, and picking the field again forgets the span.

### The coverage band stays at 1

The coverage band's quantile is 1; the Coverage menu's Clip outliers writes 0.99
for a reader who wants the cut. Depth is autocorrelated along the genome, so a
quantile's 1% is one stretch, the tallest hump: at 0.99 the red strip
([ADR-183](adr-183-a-bar-the-axis-cut-wears-a-red-strip.md)) stood on 24% of 300
bp views and 52-65% of 1-10 kb views of volvox-sorted, which holds no pile-up.
It also cuts a pile-up only while the pile-up covers under 1% of the covered
bases in view. v4's SNPCoverage display followed the max, as IGV and
pyGenomeTracks do. Where a quantile runs, it runs over the covered bins' peaks,
so a sparse window does not clip to nothing.

The mark display, and Manhattan with it, keeps 1: a plot built on purpose is
often about its outliers, a genome-wide hit or a high-QUAL call, and a point
clipped to the top edge reads as a value sitting there.

A Tukey fence, Q3 + 3·IQR, is declined: it cut nearly every peak of ChIP-like
coverage, where the tall values are the signal. `min(max, 2 × the 0.99
quantile)` keeps the quantile's blind spot, so it is not the band's default
either; it is the fence
[ADR-208](adr-208-clip-outliers-fences-a-spike-and-one-y-axis-drawer-holds-the-scale.md)
applies once Clip outliers is on.

### 0 belongs to the axis, not the quantile

Below 1, each open end clips its own tail among the values on its side of 0:
data with both signs clips each sign, and data with one sign clips both of its
ends, so a color ramp over MAPQ, GC or QUAL at 0.99 does not run from 0. A
linear or symlog axis starts at 0, since `getNiceDomain` adds it
(`scales.y.zero` since
[ADR-182](adr-182-an-axis-reaches-0-unless-its-scale-says-otherwise.md)), and
the coverage band and Hi-C pin it themselves. Vega-Lite keeps 0 on its own
`zero` property, on for x and y and off for color. seaborn's two-tailed quantile
over all values is rejected: it erased a 0.5% deletion tail in the probe. A
quantile under 0.5 reads as 0.5, where the ends meet.

## Consequences

- `valueScaleSchema({ domainQuantile })` takes a number, not modes; the
  `ScoreScaleModel` interface carries `domainQuantile`, `clipQuantile` and
  `setDomainQuantile`, and `AutoscaleModel` is gone.
- `ScoreStats` is the two extremes; the mean and standard deviation, and the
  coverage sidecar's per-bin sums, are not computed or shipped any more.
- `jb2export` drops its `autoscale:` modifier; `scales.y.domainQuantile=0.99`
  is the slot path, as for any slot.
- The exact quantile moves a clipped axis by up to a thousandth of its range
  against the histogram, so the wiggle figures captured under
  `localpercentile` may drift by a tick; the weekly sweep refreshes them.
- The figures that named `localsd` or `local` (`bigwig/whole_genome_coverage`,
  `multiwig/cluster_dialog`, the three `qc/smn_*` coverage bands, `sv/cnv`)
  and the one that clicked the radio (`alphagenome/variant_difference`) are
  re-shot in the landing.

## Rejected alternatives

- **Keeping the enum with `localsd` dropped** (`autoscale: local |
  localpercentile` plus `numQuantile`): two slots and an enum for one number,
  where the enum's two values are `1` and `< 1`.
- **No automatic clipping**, the pure ggplot2 form: the wiggle default becomes
  the extremes and a spiky BigWig reads as flat out of the box, with the pin as
  the only remedy. The default that survives one spike is the reason the slot
  exists.
- **A radio over presets** (extremes, 99th percentile, 95th): a config holding
  0.9 would tick nothing, and the labels would name numbers the config may not
  hold. A checkbox says the one thing a reader decides.
- **Keeping the histogram for `scales.y` and quickselect for the ramps**: two
  implementations of one rule, one of them approximate on the data the rule is
  for.
