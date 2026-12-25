---
name: review-the-mark-display-fixes
description: "What is left of the checks on the mark display fixes of 2026-12-24: the suite has no goldens in the store, a line breaks beside a long run-length row, and a link plot's axis on a pan has not been looked at."
metadata:
  area: mark-display
  category: ready
  order: 5
  first_move: "in `packages/core/src/util/pathSeries.ts`, measure a spacing from one row's end to the next row's start rather than start to start, and see what `pathSeries.test.ts` says"
---

# Review the mark display fixes

The commits are `7868256472..428e9cc4df`. Delete each part as it is ruled on.

## Break a line on missing bases, not on a long row

`seriesGapBp` (`packages/core/src/util/pathSeries.ts`) reads spacings start to
start, so in a run-length bigWig a line behind a `window` step breaks on both
sides of a long row though no base is missing.

Breaking at introns is the default to keep. On NA12878 exome depth over
`chr17:42.9-43.4M`, in 10 bp bins under `[-10, 10]`, the line breaks at 124 of
174 holes, those wider than the frame's 200 bp. Bridged, it draws a level across
introns that hold no reads, 100 to 400 deep under `[-50, 50]`. `gapBp` on the
mark bridges where someone wants that.

## Look at a link plot with a `y` on a pan

The axis counts a link when either foot is on screen, so it can rescale on a pan
where it did not before.

## Decide whether the suite gets goldens

`browser-tests/snapshots.lock` names none for `Mark Display`, and the runner
writes a missing golden and passes, so a run of that suite compares nothing. The
2026-12-24 fixes were checked by capturing the suite at both ends of the range on
one machine: only `mark-lines` and the two `mark-line-threshold-*` moved, by a
pixel at each axis end, on Canvas2D and WebGL.

## Points and lines cut at the quantitative display's axis ends

The mark display had the same fault. ADR-227 keeps the quantitative display's
shapes apart, so read that first.
