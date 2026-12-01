---
name: sa-hops-in-the-bezier-overlay
description: A split-read hop whose far end nothing fetched draws no mark in the bezier connector overlay, while the arc band one up draws both the same-chromosome and interchromosomal case. Needs an extrapolating projector.
---

# SA hops in the bezier overlay

A hop whose far end was never fetched has no x (`bpToScreenX` answers
`undefined`) and no y, so the overlay draws nothing. A junction between two
fetched segments already names hidden loci (`hiddenSegmentsBetween`), which
keeps only clips strictly between on-screen segments and so cannot reach this
case.

Adopt the arc band's two answers (`resolveArcs`) rather than a third vocabulary:
same chromosome keeps the real geometry and runs off the block edge;
interchromosomal draws a tick at the on-screen foot naming the far chromosome.
An edge clamp invents a position, and a baseline drop is a mark with no other
use.

**The missing piece is an extrapolating projector**: `makeBpToScreenX` delegates
to `view.bpToPx`, undefined for any coordinate no displayed region covers.

Traps:

- `iterLinkedPairs` short-circuits on `entries.length >= 2`, and its comment
  forbids growing a branch off that count. A read with one on-screen segment and
  an SA tag is the group it skips.
- `LinkedPair` has no shape for one end; a discriminated pair keeps
  `isConnectorMarkPair` honest.
- `emitsOffScreenPartner` combines `connection.offscreen` and
  `connection.interchrom`; layering them as an AND once silently unticked
  inter-chromosomal pairs.
- Gate on `readSuppAlignments` being present. The grouping is ~85 ms at 200k
  short reads (`benches/bezierEnumerate.probe.ts`), and a deep short-read view
  should pay nothing.
- `getArcLegendItems` has a row per color; a foot is a new shape.

An allele built in-app stays declined (ADR-137); a supplied one is
[route-as-a-launch-input](route-as-a-launch-input.md).
