---
status: Accepted
summary: "An adapter with zoom levels (`BigWigAdapter`, `MultiWiggleAdapter`) declares the bp/px range its answer serves, and `MultiRegionDisplayMixin.regionHasData` checks the view's `bpPerPx` against it, so a zoom within a tier refetches nothing"
---

# ADR-125: The adapter declares the zoom range its answer serves

## Status

Accepted (2026-09-16). Amended by
[ADR-129](adr-129-a-bigwigs-raw-section-answers-in-synthetic-tiers.md):
`BigWigAdapter` puts up to two synthetic tiers in front of the file's levels, so
the raw section ends at half the finest one that survives its span test.

## Context

A BigWig's summary tiers sit about 4x apart, and bbi picks the finest whose
`reductionLevel` fits twice into a pixel. Every display reading one refetched on
every zoom step, because the display cannot see the tiers. The rule before that,
a 2x threshold against one `loadedBpPerPx`, let whole-genome views drift:
zooming into one chromosome and back left it drawn at a finer tier than the
rest.

Over a 140-step sweep of `volvox_microarray.bw`, the auto-bin rung's floor
over-reads on 27 steps, a snap-down to doublings on 13, the view's own value
refetches on all 140, and the adapter's range refetches on 11 and over-reads on
none.

## Decision

- **The adapter answers `getZoomRange(opts)`**, `undefined` by default.
  `BigWigAdapter` computes the interval over which bbi picks the level it picks
  for `opts.bpPerPx` (`tierSpanRange`); `MultiWiggleAdapter` intersects the
  ranges of the sources the fetch names.
- **The payload carries it** (`zoomRange`), so the answer and the range it
  serves travel together.
- **`regionHasData` reads it** (`payloadServesZoom`). A payload with no range
  answers at every zoom; a stale region keeps drawing while it refetches.
- **The displays send the view's `bpPerPx` and declare nothing else.**

## Consequences

- The rule lives beside bbi's rather than in it; `tierSpanRange.test.ts` sweeps
  a real header to hold the copy to the original.
- A plugin adapter that reads `bpPerPx` must declare its range, or its display
  never refetches for a zoom.

## Rejected alternatives

- **A display-side value under the view's `bpPerPx`.** It over-reads; the tiers
  sit 4x apart and the rung ladder does not.
- **The range as the `fetchInputs` zoom tier.** That compares what a fetch would
  send; a range is what an answer came back with.
- **The range beside the arrays only.** The mark path returns `Feature[]`, with
  nowhere to put it.
- **A fallback point range for a `hasResolution` adapter that declares none.** A
  second rule for an adapter that does not exist in-tree.
- **A dedicated `bpPerPx` invalidation autorun.** A second 300 ms debounce
  cascading into the fetch autorun, about 600 ms of latency.
