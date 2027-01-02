---
name: multiway-synteny-display
description: What are MultiWaySyntenyDisplay's settled invariants and measured lane rules, and where does the lane frame stop for graph pangenomes? Read before changing its placement, ordering, lane changes or launch route.
audience: internal
kind: spec
---

# MultiWaySyntenyDisplay

Decisions: ADRs 180, 219, 278 and 281. Unbuilt follow-ups:
[../ideas/ready/multiway-synteny-lgv-track.md](../ideas/ready/multiway-synteny-lgv-track.md).
Pairwise records stay the primitive, not native N-way blocks: a missing
alignment empties one lane.

## What a lane draws

- A gutter draws only what its source states. A source that names an anchor and
  answers no lane pairs, or whose header sets `lanesReadAgainstAnchor`, holds
  every lane against the anchor, and copy lanes always are (`rowsVsAnchor`).
- Composing a lane pair through the anchor was built and removed. It draws what
  no source states, and through GRCh38 it loses 32,767 of 182,945 bp at C4 and
  74,291 of 231,857 at KIR. The graph plugin's walk lanes do join two lanes so,
  in their own coarse tier alone (2,000 bp per pixel and up), where that lost 0.1
  to 2.9% of the ribbon in six windows.
- Two lanes join a group's placements only where one source row states the pair
  (`statedTogether`), or a table folded by anchor gene joins every placement.
- Code that treats a lane as an assembly reads `laneGenome`. A lane may be a
  contig or a piece of a genome (`rows.field`).
- A source whose lanes are haplotypes can set `lanesDrawEveryContig` in its
  header. A genome lane then draws, beside the contig it chooses, each other one
  its row has room for (`withContigsBeside`): past the end of those drawn, or in
  a hole of one. Each has a frame of its own at the lane's rung
  (`LaneDecision.beside`, `RowFrame.beside`), lined up as a lane is, and draws no
  further than its pieces on a side where another lies (`within`). A contig that
  would share over a tenth of its px with one drawn is tried the other way round,
  and else named after `also on`: it repeats what the lane has. HPRC's HG01109#1
  has chr1 in three contigs, and four of the eight haplotypes on the hosted track
  were blank past the centromere. A lane per piece (`rows.field` `piece`) took 16
  rows for those eight, holds every gutter against the anchor, and drew HG02055#1
  at half the scale to hold its two far pieces.
- A hole opens where two pieces of a lane lie closer together than the anchor
  they align to, so each draws under its own. Two records meeting where the
  stretch went elsewhere in the lane are a breakpoint and open nothing. Gene and
  array records never open.
- A lane is blank where nothing of it is aligned, which can be missing sequence,
  a gap in the assembly, or sequence that did not align. Nothing marks a hole as
  missing sequence. A box "Not in lane" did, and it stood over GSTM1 on
  haplotypes that have the gene 20 bp further on.
- A gap in a lane's assembly (`AssemblyGap`) is a run of N, so the sequence
  between its two sides is unknown. The lane states no change across it and
  names no inversion with a gap on either side. A source
  states a gap as a `spansWindow` record with `assemblyGapBp`, the number of N,
  whether or not the record spans the window. That number is often a
  placeholder, so the layout takes the distance between the two sides from the
  anchor (`LaneOpening.to`), leaves the lane blank between them, and joins them
  in one block only where both fit (`blocksOf`). Piece lanes are filed with the N
  taken out of the distance (`fileUnderPieces`). `assemblyGaps.test.ts` makes
  every gap longer and checks that the drawing stays the same. Drawing the two
  sides end to end would move one off its anchor stretch, which reads as a
  deletion.
  Pieces in the order of the reference stay under it across every gap, whatever
  turned pieces lie between and whatever the haplotype's other contigs place in
  the stretch skipped. A gap beside an array record is sized from the array, so
  this does not hold there. A piece under 10 kb beside a gap is taken for a
  stray hit, which opens nothing, where a longer piece of the lane's own contig
  lies in the stretch it would skip. What that leaves: a repeat hit just over
  10 kb before a gap still opens the whole distance to it, and a stray after a
  gap leaves what follows it short by the reference that gap skips. The lengths
  are as the fetch cut them, so a pan can move such a lane, on a lane whose
  neighbouring contigs are swapped up to twice as often as before the rule;
  reading the cut ones as long moved lanes no less.
  A turned piece itself can sit off: forward 0-50k, turned 75-100k, a gap,
  forward 100-200k draws the turned piece 25 kb off, since the whole hole opens
  at the gap. Splitting it, by where the turned pieces align, between the spot
  before them and the gap would fix that and is unbuilt.
- `ribbons.indels` paints the indels inside one alignment, a pixel wide or more:
  the stretch one lane has, drawn to the point where the other lacks it. Unset,
  it paints where the source's header sets `lanesReadAgainstAnchor` and leaves
  the gap [ADR-277](../architecture-decision-records/adr-277-a-synteny-indel-is-a-gap-by-default.md)
  chose everywhere else. The shapes lie in a layer of their own under the
  ribbons, so a wide one hides no alignment that crosses it. Where a lane has a
  hole at the point, the shape fills the hole, whose edges are one lane base.
- Only what one alignment states is painted: the ops its CIGAR still holds, and
  the gap either side of a run that the worker cut it into at an op of 10 kb or
  more. The gap goes with the run (`GapsBeside`), so it is never read off where
  two runs lie, and a run that is missing, dropped as a repeat or out of order
  makes no shape. Between two runs, all the anchor's bases are one deletion and
  all the lane's one insertion beside it. In an alignment's words a deletion
  beside an insertion is two shapes and never their difference. Left blank: the gap between two records,
  which no record states (ADR-137), and whatever `laneIndelsOf` alone finds,
  since it tells an allele from a copy elsewhere by tuned cut-offs. A source that
  bundles its own clip must state the gaps too, or its large ones stay blank.
- Indels with no matched base between them are one change. Where either lane's
  stretch of a change holds or touches an `AssemblyGap`, whose length is
  unknown, none of it is painted. For a graph source a gap reaches, along the
  anchor, as far to either side as it has N, since a graph can match a base or
  two of a contig between its gap and a skip: 2 of Wolf_GW.2's stand between 100 N
  and 24 kb of canFam4. In 28 dog windows, the changes that the walk file's own
  reader gives no call had 1 to 29 such bases, and the rest 406 or more.
- In a graph source's they are only the difference (`differenceOf`). The graph has
  the lane's bases on nodes of their own there and does not say whether they are
  other sequence. At SIGLEC14 HG00097.1 passes by 16,409 bases of hg38 and has
  16,412 in their place, 99.8% alike. Of the skips of 1 kb or more in HPRC release
  2, a third hold 80% of the skipped sequence in the place itself. So as many
  bases as both sides have stay blank. Where a change runs past the fetched window only
  the source knows how many bases are in its place, so of those it has to state as
  many as leave the difference where the whole change has it. The graph plugin does
  from 17.1.1.
- A graph source's skip is a claim about the lane, "Skips part of hg38", where an
  alignment's deletion is one about the alignment. So it is not painted, nor the
  bases in its place, where another record of the lane pairs any of the stretch: a
  genome's lane asks the genome's records on every contig, a contig's lane those on
  the contig, a piece's lane its own.
  It asks the records and the part of a skip that the fetched window holds, so a
  wider view can find a copy that a closer one does not reach.
  The rule has no size in it. Over 18 human gene windows, all HPRC haplotypes, it
  takes 9 skips of 50 bp or more, at SMN, KIR and PRAMEF, each over 95% paired in
  another record. At the beta-defensins it takes 4, two of them under 10% paired.
- An op the fetched window's edge cuts is painted up to the edge and no further.
  The fetch keeps the part inside on the piece beside it (`clipFeatureToRegion`),
  as a source can state it too, and `liftAlignmentOps` takes it off the run into
  `gapsBeside`, which goes beside the features by run id, so no panel, tooltip or
  table shows it. So a run still ends at its last matched base, and an op whose
  far side is unknown opens no hole, moves no lane and states no change. An
  insertion on the base where two windows meet is the second's.
- A genome's lane with no base on screen has no frame. An op that skips all the
  anchor on screen is painted across its gutter, straight down, and the bases
  the lane has in its place are not: they attach at a point off screen, as
  zooming into the wide picture would show. A lane whose
  record passes over the whole fetched window (`spansWindow`) is blank, and its
  header says that it has no step there.
- The key names an indel's color only while one is on screen. For a source
  declaring `lanePairsOnAnchor` it says "Skips part of" the anchor and "Adds
  sequence", never "deletion" or "insertion": a walk that passes over a stretch
  can hold it elsewhere. An alignment keeps the two-way view's words.
- Where `rowsVsAnchor` holds, the key opens with the anchor's line, "hg38, above
  each lane" (`below` or `beside` where lanes stand over the anchor). Without it
  first-time readers took each band for a comparison with the row above.
- `paintedIndels` lists what is painted from the pass that draws it, in bases and
  not cut to the screen: between two runs, one entry for the sum of what is
  skipped and one for what is added, not one per op. It is empty until the lanes
  are decided on the records and the view as they are. Two fetch windows that
  overlap can list a shape twice, as they draw its ribbons twice.
- A gene draws the one transcript the feature track's `representative` draws, so
  a lane's introns, label and hole cuts sit on it.
- Strand colors say the drawn twist, by each lane's `turned` and never by px,
  which round. `ribbons.filter` and the tables' `strand` say the record's
  (ADR-313).
- A lane `rows.spans` names (`rowSpans.ts`) skips all of this. Its decision is
  fixed, rung 1 with its span's first base on the anchor span's (or the
  displayed region's) start, and it goes in through the `frozen` path, so no
  vote, pin, freeze or slide moves it. Its frame carries the span, and
  `frameReach` and `frameSegments` cut what it draws to that span. It opens no
  hole and states no change (`laneIndelViews`). It draws a row whether or not
  a record places it. Its header states its span's locstring and length, the
  anchor's included (`Lane.span`). A mate lane with no span
  writes the stretch it matched short where it reads in Mbp,
  `Pp1:16.53-16.66 Mbp` (`getBpRangeDisplayStr`), with the exact coordinates
  a hover on its name (`LaneHeaderRow.where`). A ribbon piece crossing a span's edge is
  cut on both rows together (`cutToRowSpans` in `addAcrossHoles`). A CIGAR
  piece is one match run, so that cut follows the alignment.
  Its fetch windows are its snapped screen cut to the span, and none where
  that leaves nothing. It pivots on the displayed region holding the anchor
  span's start. In a reversed view the sheet mirrors. `laneRowProblemViews`
  names the spans that cannot draw as written, for the display's notices and
  the tables' `warnings`.

## What the changes chip may say

- A deletion says that the haplotype has none of a stretch, and an aligner or a
  graph can set one copy of a gene in another place: HG00133#1 passes over 94 kb
  at AMY1 and has 94 kb of its own 17.5 kb on. So a deletion or an insertion is
  stated only inside one alignment with fewer than 10 bases on the other side (a
  gap in an assembly can be 10 N), or between two that touch, and only where
  nothing the lane has could undo it (`laneIndelsOf`). Every other gap is
  `unstated`, and only the structure order reads it.
- That needs all that the file has of the lane. An indexed file holds whole
  genomes and is read a window at a time, so its lanes name inversions alone
  (`statedLaneChanges`), and so do those of any other file where the window cuts
  a record (`recordCut`). Looking for the other copy within the deletion's own
  length instead was measured on the HPRC PIF, against the haplotypes' own
  sequence: 4% of the deletions a reader would see were in haplotypes that have
  the stretch, and at no other distance under 1%.
- What it cannot see: a copy the file leaves out, and N in either genome where
  the alignment neither writes mismatches (`X`) nor counts N (`nn`). minimap2
  sets 100 N of a lane against the anchor beside the deletion, `44494D100X`.
- A lane with no step in the window says so and never how much anchor it is off,
  since a contig that jumps back passes over the window more than once.
- A gap holding lane bases of the other strand states nothing, and netting a
  gap's two sides into one change infers an allele
  ([ADR-137](../architecture-decision-records/adr-137-jbrowse-shows-sv-evidence-and-does-not-infer-alleles.md)).
- An inversion is tested on the runs' outer anchor ends. Paralog hits put the
  inner ends out of order.

## Order, decisions and assemblies

- Lanes follow `rows.tree`'s leaves where a rotation lists `rows.sort`
  (`placedLanes`, ADR-219), else `rows.sort`, then `rows.order` (`laneOrderingOf`): as the track
  lists them, or by structure, which `auto` picks for a graph alone. A lane the
  first leaves out takes the other, then its heaviest contig's weight, not
  placement count. Weight changes with the window, so of the lanes the track
  lists it orders only one genome's copies. The structure order chains the drawn
  lanes over the blocks on screen, lanes alike there following the chain over all
  that was fetched, then puts each other lane in where it lengthens the chain
  least, so a taller stack moves no row. It is held until a fetch leaves the
  window, and moves the lanes only for `REORDER_GAIN` (`holdLaneOrder`). Against
  the best order for the sequence neighbouring lanes share, by the graphs' own
  pairwise alignments, 5 of 127 windows of five hosted pangenomes lose over 5% of
  a window; chaining the whole cohort over all that was fetched, then cutting it
  to the lanes drawn, lost that in 19. Profile a contig on the strand holding most of its
  bp; the drawn strand comes from a vote the order feeds.
- An empty `rows.kept` draws every lane where they number eight or fewer or fit
  the height at the floor pitch. Past that it draws `laneCapacity` of them, as
  many as fit unscrolled above the notice up to eight, or more where more fit
  at twice the floor pitch, picked from `rows.spans`, then `rows.sort`, then
  the track's lanes, then the declared ones (`cappedGenomes`), so a pan never swaps them. The notice
  counts the rest and opens the picker. While it leaves lanes out
  (`lanesCrowded`) a mate lane fetches no fallback gene track and prints no
  gene names. A 561-pair SyRI track drew 33 lanes at the floor, each fetching
  and labelling its genes, in 51 s.
- A lane with no gene track named takes the config's before one added to the
  session, whatever their formats (`addedTrackIds`): adding predicted genes took
  TP53 off the anchor lane, and a GFF3 outranks the BigBed most hubs' genes are.
  Desktop's Add track writes to the config, so there it still can. What a strip
  draws does not count: passing over it put K12's alignment blocks in its gene
  row once a strip drew its genes.
- Mate-lane genes fetch only for lanes beside a near-screen gutter
  (`nearScreenLanes`), and only once those gutters hold their ribbons
  (`laneLinksLanded`) or the anchor fetch failed; the anchor lane's genes fetch
  beside the anchor records. Over HTTP/1.1's six connections a host, gene reads
  sent with the ribbons queued them: a 33-lane SyRI track over a remote server
  drew its ribbons in 51 s, and in about 3 s with genes held back.
- Lanes decide at the settled view (`coarseBpPerPx`, `coarseOffsetPx`), lay out
  at a stamped zoom (`renderBpPerPx`) and draw at the live one through
  `viewMap`. Reading the live zoom costs a whole decision per frame, and laying
  out at it the whole stack, cells and labels: a 15-lane zoom frame cost 24 ms
  against a pan's 7 (`BENCHMARKING.md` has the after). A still view, a zoom
  past 1.25x of the stamp (`ZOOM_RESTAMP_FACTOR`) or a screen past `stackReach`
  lays out again. A lane draws through `viewMap` after its own map, which
  holds only its motion and slide. A DOM overlay follows `viewMap` through
  one container's transform and width, and a lane's map through its row's
  percent left and width, as the gene labels do: a label that reads either map
  renders every frame, and one that reads a CSS variable is restyled every
  frame (`BENCHMARKING.md`). A frame draws only the layers of the lanes on
  screen (`renderLayers`). Building only those lanes' cells was measured and
  left: a restamp of 300 lanes of 30 genes costs about 21 ms warm (9 ms the
  stack, 9 the lane cells, 7 the ribbons), and it runs once per restamp, not
  per frame.
- Weigh the alignment median as the contig vote does (`voteEvidence`). By bp,
  one long gene slid the HOX lanes off their cluster.
- A nameless record's group key is its id, so a source must mint the same id on
  every refetch, or the clicked outline re-resolves elsewhere.
- Never call `assemblyManager.get` for a lane the session lacks. It makes the
  Hubs plugin connect each genome's whole config; the display batches them
  through `Core-describeAssemblies`.
- Return a lane's temporary assembly through the session captured at attach: the
  display is destroyed after its view detaches.
- A lane rule goes in the views `MultiWayTablesHost` also installs, or the
  tables keep the old one.

## Suitability for graph pangenomes

- One row per haplotype is not the frame at cohort scale: every window fetches
  the cohort, and "which haplotypes differ here" is a genotype question. The
  answer is two surfaces with a hand-off.

## Lane fit

A lane draws one block of its contig (`blocksOf`), a piece lane the whole piece,
and the rung rounds up its extent. A block gap of 1.5 windows was measured and drew more wide steps.

<!-- BEGIN GENERATED MEASUREMENT multiway-lane-fit -->

_Generated by `pnpm autogen` — edit the source, not this block._

| lane     | mean rung | rung chg | rung osc | wide steps | undrawn |
| -------- | --------: | -------: | -------: | ---------: | ------: |
| panTro6  |     1.32x |       14 |        0 |         10 |   13.8% |
| gorGor6  |     1.29x |       11 |        1 |         15 |    4.6% |
| ponAbe3  |     1.41x |       10 |        1 |         17 |    5.2% |
| rheMac10 |     1.60x |       11 |        1 |         32 |   10.6% |
| calJac4  |     1.26x |       14 |        2 |          5 |   26.5% |
| mm39     |     1.33x |       12 |        1 |          6 |   10.1% |
| canFam6  |     1.05x |        8 |        3 |          0 |      7% |
| bosTau9  |     1.21x |       11 |        2 |         11 |    8.6% |


<!-- END GENERATED MEASUREMENT multiway-lane-fit -->

## Lane stability

The vote weighs shared runs by the product of group weights, against the lane
above, or the anchor where the two share fewer than three groups. Three
alternatives (the lighter run's weight, the heaviest collinear chain, the anchor
throughout) cross less on no lane. An alignment also votes with its own strand,
at half its weight squared, which is the pairs its own bases make, so one chain
settles a lane alone and turns a held one. An array record's strand never
votes: it sets the way of a fresh lane that draws nothing else, and turns no held
one. So one tiny hit beside an array decides the lane.
Pairs tied on either axis say nothing. Reading the order of the hits alone drew 8 to 10% of the liftOver lanes
against their strand on a fresh load, and 27% of them along a 50 kb pan. A held
lane re-aligns once its median sits more than a sixteenth of the width from its
reference (`HOLD_DRIFT`).

<!-- BEGIN GENERATED MEASUREMENT multiway-lane-stability -->

_Generated by `pnpm autogen` — edit the source, not this block._

| lane        | contigs seen | contig chg | contig osc | drawn flip chg | drawn flip osc | fallback flip chg | fallback flip osc | empty steps | crossed steps | rung chg | rung osc | slip steps | median slip px | max slip px | off > 64 px | p90 off px |
| ----------- | -----------: | ---------: | ---------: | -------------: | -------------: | ----------------: | ----------------: | ----------: | ------------: | -------: | -------: | ---------: | -------------: | ----------: | ----------: | ---------: |
| peach       |            2 |          3 |          0 |              5 |              0 |                 8 |                 1 |          33 |             8 |        6 |        0 |         47 |             97 |       4,545 |       17.4% |         73 |
| cacao       |            1 |          2 |          0 |             10 |              1 |                17 |                 3 |          33 |            26 |       14 |        1 |         46 |            114 |       2,011 |        7.6% |         61 |
| citrus      |            3 |          6 |          0 |              9 |              1 |                13 |                 3 |          33 |             9 |        2 |        0 |         41 |            131 |         446 |        5.4% |         44 |
| poplar      |            4 |          7 |          0 |              5 |              1 |                10 |                 1 |          33 |             4 |        4 |        0 |         47 |            131 |       7,303 |        1.8% |         33 |
| tomato      |            4 |          8 |          0 |              8 |              1 |                11 |                 2 |          33 |            28 |        6 |        0 |         40 |            130 |       2,914 |        9.8% |         61 |
| arabidopsis |            4 |          6 |          0 |              7 |              0 |                16 |                 7 |          34 |            41 |        2 |        0 |         56 |            120 |      12,035 |        5.4% |         44 |


<!-- END GENERATED MEASUREMENT multiway-lane-stability -->

A lane keeps its contig and block until a challenger has three times their
evidence (`LANE_SWITCH_MARGIN`). An anchor gene whose matches the lane draws
none of gets a tick at the lane's foot, which pins the lane there
(`unelectedMatches.ts`). Only a source whose records are all named ticks: on
hg38 liftOver chains the ticks tile into bars under every lane before any
zoom-out. An alignment source marks instead where its ribbons are colored by a
category, each mark in its ribbon's color (`offscreenEnds.ts`, ADR-310). A second region per lane, drawn beside the first, was built and
declined: on the zoom-out walk it cut
grape drops from 32 to 21 but raised liftOver's from 45 to 72, for about 1,400
source lines.

A pairwise record is a group with one mate, so below the top lane a lane votes
against the anchor (`multiwayLaneDirection.probe.ts`).
