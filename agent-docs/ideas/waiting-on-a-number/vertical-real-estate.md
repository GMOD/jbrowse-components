---
name: vertical-real-estate
description: Nested scroll surfaces (page, per-track, genome pan) fight the expectation of an easily scrollable page, and the lever that pays most is shrinking vertical footprint rather than making nested scroll nicer.
---

# Vertical real estate and the scrolls within scrolls

The horizontal axis carries the genome; the vertical is stacking overhead, so
shrinking footprint beats making nested scroll nicer. Rank: everything fits;
summarized until it fits; scroll, made clean. Plain wheel, zoom and horizontal
pan are already separated (`wheelZoom.ts`, `scrollLatch.ts`), and per-track
scroll is synthetic on purpose, since native overflow gave double, flickering
scrollbars. The number it waits on: which nesting users actually hit. A proxy,
26 figure live links at 1440 x 789 (2026-12-22): 13 ran past the window, 8 of
the 10 with four or more tracks, and 2 had a track scrolling its content.

## Lever A: a height allocator

Built as `useFitTracks` in `packages/app-core/src/ui/App`, one split per scroll
port. Left out: synteny bands, dotplots and circular views keep the height they
store, since theirs has no unsaved counterpart.

## Lever B: reclaim chrome

Label bars, headers, handles and gaps are paid per track with no information
lost by thinning them. With the tracks fitted this is what is left to win: in a
seven-track session on a 789 px window the tracks get 340 px, the labels 218 and
the pinned headers 113. Candidates: fold the view title bar into the controls
row when one view is open (28 px), and draw the offset label with a hairline in
place of its shadow, which is what its 8 px bottom margin clears.

## Lever C: below `collapsed`

A saturated feature track has nothing to degrade to, where an alignments track
has coverage. A per-bin count strip would give the density gate somewhere to
send a region instead of a force-load prompt, but
[ADR-102](../../architecture-decision-records/adr-102-the-density-tier-swaps-on-the-gates-verdict.md)
removed the sidecar route (a QuantitativeTrack over a `make-density` bigWig
draws the same picture) and measured the index estimate too coarse, so only a
strip off a fetch the gate admits is left. Publisher
filters already reach this level through config: JASPAR's UCSC default takes
9,899 matches over 2 kb at TP53 to 500, and the gate counts what the filter
admits.
