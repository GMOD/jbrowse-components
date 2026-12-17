---
status: Accepted
summary: "The junctions band counts a split read joining two references as one junction, filed in its lesser-refName piece's lane and drawn once loaded regions hold both breakends, with feet from its pieces' strands and the inter-chromosomal color. Amends ADR-286 and ADR-296"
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

Revised the same day after an independent review
(`~/jb-sv-panel-2026-11-28/fable-review/`), with Colin's two calls: a join
draws in one lane under a facet, and only once loaded regions hold both feet.
Amended the same day after the round-15 triage
(`~/jb-sv-panel-2026-11-28/round15-calls/`): a mark for a join whose partner
is off screen was measured and declined, and a junction within one reference
counted in two facet lanes is recorded under Consequences.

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
  ([a-counted-arc-per-cluster-of-discordant-pairs](../ideas/waiting-on-a-number/a-counted-arc-per-cluster-of-discordant-pairs.md)).

## Decision

- **A join of read-adjacent split segments on two references is a junction**
  (kind `splitInterchrom`, `junction.class: translocation`,
  `junction.source: split`), counted per pair of read-adjacent segments, as a
  join within one reference is. The region holding each end counts it from its
  own breakend, in the group of its piece there, and ships the partner's
  refName as the SA tag spells it; the merge names it through the assembly
  (`canonicalRefName`) and puts the end on the lesser refName, its start,
  first.
- **It is filed in the lane of its piece at the start** (`joinEnds`), over
  every lane, hidden ones included: counted from the copies at the start, and
  a copy at the end only stands in where no lane holds the start. A join
  within one reference is filed in the lane of one piece, its earlier in read
  order, when one region fetched both (Consequences); between references neither region sees the other's pieces, and the
  merge keeps the larger of two copies, so one end has to count every
  read, and the start is the end every lane agrees on. A
  read whose pieces a strand facet puts in two lanes then draws once, and the
  `junctions` table has one row for it. Which lane gets a read follows the
  strand of its piece on the lesser refName, so a join read from both ends of
  its molecule splits between the forward and reverse lanes by read, as reads
  do. The per-read arcs file a split junction in the lane the band does
  (`collectPendingArcsByLane`): within one reference its earlier piece's, or
  its later piece's where no lane holds the earlier; between references its
  lesser-refName piece's. They differ in two cases: where different regions
  fetched a within-reference junction's pieces, the band counts it in both
  lanes (Consequences); and where that lane is hidden, the band draws
  nothing and the arc moves to the other piece's lane, since the arcs collect
  the visible lanes only.
- **Each foot runs over the arm its piece keeps**: back over the earlier piece
  from its read-trailing edge, on over the later piece from its read-leading
  edge (`crossJoin`). The four strand pairs give the four foot pairs. No class
  names them, so the junction carries its feet (`MergedJunction.feet`) and its
  key carries them and the end's refName.
- **It draws only once loaded regions hold both breakends**
  (`junctionHangs`), so the floor has read the depth at each foot, in the
  "Inter-chromosomal" color, as a dome half as
  tall as its feet are apart on screen and held at the band's reach, the shape
  the read connections' `arcCrossLink` draws, on a mark of its own per side
  (`junctionsCrossUp`, `junctionsCrossDown`). `auto` placement keeps it up,
  since it interleaves with nothing on one bp number line.
- **Both pieces must be placed above MAPQ 0**, as every interchromosomal
  connection must (`shared/placedReads.ts`). Its share of depth (ADR-296) is
  over the deeper of its two feet: the start's as its lane read it, the end's
  as the lanes holding the pieces there read it, from every loaded region, so
  scrolling the deeper foot off screen does not let a floored join draw.
- **A junction the band cannot hang reserves no strip and keys nothing**: the
  layout's strip keys, the drawn list and the legend filter through the same
  test, which reads the displayed regions, and for a join the loaded ones, so
  it changes with navigation and the fetch, never with pan.
- **It draws as the loaded merge has it** wherever a loaded region on screen
  holds a foot, since the copy at the start that files it may be off screen;
  a junction within one reference keeps the on-screen merge's count.
- The tooltip names two positions, the feature details open a breakend and its
  mate, and a hover lights the pieces at the start in its lane and the same
  reads' pieces at the end in whichever lane holds them. The `junctions` table
  gains `endRefName`, and a join's `arcHeight` is 0, since it has no span.

## Measurements

How often a counted mark for a join whose partner no displayed region holds
would draw in an ordinary window
(`~/jb-sv-panel-2026-11-28/round15-calls/measure/`, `README.md`,
`results.txt` and the scripts):

- `samtools view -F 0x604`, the display's default flag filter, over each
  window. Joins to another reference are counted as `splitJunctions.ts`
  counts them: each primary or supplementary record's SA neighbours just
  before and after it in read order, both pieces above MAPQ 0, merged on
  exact breakend, feet and partner position, a candidate when its own
  breakend is in the window. The floor reads the depth at the one foot the
  window holds, all a single-locus view can read.
- Ordinary windows are the 25 60 kb windows of the discordant-pair
  measurement; RNA, 60 kb around 15 expressed genes. HG008-N stands in for
  the COLO829 normal, which the ONT open-data bucket does not hold.

Joins per ordinary 60 kb window, mean (windows with one or more):

| Data | Band default (1 read, 1%) | 2 reads, 1% | 3 reads, 10% |
| --- | --- | --- | --- |
| HG008-N ONT R10 41x | 12.1 (25 of 25) | 1.00 (12 of 25) | 0.04 (1 of 25) |
| HG008-N HiFi 35x | 1.3 (14 of 25) | 0.20 (1 of 25) | 0.08 (1 of 25) |
| HG02768 Illumina 30x | 16.9 (25 of 25) | 0.68 (11 of 25) | 0.20 (5 of 25) |
| HG008-N Illumina 118x | 9.8 (25 of 25) | 2.96 (21 of 25) | 0.12 (3 of 25) |
| K562 Iso-Seq, 15 genes | 16.9 (15 of 15) | 0.80 (7 of 15) | 0.13 (2 of 15) |

- The bar set before measuring was a mean well under 0.1 per window; the
  discordant-pair arc was declined at 2.8.
- Known events pass every column: the six der(3) breakends in COLO829 tumor
  ONT (26 to 30 reads, 15 to 54% of depth), BCR-ABL1 in K562 (147 reads) and
  NUP214-XKR3 (252 reads).
- What survives 3 reads and 10% is recurrent, not random: chr4:10,038,224 to
  chr19, chr7:70,003,261 to chr3 and chr11:70,026,160 to chr8 pass in both
  unrelated Illumina samples. MAPQ 20 on both pieces removes 9 of the 11
  survivors, the floor Rejected below for hiding real short supplementaries.

## Consequences

- At the der(3) chain the band draws the joins between chr3, chr10 and chr12
  with their feet and counts, Per-read arcs off; captures in
  `~/jb-sv-panel-2026-11-28/round11-interchrom/`. Its joins are all `++` or
  `--`, so a strand facet keeps each read's pieces in one lane; under the
  `pairing` facet the chr3 primaries and their supplementaries part, and
  before this revision both lanes drew the joins (`round12-adr297-fixes/`).
- **A join to a partner whose window has not been fetched draws nothing**,
  whether or not the view displays that partner: a single-locus view of a
  breakpoint, and a view of whole chromosomes zoomed to one breakend, draw and
  key nothing new. This gives up the join to a displayed partner until the
  view has fetched the partner's window, and after that window is evicted.
  A counted stem or tick for an unfetched partner was measured and declined
  (Measurements, Rejected): the default track marks such a breakend by its
  coverage step and clipped reads, and the Per-read arcs switch adds a stem
  with a foot.
- Between chromosomes in RNA, trans-splicing and cDNA chimeras rest on the 1%
  floor, as ADR-296's chimeras within one reference do.
- Figures with the band on over two references move: the cancer_sv chain and
  K562 fusion figures, two-reference jb2export cards and
  `paper/sv_translocation`.
- The `junctions` table gives a join its `endRefName`, the regions holding
  its feet (`startRegion`, `endRegion`) and an `arcHeight` of 0, and lists a
  section's joins after its junctions within one reference, the band's paint
  order on a side. ggjbrowse sizes a join's dome from its feet's distance
  (`ed263cc`).
- A junction with a foot outside every displayed region in a multi-region
  view, such as a splice to an exon no region shows, no longer reserves the
  junctions strip.
- A side's joins paint after its junctions within one reference, whatever
  their counts, so a light join over a heavy splice arc takes the hover: the
  join's unvalued dome is a uniform of its pass, so the two cannot share one
  mark without a shader change. Joins and splices rarely cross on screen.
- Every capped dome stands at the band's reach, so where several joins' feet
  are far apart their flat tops share one line, and which arc is which reads
  only from the feet.
- A join whose two feet are both off screen draws nothing in the stretch
  between them, and appears whole when either foot scrolls in.
- With Per-read arcs on, a join draws twice, once counted here and once per read
  in that band, as ADR-296 accepts for split joins within one reference.
- **Once any lane holds a copy at the start, the copies at the end no longer
  count.** A read filter that keeps a read's pieces unevenly undercounts: at
  a `++` join under a supplementary-only filter, 3 pieces at the start and 4
  at the end pass, and the join shows 3 where taking the larger copy
  showed 4.
- **Under a facet the end's depth is the deepest any lane read there**, so a
  thin lane's join can take its share against a deeper sibling lane's depth,
  where a junction within one reference takes its own lane's.
- **The lane that owns a join follows refName order**, which nothing on
  screen shows: hiding the lane of its pieces at the start removes it from
  every lane, and hiding the lane of its pieces at the end keeps it, lighting
  only the pieces at the start.
- **The strip appears when the partner's fetch lands and goes when it is
  evicted**, so the track's layout moves at those moments. "On screen" for a
  join is per loaded region, not per pixel: in a region loaded whole, a join
  with both feet outside the viewport stays drawn and keeps the strip, as a
  junction within one reference does.
- **A split junction within one reference counts in both lanes of a facet
  that puts its read's pieces in two, when different regions fetched the
  pieces.** Each region's `computeSplitJunctions` counts its piece's join as a
  stand-in copy (`countsHere`), unable to see that the earlier piece is
  counted in another lane, so each lane draws the full count: over two
  regions an inversion drew `splitInvLL` 6 in the forward lane and 6 in the
  reverse, over one region 6 and none. `joinEnds` settles this between
  references; within one, the per-lane larger-copy merge cannot tell a
  duplicate from a real count without read identity. It takes a facet,
  several regions and a junction whose pieces different regions fetch.
- A displayed region spelled by an alias is named as the assembly names it
  (`canonicalViewRefName`) wherever the band compares it with a junction's
  ends; before, its joins keyed apart from their partner copies and a split
  junction within it lit no reads on hover.

## Rejected

| Option | Why |
| ------ | --- |
| A class per orientation (deletion-type, LL and so on) between references | Which end is first is an arbitrary order across two chromosomes, so the name would encode it; the feet carry orientation without one |
| Coloring the join by orientation | The same arbitrary order, and it breaks one meaning per color with the classes within one reference |
| Height from the genomic span, as the tallest arc | There is no span; a join whose feet sit either side of a seam would stand band-tall over a few pixels |
| A toggle, or a band of its own | One mechanism: the band's feet, counts, floor, labels and hover already say what a join needs |
| MAPQ 20 for both pieces | It hides real short supplementaries, as the read arcs found at the der(3) chain |
| Filing a join by its earlier piece in read order, as within one reference | Each end's region would count only the reads leaving it, so the copies would have to be added, and a refName displayed twice would count its reads twice |
| Drawing a join in each lane holding a piece, the hover and floor pooled | A `+-` or `-+` join draws twice under a strand facet, and so looks twice as supported as a `++` one |
| A counted stem or tick at a breakend whose partner is off screen, in the band | At the band's floor it draws in every ordinary 60 kb window on ONT and Illumina (about 10 to 17 per window); even a stem-only floor of 3 reads and 10% draws 0.04 to 0.20 per window, under the bar of well under 0.1 on ONT alone and over it on Illumina and Iso-Seq (Measurements). It needs a second floor rule beside the band's, and IGV draws no such mark |
| Drawing a join to a displayed partner before its window loads | Its floor reads one foot's depth, so a join the floor drops with both windows loaded draws again once the partner's is evicted |
