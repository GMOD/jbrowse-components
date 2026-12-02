---
status: Accepted
summary: "A curved split junction in the junctions band draws its breakend feet: outward for a deletion-type junction, inward for a duplication-type, parallel for an inversion. Splice junctions, gap deletions, split insertions and every per-read arc draw none; an interchromosomal tick keeps its foot. Amends ADR-170"
---

# ADR-286: A junction arc draws its breakend feet

## Status

Accepted (2026-11-23), Colin's call on the COLO829 foldback at
chr3:26,622,430. Amends
[ADR-170](adr-170-the-read-connections-band-is-a-marks-list.md), whose
"Breakend feet stay on interchromosomal arcs" this replaces.

Amended 2026-11-27 by
[ADR-288](adr-288-the-junctions-band-counts-a-deletion-the-reads-carry-as-a-gap.md):
a deletion the reads carry as a gap draws as a junctions-band arc with no feet,
as a splice draws none, since its orientation is never in doubt. The Context's
"there is no fan to crowd" does not hold in a tandem repeat: at HG002 ONT
chr17:43,250,000-43,266,000 (the RNU2 repeat) 139 reads spell one deletion
of about 8 kb as 337 distinct gaps, 101 of them shared by two or more reads, so
it draws as about a hundred arcs. ADR-170's Rejected row on giving every arc its
feet rests on the same premise from the other side ("the fan over a
well-supported junction is already dense"), and there it holds; no feet draw on
that fan, since gap deletions take none. Split junctions keep their feet.

Amended 2026-11-29: in the read-connections band only a split join draws
feet, where every curve with a category did. Colin asked whether per-read arcs
should have feet at all on seeing a short-read deletion
(HG008-T Illumina chr9:21,930,000-21,990,000), where the feet of each
long-insert pair piled into a red bar at both ends of the arc, and left the
rule to judgment. A split join states its breakends to the base and coalesces
into one arc with one pair of feet; a mate link ends where its reads sit,
never coalesces, and says its orientation in its color and its reads'
arrowheads. The Decision's first bullet reads `drawsFeet` as a curved split
join (`isArcSplitCategory`), and the Rejected row on concordant pairs now
holds for every pair on one chromosome; an arc crossing chromosomes keeps its
feet. A split insertion draws none in this band either, as the summary
already said and the band did not do. Two long-read loci shot before and after are identical
to the pixel.

Amended 2026-12-02: no arc in the read-connections (Per-read arcs) band draws
feet, a split join or an arc between chromosomes alike. The junctions
(Aggregate arcs) band keeps its feet, and the interchromosomal tick keeps its
foot. Colin asked on 2026-11-29 whether per-read arcs should have feet at all,
and on 2026-12-02 left the call to us; a reviewer reading captures at seven
loci, blind first, picked no feet at about 75%. The previous amendment's
premise, that a split join coalesces into one arc with one pair of feet, does
not hold: the reads of one junction end a few bases apart, and their feet,
stroked at each arc's read-count width, stacked. They drew stepped slabs at an
ONT inversion (HG00151 chr1:197,785,500-197,791,000) and the COLO829 fold-back
(chr3:26,621,800-26,623,600), bars about 3 px tall at a short-read inverted duplication
(HG02768 chr1:39,658,200-39,661,800), a continuous lid over the K562
NUP214-XKR3 Iso-Seq fusion arcs, and bars about 4 px tall at each breakend of the COLO829
chain (chr3, chr10 and chr12). Where they did not stack, they repeated the
junctions band's feet, which it draws once per junction. The cost: at an
interchromosomal chain no aggregate arc draws, since junctions merge within
one refName, so the per-read feet were the only orientation cue there; that
gap belongs to
[one-mark-per-interchromosomal-cluster](../ideas/waiting-on-a-call/one-mark-per-interchromosomal-cluster.md).

## Context

ADR-170 kept breakend feet to interchromosomal arcs: a same-chromosome arc read
its type from its color, and feet on every arc of a fan over a well-supported
junction would crowd it. On the COLO829 ONT cards the arc over the coverage is
one junction, coalesced from every read that crosses it, so there is no fan to
crowd. Its color names the type only through the key, while two feet pointing
the same way show a foldback without it, the way the breakpoint split view
already draws one.

The arc over the coverage in chain mode is the junctions band's split junction
(ADR-222), not the read-connections band, so the rule had to hold in both
until the 2026-12-02 amendment left it to the junctions band.

## Decision

- **A curved split junction draws its feet in the junctions band**: a split
  junction of a class other than an insertion (`junctionFeet`). No arc in the
  read-connections band draws any since the 2026-12-02 amendment.
- **Each foot lies over the arm its junction keeps.** The junctions band reads
  it off the class: deletion-type outward, duplication-type inward, LL both
  left, RR both right.
- **An interchromosomal tick keeps its foot**, from its connection's
  `p1Dir`/`p2Dir` (`PendingArcEndpoints`); an arc between chromosomes draws
  none.

## Rejected

| Option | Why |
| ------ | --- |
| Feet on every arc, concordant pairs included | A short-read pileup is about 50 concordant pairs to one categorized arc (`arcPaintRank`), and each would add two outward feet that say nothing |
| Feet on read-cloud bars | A bar plots a fragment size, not a junction, and already ends in squares |
| Feet on split insertions | Both feet sit on about one base, so they would draw as a bar through the junction |
| Per-read feet on split joins only, not between chromosomes (2026-12-02) | Backwards: it keeps the worst slabs, since the inversion, fold-back and inverted duplication are all split joins, and drops the only feet that helped, the chain's |
| Per-read feet only where the Aggregate arcs band is hidden (2026-12-02) | It turns feet on at the chain and at K562, one good result and one bad (the lid), and makes one band's ink depend on whether another is shown, a mode switch a user cannot predict |
| One per-read foot per breakend, whatever the arc count (2026-12-02) | It rebuilds the junctions band's clustering inside the per-read band to draw what that band already draws, and K562's lid comes from many distinct breakends, so it stays |
| Hairline per-read feet, at a constant width instead of the arc's read-count stroke (2026-12-02) | It removes the slabs but not K562's lid, and does not answer the redundancy with the junctions band |

## Consequences

- A foldback's arc over the coverage ends in two feet pointing the same way,
  checked in a jb2export of COLO829 at chr3:26,621,800-26,623,600.
- Of the tables, only `junctions` states feet (`startFoot`, `endFoot`).
