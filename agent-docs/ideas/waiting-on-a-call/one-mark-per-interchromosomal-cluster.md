---
name: one-mark-per-interchromosomal-cluster
description: An N-pair mate-pair translocation draws N arcs or ticks per side, each stroked as though it alone carried all N reads; one mark per cluster needs a position rule and changes every published translocation figure. Split reads between displayed regions are ADR-297's.
---

# One mark per interchromosomal cluster

An N-pair translocation draws N marks per side, each stroked and hovered as
though it carried all N reads: mate pairs never share a coordinate (862 of 865
alone on theirs), so `arcKey` and `pushLine` coalesce nothing and `resolveArcs`
hands each the cluster's size (`compute.test.ts` pins `[5 × 10]` for five pairs).
Merging has to choose a position:

- **The junction-facing extreme** member, the tightest point estimate (`p1Dir`
  says which side).
- **The median member**, robust and directionless.
- **An interval**, which chooses none and needs a mark that takes a span.

Either way the hover says `±window` and the arc arm matches the tick arm.

- `arcKey`'s refusal to merge distinct junctions is no argument: the pass already
  decided on both sides that this is one event.
- Not zoom-dependent: `arcsResult` must not read `view.bpPerPx` (it is
  invalidation tier 4), or grouping and the SA walk rerun per zoom step.
- It crosses: an extent on the mark, hover records per instance,
  `formatArcTooltip`'s two exact bp, and members disagreeing on arm direction.

Take it with `cancer_sv/k562_bcr_abl_split` and HG002 300x at 1:2,000,000 open; it changes every published
translocation figure. Split reads between two displayed regions are covered:
the junctions band draws each such join once, counted, with the feet its
pieces keep ([ADR-297](../../architecture-decision-records/adr-297-the-junctions-band-joins-split-reads-between-chromosomes.md)).
What waits here is the mate pairs, and a split read whose partner is on no
displayed region: the default track draws no interchromosomal mark for either,
and the per-read arcs give a mate link no orientation since ADR-286.
