---
status: Accepted
summary: "In the linked view, a read's pieces that fold back over each other (50 bp or more, opposite strands) take two rows, one per strand, joined by elbows and worked out once per molecule; a same-strand overlap keeps one row. Amends ADR-225"
---

# ADR-290: A molecule that folds back over itself steps down a row

## Status

Accepted (2026-11-28), Colin's pick of the two-row prototype. Amends
[ADR-225](adr-225-read-connectors-are-a-connector-mark.md): a connector between
two rows of one stacked molecule is an elbow. One-row chains are ordered by
[ADR-293](adr-293-the-linked-view-places-a-molecule-by-its-sv-evidence-then-widest-first.md),
and arms carry strand colors
([ADR-292](adr-292-the-linked-view-paints-a-plain-fill-by-insert-size-and-orientation.md)).

## Context

The linked view draws one row per molecule. One that folds back over itself (an
inverted duplication, a fold-back inversion) drew its arms on top of each other,
and only the yellow overlap bar showed the second. A tandem duplication overlaps
on the same strand, where one row under the bar shows the span at a glance.

## Decision

- **A fold**: two pieces of one read overlapping by `SV_INDEL_MIN_BP` (50 bp) or
  more on one refName, opposite mapping strands, same mate end.
- **Two rows, one per strand** (`assignChainSubRows`, `computeChainLayout.ts`).
  Two pieces on one strand never part, and a piece that folds onto nothing stays
  on the top row.
- **Which strand is on top** comes from the fold set's own read-order walk
  (`walksForward`), so one molecule read off either strand stacks alike, and no
  tie falls to arrival order.
- **Once per molecule, across regions** (`chainSubRows`), so a piece sits on one
  row on both sides of a seam. Only a molecule one region shows on both strands
  with a supplementary goes on to the cross-region merge (`foldableChains`).
- **The block** reserves both rows over the molecule's whole extent, with no
  blank row.
- **Stacked molecules place first, forward strand on top before reverse**, so a
  pile reads as two blocks of one color order.
- **Every join between two rows of one is an elbow** (`joinsSubRows`,
  `stepElbow`): along the first end's row, or the second's where the first is
  occupied between the feet.

## Consequences

- At the COLO829 fold-back 124 rows become 181, 57 molecules stacking. Paired
  short reads gain no row.
- Layout costs 29.4 to 32.1 ms for 100k paired reads, and on long reads with one
  in ten folding 27-29 to 39-40 ms a region; with no folds, noise.
- A pan that gains or loses a fold moves its molecule past every fold, and
  ordinary reads sit below them, where a row cap drops them first.
- At a row cap a stacked molecule that does not fit is hidden whole.
- A third pass takes its first's row under the overlap tint.
- Group-by by strand stacks in neither lane.

## Rejected

| Option | Why |
| --- | --- |
| Stacking same-strand overlaps too | A tandem duplication's span turned into a staircase |
| A blank row under each stacked molecule | 57 of 238 rows empty at COLO829; pileup rows hold reads |
| Two lanes inside one row | 3 to 5 px, too thin for an arm or arrowhead |
| A staircase down the whole walk, per region | A distant piece turned the arms over, and a piece in two regions took two rows |
| One fixed elbow corner | It draws over the read where the upper arm lies between the feet, for about 3.1 kb at STK11 |
| The forward strand always on top | Deletes the walk, but arm ends are ragged and folds stay scattered. Colin picked the two blocks from captures |
| A thin overlap bar on the seam | New default ink IGV does not draw, busy at 3 px rows. Dropped for now (Colin) |
| One row under the yellow bar | Ranked below two rows in strand colors at every fold locus by two cold readers |
| Rows in genomic order | Arm starts follow read length, so a pile alternated |
