---
name: read-vs-ref-shrinks-to-a-linear-view-of-split-reads
description: "Should read vs ref lose its dotplot and be offered on split reads alone? It told a reader something new on 2 of 10 records and misled on 3. Read before adding read counts, stacked reads or reads as synteny lanes to it."
---

# Read vs ref shrinks to a linear view of split reads

"Linear read vs ref..." and "Dotplot of read vs ref..." sit under **Launch** on
every read. The calls that are Colin's: dropping the dotplot, dropping the view
on unsplit reads, and how it opens. The wrong pictures it draws are in
[linear-read-vs-ref-draws-wrong-ends-and-grey-mapq](../ready/linear-read-vs-ref-draws-wrong-ends-and-grey-mapq.md).

## What it is worth

Ten records were opened: an insertion, a deletion, a tandem duplication, an
inversion, three split reads with no known variant, an SKBR3 read, and the
COLO829 der(3) event as a read and as its assembled contig. Only the two der(3)
records showed something the pileup, arcs and breakend views did not: the order
and direction of the pieces on one line. Three misled, because a chimeric or
repeat read draws as a clean rearrangement.

One read is weak evidence on its own. At random loci 353 of 389 split reads
(COLO829 ONT, SKBR3 PacBio, HG002 HiFi) shared no join with another read, and
226 of 247 joins with MAPQ 50 or more on both sides were unshared too. At
validated COLO829 breakpoints two or more other reads shared 72 of 74 true joins.

It stays because
[ADR-137](../../architecture-decision-records/adr-137-jbrowse-shows-sv-evidence-and-does-not-infer-alleles.md)
keeps it as an evidence view, and because a contig assembled elsewhere and
aligned into a BAM already opens from the same item, which is the better
evidence. [sv-review-portal](sv-review-portal.md) has the launch input for that.

## Proposal

1. **Remove `DotplotReadVsRef`**, about 235 lines. It opens with 5% cut off the
   right and top, since `DotplotReadVsRef.ts` sizes it against a 50 px border
   that measured 119 px. If it is kept, open it through `showAllRegions()`. A
   read hitting one place many times is the case it serves better.
2. **Offer the linear view on records of two or more segments, in the "View split
   alignments" submenu.** It then appears after the feature fetch, as its
   neighbours do.
3. **Open it with 2 kb around each segment, colored by strand.** At today's 0 a
   12 kb deletion draws as one unbroken band, and 200 bp segments are 7 px wide.
   Clamp both ends with `clampToListedContig`: 2 kb on a volvox read opened past
   the end of ctgA.
4. **Docs:** say that one read is not evidence, and add a sentence on opening a
   contig from a BAM.

What that touches:

- `menus.md` includes the `contextMenu` region of the dotplot launcher.
- `read_vs_ref_insertion.png` shows an unsplit read on two pages,
  `alignments_track.md` and `sv_visualization.md`, and its spec clicks through
  Launch.
- `ReadVsRef.test.tsx` and the browser test "read vs ref context menu appears"
  click `volvox-sorted.bam`, which has no SA tags. "Replace current view" is
  tested through the dotplot alone.
- `splitAlignmentSegments` is not exported from the alignments plugin, and the
  item needs the same gate as the submenu it joins.

## Ruled out

- **A count of the reads sharing each join.** Aggregate arcs need two reads by
  default, so a lone read's join already draws none. A count also reads high in
  repeats: 14 of the 20 well-shared joins at random loci led to decoy or unplaced
  sequence.
- **Reads as lanes in `MultiWaySyntenyDisplay`** (2026-12-31, Colin: "i guess
  pileup already does the work"). It needs no code: a PAF of reads against hg38,
  one assembly holding the reads, and `rows.field: 'refName'`. Eight chosen der(3)
  reads turned to face one way made a striking picture. Following the
  `cancer_sv` tutorial's commands instead, 13 of 30 lanes fit in 1000 px, half
  swapped colors by sequenced strand, the 200 bp inserts were hairlines, and
  `COPY_SHARE` dropped a short read with no notice. Reads chosen for carrying an
  event always agree, where the pileup draws them all, and `derivative_inserts`
  already shows the same reads breaking on hg38 and running through the contig.
- **Hiding the two sequence rows while zoomed out.** Nothing brings them back on
  the zoom in, where a breakpoint needs them.
- **Consensus or assembly in the app**: ADR-137 and
  [ADR-140](../../architecture-decision-records/adr-140-sv-analysis-is-not-ours-to-ship.md).
