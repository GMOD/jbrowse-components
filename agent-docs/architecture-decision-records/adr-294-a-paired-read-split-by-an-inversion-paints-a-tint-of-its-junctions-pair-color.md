---
status: Accepted
summary: "A paired read split by an inversion, a duplication or a translocation paints a light tint of the color its connector and junction arc paint; a deletion keeps the arcs' gold, and purple is left for a mate naming both inversion classes. Amends ADR-230 and ADR-289"
---

# ADR-294: A paired read split by an inversion paints a tint of its junction's pair color

## Status

Accepted (2026-11-29). Amends
[ADR-230](adr-230-reads-and-arcs-share-one-color-language.md) and
[ADR-289](adr-289-an-unpaired-split-segment-paints-its-own-strand.md).

## Context

- Under `insertSizeAndOrientation` in the linked view (`unit: 'chain'`), an
  unsplit LL pair paints green and an RR pair blue, and the connector and the
  junction arc of an inversion split paint the green of their LL-type class or
  the blue of their RR-type one (`ARC_SPLIT_SWATCH`).
- A paired read that is itself split by an inversion painted `splitInverted`,
  purple (`#9b30b0`), the one read color no arc uses. The read fill was
  classed from the two pieces' strands alone (`splitJunctionKind`), which
  cannot tell the two ends of an inversion apart.
- At an HG02768 Illumina inversion (hg38 chr1:39,658,200-39,661,800) the split
  reads at both breakpoints painted one purple, under green connectors at one
  end and blue at the other.

## Decision

- **A mate's inversion junctions are classed by the connectors' classifier**
  (`splitJunctionSlot`, reached through `forEachSplitJunction` from
  `addJunctions` in `LinearAlignmentsDisplay/chainFields.ts`), from the
  record's own span and its SA tag, so a piece that is not loaded still
  classifies. `CHAIN_SPLIT_INV_LL` / `CHAIN_SPLIT_INV_RR` carry the answer per
  mate beside the strand bits.
- **A mate whose inversion junctions all name one class paints that class's
  tint** (`chainSplitKind`): `splitInversionLL` `#94c294` and
  `splitInversionRR` `#9999d6`, the LL and RR pair colors moved 40% toward
  white, so a split read reads as its pair color's kin and is still told from
  an unsplit pair.
- **A duplication-type split paints `splitDuplication` `#66c2d6` and a split
  onto another chromosome `splitInterchrom` `#cf9475`** (2026-12-21), the RL teal
  and the inter-chromosomal rust at the same 40%, from the same classifier. Both
  had painted the strand-only gold or purple under teal and rust arcs, and gold
  is the arcs' deletion-type color. `chainSplitKind` ranks the classes as
  `SV_KIND_PRECEDENCE` does.
- **A duplication-type split's connector and arcs paint the same pale teal**
  (Colin, 2026-12-21), in the per-read arcs, the aggregate arcs and the read
  cloud (`ARC_SPLIT_SWATCH`), so a split read is told from the RL pairs across
  its junction by its arc as by its fill, and the key gives it a row of its own.
  A written `RL` color no longer reaches those arcs, nor does a theme's
  `alignmentFill.RL`; the `splitDuplication` level's color and name do. The
  inversion and inter-chromosomal arcs keep their full colors.
- **Purple stays for a mate with no one answer**: its junctions name both
  inversion classes (a read spanning both breakpoints of a small inversion), or
  its flipped piece is on another chromosome at MAPQ 0, which draws no connector.
- **Gold stays for a deletion**, the arcs' own color for it, which no pair class
  shares, and for an insertion-type split, whose pink a 150 bp read rarely
  reaches.
- **The join is told to be on the read's own chromosome through the view's
  refName** (`isHereIn`, from `canonicalRefName` in `pileupLayoutViews.ts`), so
  a file spelling `chr1` under a view of `1` classes alike.
- **The key lists each tint under its pair color** (`CATEGORY_LEGEND`'s key
  order): LL pair, LL-type split read, RR pair, RR-type split read. The label
  names the junction's class, as the connector's row does, not the read's own
  strands, which an inversion always puts one on each.
- An unpaired split segment's own-strand levels (ADR-289) are unchanged.

The key's rows are grouped.

## Consequences

- At the inversion above the split reads paint light green at one breakpoint
  and light blue at the other, each under connectors of its own hue, and no
  purple is drawn. Long reads are unchanged to the pixel at two loci shot.
- A read's tint and the connector drawn from it agree in 256 two-piece cases
  (`splitReadTintParity.test.ts`): either mate, every strand pair, either piece
  the primary, one region or two, one piece loaded or both, and either refName
  spelling.
- The two levels are appended to `CHAIN_LEVELS`, so a written `scale.range`
  keeps its positions, and a config whose `scale.domain` names `splitInverted`
  no longer recolors the reads that now take a tint.
- A three-piece read whose middle piece is on another chromosome paints the
  inter-chromosomal tint, as its connectors do with that piece in view.
- A piece at MAPQ 0 classes like any other, as the connector and the junction
  arc class it; ADR-229's placement rule governs evidence, not color.
- The tints are close to the normal-pair grey in lightness, the LL tint most
  on the dark theme (contrast 1.07 against that grey, where purple had 2.8),
  so hue separates them. A 30% tint (`#82b882` / `#8888cf`) is the fallback
  should a dark-theme capture wash out.
- The chain join walks the SA tag of each paired record that carries one,
  once per region and memoized: 1,000 walks on 100k reads with 1% split, and
  the join time unchanged within noise (30 to 35 ms against 30 to 32).
- The read category uniforms grow from 20 to 24 slots.
- A read split onto another chromosome no longer says by its fill whether its
  pieces share a strand; its arrowheads and the aggregate arc's feet do.

## Rejected

| Option | Why |
| ------ | --- |
| Keeping purple for every inversion split | The read contradicts the connector drawn from it, and the reader has to learn a color no arc uses |
| Painting the split read the full LL green or RR blue | A split read is then not told from an unsplit pair of that orientation, which the `svSignal` tiers and the key keep apart |
| A second LL/RR rule for reads, from strands and positions in the chain summary | It can disagree with the connector on the same read; one classifier cannot |
| Tinting a mate whose junctions name both classes by its first junction | A heuristic pick between two true answers; purple says the read has no one class |
| Renaming the rows away from LL-type and RR-type | The term is the connector row's and the pair rows', and Colin kept it: "ll-type is ok if it is succinct and works well...the orthogonal evidence sources generally make up for this" |
