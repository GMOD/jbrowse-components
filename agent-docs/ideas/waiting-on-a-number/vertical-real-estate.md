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
scrollbars. The number it waits on: which nesting users actually hit.

## Lever A: a view-level height allocator

Heights are bottom-up (`trackHeight(t)` in `LinearGenomeView/model.ts`); "Fit
tracks to window" (`fitTracksToWindow`, `jb.fitToWindow`) shrinks the stack
once, on request. Open is the reactive version: a budget split max-min fairly,
so a 2-row gene track keeps its height and deep pileups share the deficit and
scroll. `trackHeight()` becomes
`allocations.get(track.id) ?? track.displays[0].height`, one view-level computed.

- **The budget is opt-in.** An embedded view lives in a grow-to-content
  container, so an unset budget keeps the bottom-up layout.
- **Natural height must be the unconstrained content height**, never derived
  from the allocated one, or a fit-scaling display oscillates. It arrives async.
- **Every consumer reads one resolved getter**, SVG export included.
- **A dragged height is a constraint**, compressed last or not at all.

Cheapest de-risk: the computed behind an opt-in `viewHeight`, watched for
settling. LGV only; dotplot and synteny are two genome axes.

## Lever B: reclaim chrome

Label bars, headers, handles and gaps are paid per track with no information
lost by thinning them.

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
