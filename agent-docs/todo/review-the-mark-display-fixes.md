---
name: review-the-mark-display-fixes
description: "Checks owed on the mark display fixes of 2026-12-24: the browser goldens were not run, the smoothed line's break rule was tuned without a real capture track, and the edits made after the reviews had no second reader."
metadata:
  area: mark-display
  category: ready
  order: 5
  first_move: "from `products/jbrowse-web`, run `node browser-tests/runner.ts --filter='Mark Display' --backend=canvas2d` on a fresh build and read the `mark-lines` and `mark-line-threshold-*` diffs before any `-u`"
---

# Review the mark display fixes

The commits are `7868256472..428e9cc4df`. The full jest run, types, lint and docs
checks passed, and three reviewers tried to break them. What nobody has done is
below, most likely trouble first. Delete each part as it is ruled on.

## Run the browser goldens

A line now stands in from the axis ends by half its stroke, as a rule does
(`valueInsetPxOf` in `markAutoscale.ts`). `mark-lines` and the two
`mark-line-threshold-*` goldens should move by a pixel or two and nothing else.
`mark-bars-linear-line` should not move, since bars keep the full height. A
larger shift, or one in a plot with no line, is a bug.

The published `methylation/hg002_imprinted_smoothed` figure predates this. Its
dots at 0% and 100% are cut in half there, so reshoot and push it.

## Try the smoothed line on a real capture or exome track

`seriesGapBp` (`packages/core/src/util/pathSeries.ts`) decides where a line behind
a `window` step breaks, from two tuned numbers, `SPACINGS_A_GAP` and
`SPREADS_TO_A_GAP`. It was measured on CpG sites, simulated SNPs and evenly
spaced windows with holes. Capture targets were only simulated: at 10 rows an
exon under `[-10, 10]` the line breaks at 175 of 198 introns, where the rule
before these commits broke at 24.

Open a real one and decide whether a wide frame should bridge introns. `gapBp`
on the mark overrides the rule, so the question is the default.

Rows that abut but differ greatly in length, as in a run-length bigWig, break on
both sides of a long row though no base is missing. The rule before did too.

## Look at links in a stretch shown twice

`linkOwners.ts` gained the most code here: it turns a record round to stand on
the foot its region holds, and draws one copy per pair of regions. Judge whether
that is worth keeping, then look at each of these:

- `ctgA:0-1000` beside `ctgA:500-1500`, and a circular genome shown for more than
  one turn: every arc has both its feet, and none is drawn twice.
- Links with a `y`: the axis now counts a link when either foot is on screen, so
  it can rescale on a pan where it did not.
- A translocation written as one record draws only from the end that has the
  record. This is a limit, not a fault: the other contig fetches nothing to draw.

## Have someone else read the edits made after the reviews

Each is small. The first two have tests.

- `isInSession` (`packages/core/src/util/sessionServices.ts`), which `amendStep`
  and the multi-row display's rows dialog check. Does anything else a display
  does by itself need it? `decideDefaultPlot`'s `openMarkPlotDialog` branch is the
  one to try.
- `toBinEdges` (`markRequest.ts`) lost its rounding tolerance, so a fractional bin
  width may read one bin more than it needs.
- The y axis holds its inset to half a row (`valueScales` in
  `markResolveViews.ts`), which matters only for rows shorter than a stroke.
- `captureTeardownNoise` (`packages/display-test-utils`) now files a display's
  missing track under `thrown`. Check that it hides no real failure.

Save track data was never run end to end past a circular origin, or from a BAM,
VCF or GFF3 file (`MarkGetDrawnFeatureIds.ts`). A `pileup` beside a `bin` was not
tried either.

## Fix or file what the reviewers saw and left

All of these were there before the commits.

- Undo and redo do not restore the order of `activeWidgets`, so the wrong side
  panel can come forward.
- Undoing the close of a view brings its feature panel back with no view, track
  or display.
- Save track data saves features that have no `y` value, which the plot does not
  draw.
- The quantitative display cuts points and lines at its axis ends, as the mark
  display did. ADR-227 keeps its shapes apart, so read that first.
- Closing a track or switching its display by hand logs 1 to 9 dead-node
  warnings, as undoing a track's opening does. ADR-069 records why detaching
  them is not the fix.
