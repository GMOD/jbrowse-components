---
status: Accepted
summary: "The junctions band counts a split read joining two references as one junction, `junction.class: translocation`, drawn where displayed regions hold both breakends: feet from its pieces' strands, the inter-chromosomal color, a dome half as tall as its feet are apart. Amends ADR-286 and ADR-296"
---

# ADR-297: The junctions band joins split reads between chromosomes

## Status

Accepted (2026-12-02). Colin approved the direction, the first rank of the
round-10 review of where the SV work goes next. Amends
[ADR-286](adr-286-a-junction-arc-draws-its-breakend-feet.md), whose
2026-12-02 amendment left a chain between chromosomes with no orientation cue
on screen, and
[ADR-296](adr-296-a-split-junction-draws-on-a-share-of-the-depth-at-its-feet.md),
whose floor now also applies to these joins.

## Context

- Since per-read arcs lost their feet (ADR-286, 2026-12-02), orientation is
  drawn only by the junctions (Aggregate arcs) band, and that band merged split
  joins within one reference: `forEachSplitJunction` dropped a read neighbour
  on another one. At the COLO829 der(3) chain (chr3:25,358,900-25,359,700,
  chr10:58,717,400-58,717,700, chr12:72,273,000-72,273,400) nothing on screen
  gave a join's orientation or count.
- A split read states both breakends to the base, so the band's exact
  coordinate merge (ADR-288) holds between references unchanged. Mate pairs
  never share a coordinate, and they keep waiting on a position rule
  ([one-mark-per-interchromosomal-cluster](../ideas/waiting-on-a-call/one-mark-per-interchromosomal-cluster.md)).

## Decision

- **A join of read-adjacent split segments on two references is a junction**
  (kind `splitInterchrom`, `junction.class: translocation`,
  `junction.source: split`), counted per pair of read-adjacent segments, as a
  join within one reference is. The region holding each end counts it from its
  own breakend and ships the partner's refName as the SA tag spells it; the
  merge names it through the assembly (`canonicalRefName`) and puts the end on
  the lesser refName first, so the two copies are one junction carrying the
  larger count.
- **Each foot runs over the arm its piece keeps**: back over the earlier piece
  from its read-trailing edge, on over the later piece from its read-leading
  edge (`crossJoin`). The four strand pairs give the four foot pairs. No class
  names them, so the junction carries its feet (`MergedJunction.feet`) and its
  key carries them and the end's refName.
- **It draws only where displayed regions hold both breakends**
  (`junctionFootRegions`), in the "Inter-chromosomal" color, as a dome half as
  tall as its feet are apart on screen and held at the band's reach, the shape
  the read connections' `arcCrossLink` draws, on a mark of its own per side
  (`junctionsCrossUp`, `junctionsCrossDown`). `auto` placement keeps it up,
  since it interleaves with nothing on one bp number line.
- **Both pieces must be placed above MAPQ 0**, as every interchromosomal
  connection must (`shared/placedReads.ts`). Its share of depth (ADR-296) is
  over the deeper of its two feet, each region reading the foot it holds, and
  the band takes that share from every loaded region's copy, so scrolling the
  deeper foot off screen does not let a floored join draw.
- **A junction with a foot on no displayed region reserves no strip**, as it
  already drew nothing and, since this ADR's first commit, keyed nothing: the
  layout's strip keys filter through the same test, which reads the displayed
  regions and so changes with navigation, never with pan.
- The tooltip names two positions, the feature details open a breakend and its
  mate, and a hover lights the pieces in both regions. The `junctions` table
  gains `endRefName`, and a join's `arcHeight` is 0, since it has no span.

## Consequences

- At the der(3) chain the band draws the joins between chr3, chr10 and chr12
  with their feet and counts, Per-read arcs off; captures in
  `~/jb-sv-panel-2026-11-28/round11-interchrom/`.
- At a single-locus view of a translocation breakpoint nothing new draws or
  keys; a counted tick for a partner on no displayed region is a separate
  decision, waiting on a false-tick rate.
- Between chromosomes in RNA, trans-splicing and cDNA chimeras rest on the 1%
  floor, as ADR-296's chimeras within one reference do.
- Figures with the band on over two references move: the cancer_sv chain and
  K562 fusion figures, two-reference jb2export cards and
  `paper/sv_translocation`.
- The `junctions` table gives a join its `endRefName`, the regions holding
  its feet (`startRegion`, `endRegion`) and an `arcHeight` of 0. ggjbrowse
  does not yet size a join's dome from its feet's distance, so it draws one
  flat along the band's floor; that is a follow-up in ggjbrowse.
- A junction with a foot outside every displayed region in a multi-region
  view, such as a splice to an exon no region shows, no longer reserves the
  junctions strip.
- A side's joins paint after its junctions within one reference, whatever
  their counts, so a light join over a heavy splice arc takes the hover: the
  join's unvalued dome is a uniform of its pass, so the two cannot share one
  mark without a shader change. Joins and splices rarely cross on screen.
- The 1% floor reads each foot's depth from the regions loaded so far, so a
  foot no loaded region has read is judged without its depth: a join to a deep
  partner the view displays but has not fetched draws until that region loads,
  and can draw again once the region is evicted. Withholding a join until both
  feet are loaded would stop drawing one to a displayed, unfetched partner.
- The count a drawn join shows comes from the on-screen merge and its share
  from the loaded merge, so where an off-screen loaded region also spans the
  join the tooltip's count and share can disagree.
- With Per-read arcs on, a join draws twice, once counted here and once per read
  in that band, as ADR-296 accepts for split joins within one reference.

## Rejected

| Option | Why |
| ------ | --- |
| A class per orientation (deletion-type, LL and so on) between references | Which end is first is an arbitrary order across two chromosomes, so the name would encode it; the feet carry orientation without one |
| Coloring the join by orientation | The same arbitrary order, and it breaks one meaning per color with the classes within one reference |
| Height from the genomic span, as the tallest arc | There is no span; a join whose feet sit either side of a seam would stand band-tall over a few pixels |
| A toggle, or a band of its own | One mechanism: the band's feet, counts, floor, labels and hover already say what a join needs |
| MAPQ 20 for both pieces | It hides real short supplementaries, as the read arcs found at the der(3) chain |
