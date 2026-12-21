---
status: Accepted
summary: "Per-read arcs join two pieces of a read in view on one reference through pieces only on other references, in a neutral class (`splitThroughHidden`) no junction count includes. Its key row, shared with the connector, reads \"Split read (skips parts out of view)\""
---

# ADR-301: A read that leaves for another chromosome and comes back draws its path

## Status

Accepted (2026-12-21). Extends
[ADR-268](adr-268-jbrowse-draws-no-dashed-lines.md) from the pileup connector to
the per-read arcs, and renames the key row it fixed.

## Context

- COLO829's der(3) reads run forward on chr3 to 25,359,111, through 183 bp of
  chr12 and 199 bp of chr10, and back onto chr3 reversed from 25,359,568. In a
  chr3-only view both joins are interchromosomal, so the per-read arcs drew
  two ticks and the reader had no mark saying the two breakpoints belong to one
  molecule's path. The pileup connector already drew that path in its neutral
  grey (ADR-268), but only where the reads stack on rows below it.
- The arc band drew nothing across a hidden piece on purpose: joining the
  fetched pieces once drew a false inversion, and a junction class color on
  such a join claims a junction the read does not have.
- A hidden piece on the same reference already draws arcs out to it and back
  (`emitsOffScreenPartner`), so a join across it would be a third mark for one
  path.

## Decision

- **`unpairedChainArcs` joins two fetched pieces on one reference whose
  read-order neighbours between them are all off screen and all on other
  references**, as a `SplitPendingArc` with `skippedPieces`, its ends the first
  piece's read-trailing edge and the second's read-leading edge, as any split
  junction's are. None where a hidden piece between them is on the same
  reference, and none where `filter.interchrom` is `exclude`, which hides the
  joins it stands for.
- **It paints a class of its own, `splitThroughHidden`**, the last arc slot
  (`ARC_SLOT_CATEGORY`), in `colorThroughHidden`, the pileup connector's
  neutral, not a junction class color: the read has no junction there. The
  connector palette grows to 13 slots (`LINKED_READ_COLOR_SLOTS`); the arcs
  table names its class `throughHidden`.
- **No junction count includes it.** The junctions band counts records, not
  chains (`computeSplitJunctions`), and drops the class
  (`JunctionSplitClass` excludes it), so its counts and floor are unchanged.
- **One key row for the arc and the connector**, which say the same thing in
  the same color: `connectionLegendItems` keys the connector's row only where
  no arc keys it. The row reads "Split read (skips parts out of view)":
  "Split read (skips parts aligned outside this view)" measured 231 px
  against the floating legend's 187 px label budget (`legendWidth.test.ts`),
  which the connector row had overrun unmeasured.

## Consequences

- A chr3-only view of the der(3) chain draws one neutral arc from 25,359,111
  to 25,359,568 between the two brown ticks; a view holding chr12 and chr10
  as well draws none, since every piece is in view.
- Its hover names the pieces it skips, as the pileup connector's does: those
  of every read folded into it, a later read's overlapping piece on one
  reference widening the first's (`mergeSkippedPieces`), three named and the
  rest counted (`skippedPartsText`).
- Image snapshots that key a connector through a hidden piece change with the
  row's wording.

## Rejected

- **A join across a hidden piece on the same reference**: that piece already
  draws arcs out and back, and the extra join is the false inversion this band
  stopped drawing.
- **The class color of the two ends' relation**: it reads as a junction the
  read does not have, the reason ADR-268 painted the connector neutral.
- **A key row naming the skipped references**: declined by ADR-268 for the
  connector; reads in repeats reach many chromosomes.
