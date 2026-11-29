---
status: Accepted
summary: "In the linked view, a read's pieces that fold back over each other (50 bp or more, opposite strands) take two rows, one per strand, joined by elbows and worked out once per molecule; a same-strand overlap keeps one row. Amends ADR-225"
---

# ADR-290: A molecule that folds back over itself steps down a row

## Status

Accepted (2026-11-28), Colin's pick of the two-row prototype in the long-read SV
round (`agent-docs/handoffs/linked-view-foldbacks.md`), without its blank row.
Amends [ADR-225](adr-225-read-connectors-are-a-connector-mark.md): a connector
between two rows of one stacked molecule is an elbow. Amended 2026-11-29 with
the placement order, Colin's pick from captures of two orders against the
landed one.

## Context

- The linked view (`unit: 'chain'`, the menu's "View as pairs/link
  supplementary alignments") draws one row per molecule. A molecule that folds
  back over the same stretch of reference, an inverted duplication or a
  fold-back inversion, draws its two arms on top of each other, and the yellow
  "Split segments overlap here" bar over them is all that shows the second
  arm. At the COLO829 tumour fold-back (chr3:26,621,800-26,623,600, ONT) every
  supporting read drew as one bar, and at STK11 (RERF-LC-KJ ONT,
  chr19:1,201,271-1,232,962) the molecule that crosses III-IV twice drew the
  repeat once.
- A tandem duplication also overlaps itself, on the same strand. There the
  yellow bar over one row marks the duplicated span, which a reader takes in
  at a glance.

## Decision

- **A fold.** Two pieces of one read fold onto each other when they overlap by
  `SV_INDEL_MIN_BP` (50 bp) or more on one refName, on opposite mapping
  strands, with the same mate end. The strand is the record's mapping strand,
  not the colour the molecule's frame gives it.
- **Two rows, one per strand** (`assignChainSubRows` in
  `LinearAlignmentsDisplay/computeChainLayout.ts`). A fold only ever joins the
  two strands, so each set of pieces joined by folds, directly or through each
  other, puts one strand on each of two rows. Two pieces on one strand never
  part, so a tandem duplication beside a fold keeps its yellow bar, and a piece
  that folds onto nothing stays on the top row.
- **Which strand is on top** comes from that set's own read-order walk
  (`walksForward`): walked the way its first junction moves rightward on the
  reference (or, where both ways move alike, from the leftmost first junction),
  the strand the walk starts on takes the top row. Only the set's pieces count,
  so a piece that folds onto neither arm cannot turn the arms over, and one
  molecule read off either strand stacks into the same picture. Read order is
  the clip at the start of the read, then start, end and read key, so no tie
  falls to arrival order.
- **Once per molecule, across regions** (`chainSubRows`). The rows come from the
  molecule's pieces in every displayed region, one per read key however many
  regions hold a copy, so a piece sits on one row on both sides of a seam, and
  the connector feet, the hit box and the overlap bar all read that one answer.
- **A fold is one read mapping back over itself.** The two mates of a pair are
  two reads, so a split mate whose supplementary overlaps the other mate on the
  opposite strand stays on one row, and a secondary alignment is a chain of
  its own (`chainGroupingKey`). Since a fold needs two pieces of one mate end
  on opposite strands and a read has one primary, a region that shows a fold
  holds both pieces and a supplementary among them, so only a molecule that
  one region shows on both strands with a supplementary goes on to the
  cross-region merge (`foldableChains`, a strand mask per chain index in a
  `Uint8Array`, reading the name of a chain only once its mask passes). That
  leaves out every unsplit pair and every split read on one strand, and a
  molecule no region shows on both strands with a supplementary keeps one row
  though two of its pieces overlap off screen.
- **The block.** A stacked molecule reserves its two rows over its whole extent
  (`placeChainBlock`), with no blank row under it, so no other molecule
  interleaves between its rows and its connectors stay inside it.
- **Stacked molecules are placed first, those with the forward strand on top
  before those with the reverse** (`placementGroup` in
  `compareChainsCanonically`). Each arm paints its own strand (ADR-289) and
  molecules come off both sequencing strands, so down a pile in span order the
  colors alternated, light red over blue then blue over light red. Placed by
  top strand a pile reads as two blocks, each one color order and one shape.
  A one-row chain in several regions still leads, since a row cap drops from
  the end, and a stacked chain in several regions leads its own block. A
  molecule with two fold sets whose top strands differ is ranked by its
  leftmost.
  [ADR-293](adr-293-the-linked-view-places-a-molecule-by-its-sv-evidence-then-widest-first.md)
  orders the one-row chains after them.
- **Every join between two rows of a stacked molecule is an elbow**
  (`CONNECTOR_RUN_FIRST` / `CONNECTOR_RUN_LAST`), split junction or mate link,
  same strand or not (`joinsSubRows` keeps them out of the straight-line pass).
  It runs along the first end's row, unless the read has an alignment there
  between the two feet and none on the second end's row, where it turns first
  and runs along that one (`stepElbow`). Both corners put the cubic's two
  control points at the corner; the shader's `placeCubic` mirrors
  `placeConnector`, which Canvas2D, hit testing, the SVG path and the tables
  API's `alignmentConnectorCurves` call. The tables name the corner in `kind`:
  `elbowAlongRow` runs along the connector's `row` and turns at its `end`,
  `elbowAlongEndRow` turns at its `start` and runs along `endRow`.
- The overlap bar and its two kinds are found per row, and the molecule's hit
  box in each region spans the rows of the pieces that region holds.

## Measurements

- **Rows at the COLO829 fold-back**: 124 before, 181 after, of which 57 molecules
  stack.
- **Paired short reads gain no row**: HG008-T Illumina at chr9:21,930,000-21,990,000
  (24,299 pair chains unfiltered, 940 under the `svSignal` filter) and HG02768
  at 1:39,658,200-39,661,800 (52 under the filter) lay out the same row count as
  before, with no pair chain stacked.
- **Layout time**, `plugins/alignments/benches/chainJoin.bench.ts`'s chain layout
  on ada, min of four: 1 region of 100k paired reads 29.4 ms before, 32.1 ms
  after; 8 regions of 200k 195.5 ms and 198.8 ms. The first version walked every
  pair chain (52 ms and 229 ms).
- **Long-read layout time**, the same bench's `--long` case (nine molecules in
  ten split, one in ten folding) on ada, three runs interleaved: 1 region of 20k
  molecules 27-29 ms before, 39-40 ms after; 8 regions of 40k 54-61 ms and
  75-85 ms. Scanning every span of a row for a free block and building a piece
  record for every split molecule had cost 171-195 ms against 101-105 ms on a
  laptop, so the block search is a binary search.
- **A view with no folds**, the same bench's `--long --nofold` on a laptop on
  AC (load 3.4-3.7), eight runs interleaved with main's layout and, in five
  of them, a second copy of main's as control: 1 region of 20k molecules
  41.6-53.7 ms main, 44.2-51.8 ms after, 44.8-49.6 ms control; 8 regions of
  40k 91.8-101.0, 95.1-102.9 and 94.9-102.5 ms, within noise. With one in ten
  folding, three runs: 43.3-52.4 against 53.8-63.5 ms, and 89.1-104.6 against
  109.5-125.8 ms. A prefilter that hashed every split molecule's name had cost
  the no-fold view 54-58 ms against main's 47-55 ms at 1 region.

## Consequences

- A fold-back reads as two arms joined by an elbow where the fold junction is
  direct (a fold joined only through other regions, as every der(3) molecule
  on chr3 is, has no elbow there), and STK11's III-IV repeat
  draws twice, on two rows: the two forward pieces share the top one. Two of
  three tandem duplications sampled are pixel-identical to the one-row picture.
- In grey reads a fold's two rows read as two unrelated reads. Amended by
  [ADR-292](adr-292-the-linked-view-paints-a-plain-fill-by-insert-size-and-orientation.md):
  the linked view paints a plain fill by insert size and orientation, so the
  arms take their strands' colors however the unit was written.
- A many-pass read (a hairpin read through again and again) takes two rows,
  each strand's passes under the overlap bar on its own row.
- A fold adds a row across the molecule's whole extent, so an ultra-long read
  with a small fold at one end reserves its second row along all of it.
- A piece that leaves or enters the loaded regions moves no arm unless it folds
  onto one, directly or through other folds, and a molecule whose last fold
  leaves drops back to one row, the rows below shifting up.
- At a row cap, a stacked molecule whose two rows do not fit is hidden whole,
  with no arm drawn alone.
- A molecule that folds three times puts its third pass on its first's row,
  under the overlap tint where the two overlap.
- A three-piece fold set's arms exchange rows when an end piece leaves the
  loaded regions, since the walk that picks the top strand then starts
  elsewhere (STK11's first piece leaving swaps the other two). With folds
  placed first, such a molecule also changes block, and one that gains or
  loses its fold on a pan moves past every fold: in the review's probe 30 of
  30 arm swaps and 40 of 40 gained or lost folds moved six rows or more
  (0 of 30 and 14 to 18 of 40 before), and over a sliding window on a
  fold-back pile the mean move per molecule per step went from about 2 rows
  to about 4.
- Ordinary reads sit below every fold, so at a locus with many folds (57 at
  the COLO829 fold-back) they start below the first screen, and a row cap
  drops ordinary reads before folds. A view with no stacked molecule lays out
  as before (5,472 random views compared row for row).
- Folds first costs the eight-region long-read layout about 4 ms in 50
  (`chainJoin.bench.ts --long`, laptop, 5 to 8%); a view with no folds is
  within noise.
- A molecule that goes on to the merge also stacks a fold whose overlap no
  region shows, so cutting a region in two can drop that fold and its second
  row (4 of 3,000 random views in the review's property probe).
- Group-by lays out each lane separately, so a fold whose arms fall into two
  lanes (grouped by strand) stacks in neither. Sort is not offered in the
  linked view.

## Rejected

| Option | Why |
| ------ | --- |
| Stacking every overlap, same strand included (the first prototype, `c8e70f0c31`) | Worse at both tandem duplications sampled: the duplicated span turned into a staircase, where one row under the yellow bar shows it whole |
| A blank row under each stacked molecule (`b570401e81`) | 57 of 238 rows at the COLO829 fold-back were empty. A cold reader did find pairs easier to tell apart with it, but pileup rows hold reads |
| Two lanes inside one row | At real row heights each lane is 3 to 5 px, too thin to read an arm or its arrowhead |
| A staircase down the whole molecule's walk, its direction from the molecule's first junction, worked out per region (`c392589118`) | A distant piece turned the arms over: `+1000-2000, -1200-1900` stacked `[1,0]`, and with a leading `+100-400` the same two arms stacked `[0,1]`. Per region, a piece in two regions sat on row 2 in one and row 0 in the other |
| One fixed corner, always along the upper row and turning at the lower foot (`CONNECTOR_ELBOW`, one bit) | It draws the elbow over the read wherever the upper arm lies between the feet: at COLO829 chr3:24,521,000-24,527,000 along the upper arm for about 1.1 kb and at STK11 for about 3.1 kb, where the two-corner rule runs along the empty lower row. At the COLO829 fold-back both draw the same elbow |
| The forward strand always on the top row (`spike-fold-forward-on-top`, `37dabb7f4b`), the other answer to the alternating colors | Every fold paints light red over blue, and it deletes the walk that picks the top strand (88 lines) and stops arms exchanging rows on a pan. But the arm lengths alternate instead, so arm ends are ragged and elbows turn up or down, and folds stay scattered among ordinary reads. Colin picked the two blocks from captures of both at four loci (2026-11-29) |
| A thin bar in the overlap color on the seam between a fold's two rows (mocked, not built) | Proposed by a design review to mark the doubled stretch whatever the read color. It is new default ink that IGV does not draw, it is busy at 3 px rows, and with ADR-292 the arms carry strand colors without it. Colin dropped it for now (2026-11-29) |
| Going back to one row under the yellow bar | Two cold readers ranked it below two rows in strand colors at every fold locus: the bar hides which piece is which and the gap between the arms. In grey reads it did beat two rows, which ADR-292 answers |
| Rows in genomic order, leftmost start first, each piece on the first row it folds onto nothing in | At the COLO829 fold-back both arms run off the left of the view and their starts are where each read began, so which arm took the top row followed read length and the pile alternated, where the walk keys on the fold junction's two feet, which are the event's |
