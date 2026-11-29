---
status: Accepted
summary: "In the linked view the pieces of a read that fold back over each other (50 bp or more on the opposite mapping strand) put one strand on each of two rows, joined by elbows; the rows are worked out once per molecule across every region, and the molecule reserves them as one block with no blank row under it. A same-strand overlap (a tandem duplication) keeps one row and the yellow overlap bar. Amends ADR-225"
---

# ADR-290: A molecule that folds back over itself steps down a row

## Status

Accepted (2026-11-28), Colin's pick of the two-row prototype in the long-read SV
round (`agent-docs/handoffs/linked-view-foldbacks.md`), without its blank row.
Amends [ADR-225](adr-225-read-connectors-are-a-connector-mark.md): a connector
between two rows of one stacked molecule is an elbow.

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
  on opposite strands and a read has one primary, only a molecule with a
  supplementary in some region and pieces on both strands is looked at
  (`foldableReadsByRegion`), which leaves out every unsplit pair and every
  split read on one strand.
- **The block.** A stacked molecule reserves its two rows over its whole extent
  (`placeChainBlock`), with no blank row under it, so no other molecule
  interleaves between its rows and its connectors stay inside it.
- **Every join between two rows of a stacked molecule is an elbow**
  (`CONNECTOR_ELBOW`), split junction or mate link, same strand or not
  (`joinsSubRows` keeps them out of the straight-line pass). It runs along the
  upper row and turns down at the lower foot, so the corner follows from the
  two feet's rows and the one bit says only "elbow". The cubic's two control
  points sit at the corner; the shader's `placeCubic` mirrors
  `placeConnector`, which Canvas2D, hit testing and the SVG path call.
- The overlap bar and its two kinds are found per row, and the molecule's hit
  box spans both rows.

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
  laptop, so the block search is a binary search and only a molecule with
  pieces on both strands is looked at.

## Consequences

- A fold-back reads as two arms joined by an elbow, and STK11's III-IV repeat
  draws twice, on two rows: the two forward pieces share the top one. Two of
  three tandem duplications sampled are pixel-identical to the one-row picture.
- A many-pass read (a hairpin read through again and again) takes two rows,
  each strand's passes under the overlap bar on its own row.
- A fold adds a row across the molecule's whole extent, so an ultra-long read
  with a small fold at one end reserves its second row along all of it.
- A piece that leaves or enters the loaded regions moves no arm unless it folds
  onto one, directly or through other folds. One that does can turn its set
  over (STK11's first piece leaving swaps the other two), and a molecule whose
  last fold leaves drops back to one row, the rows below shifting up.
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
| Two corners for the elbow, along the first end's row unless the read has an alignment there between the feet and none on the second end's row (`stepElbow`, `CONNECTOR_RUN_FIRST` / `CONNECTOR_RUN_LAST`) | Two shader bits and a row scan per join for no gain: at COLO829 it drew the same elbow as the fixed rule, and at STK11's second junction its run along the first end's row lay 3.2 kb along the reverse arm, where the fixed rule overlaps the read for 212 bp |
| Rows in genomic order, leftmost start first, each piece on the first row it folds onto nothing in | At the COLO829 fold-back both arms run off the left of the view and their starts are where each read began, so which arm took the top row followed read length and the pile alternated, where the walk keys on the fold junction's two feet, which are the event's |
