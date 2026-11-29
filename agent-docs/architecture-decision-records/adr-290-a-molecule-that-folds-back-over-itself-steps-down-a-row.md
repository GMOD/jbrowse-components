---
status: Accepted
summary: "In the linked view a piece that overlaps another piece of the same read by 50 bp or more on the opposite mapping strand steps down one row, joined to the row above by an elbow; the stacked molecule reserves its rows as one block with no blank row under it. A same-strand overlap (a tandem duplication) keeps one row and the yellow overlap bar. Amends ADR-225"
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

- **The rule.** Walked in read order, a piece stays on the current row unless
  it overlaps a piece already there by `SV_INDEL_MIN_BP` (50 bp) or more, on
  the opposite mapping strand, with the same mate end and neither of them
  secondary. It then takes the next row down (`assignChainSubRows` in
  `LinearAlignmentsDisplay/computeChainLayout.ts`). The strand is the record's
  mapping strand, not the colour the molecule's frame gives it.
- **The walk is strand-independent** (`walksForward`): one molecule read off
  either strand stacks into the same picture, which way its first junction
  moves on the reference deciding the direction.
- **A fold is one read mapping back over itself.** The two mates of a pair are
  two reads, so a split mate whose supplementary overlaps the other mate on the
  opposite strand stays on one row. A secondary alignment over its primary is
  another placement of the same bases and stays too. Since a fold needs two
  non-secondary pieces of one mate end and a read has one primary, only a chain
  with a supplementary is walked (`groupSplitChains`).
- **At most eight rows** (`MAX_CHAIN_SUBROWS`). The pieces after the eighth
  stay on the eighth row, where the overlap bar marks them.
- **The block.** A stacked molecule reserves its rows over its whole extent
  (`placeChainBlock`), with no blank row under it, so no other molecule
  interleaves between its rows and its connectors stay inside it.
- **The join between two rows is an elbow** (`CONNECTOR_RUN_FIRST` /
  `CONNECTOR_RUN_LAST`): it runs along whichever row the read leaves empty
  between the junction's two feet, then turns onto the other row. The shader,
  `placeConnector` (Canvas2D and hit testing) and the SVG path share the
  geometry.
- The overlap bar and its two kinds are found per row, and the chain's hit box
  spans its top to bottom row.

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

## Consequences

- A fold-back reads as two arms joined by an elbow, and STK11's III-IV repeat
  draws twice. Two of three tandem duplications sampled are pixel-identical to
  the one-row picture.
- A fold adds one row per arm across the molecule's whole extent, so an
  ultra-long read with a small fold at one end reserves its second row along
  all of it.
- The rows of a molecule are worked out per displayed region from the pieces
  loaded there, and the block takes the tallest. As a piece at either end
  leaves the loaded region, the remaining arms keep their order, but a molecule
  whose fold leaves it drops back to one row and the rows below shift up.
- Group-by lays out each lane separately, so a fold whose arms fall into two
  lanes (grouped by strand) stacks in neither. Sort is not offered in the
  linked view.

## Rejected

| Option | Why |
| ------ | --- |
| Stacking every overlap, same strand included (the first prototype, `c8e70f0c31`) | Worse at both tandem duplications sampled: the duplicated span turned into a staircase, where one row under the yellow bar shows it whole |
| A blank row under each stacked molecule (`b570401e81`) | 57 of 238 rows at the COLO829 fold-back were empty. A cold reader did find pairs easier to tell apart with it, but pileup rows hold reads |
| Two lanes inside one row | At real row heights each lane is 3 to 5 px, too thin to read an arm or its arrowhead |
