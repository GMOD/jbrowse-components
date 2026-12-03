---
name: one-mark-per-interchromosomal-cluster
description: An N-pair mate-pair translocation draws N arcs or ticks per side, each stroked as though it alone carried all N reads; one mark per cluster needs a position rule and changes every published translocation figure. Mate pairs only; split reads are ADR-297's.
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
translocation figure. What waits here is the mate pairs: the default track
draws no interchromosomal mark for them, and between two displayed
chromosomes the per-read arcs give a mate link no orientation since ADR-286;
only the tick for an off-screen mate keeps a foot.

Split reads are decided in
[ADR-297](../../architecture-decision-records/adr-297-the-junctions-band-joins-split-reads-between-chromosomes.md).
The junctions band draws a join between two loaded regions once, counted,
with the feet its pieces keep; a counted mark for one whose partner is off
screen was measured and declined there (a Rejected row): it would draw in
ordinary windows far more often than the bar allowed.
