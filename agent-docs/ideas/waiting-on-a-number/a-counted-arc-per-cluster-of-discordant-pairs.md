---
name: a-counted-arc-per-cluster-of-discordant-pairs
description: Discordant pairs draw no counted mark per cluster. On one chromosome the Aggregate arcs hide a short-read deletion's pairs, and a spike's fixed three-pair floor is noise on deep samples, so it waits on a depth-relative floor; between chromosomes a mate-pair cluster draws N marks and waits on a position rule.
---

# A counted arc per cluster of discordant pairs

## On one chromosome

The Aggregate arcs hide a short-read deletion's paired evidence. Ruled: not as
built, since a fixed pair floor is noise on some deep libraries.

**The spike** (branch `worktree-agent-aea8b8b06621f22b2`: `3e4dc37b14` clusters,
`2138a185f5` draws; ~390 lines, no shader change) joins `svSignal` pairs of one
class whose 3' ends lie within the insert band's upper bound, by
`linkWithinWindow`, and draws feet at the innermost 3' ends with "N pairs". At
HG008-T chr9:21,930,000-21,990,000 it reads well (80 pairs under 59 split reads).
At an HG02768 inversion (chr1:39,658,200-39,661,800) pairs and splits share colors,
the key repeats rows and split counts lose their labels.

**Against it**: floor-3 arcs per ordinary 60 kb window, 25 windows: HG02768 36x
mean 0.08, HG008-N 173x 0.52, HG002 63x 2.8, HG002 294x 21.0 (max 30). HG002's are
the library tail (203 of 211 long-insert pairs at 1.0-1.5 kb against a W of 1138).

**What would bring it back**: a depth-relative floor. Pairs over depth is 0.02-0.05
for ordinary clusters and 0.31 for known events; at 0.1 the 294x sample keeps 9 and
11 of 13 known events stay, computed offline. Get arcs per ordinary window with the
floor on the depth at the feet, as `junction.splitFraction` (ADR-296). Also: one
key row per color, split counts kept, and whether it is a default at all (IGV draws
none; Per-read arcs show the pairs twice).

## Between chromosomes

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
