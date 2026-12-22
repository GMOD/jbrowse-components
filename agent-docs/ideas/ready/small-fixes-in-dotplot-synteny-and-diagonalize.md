---
name: small-fixes-in-dotplot-synteny-and-diagonalize
description: "Six synteny faults: a hover measures a cut deletion short, by-id lookup opens every genome, some displayed slices stay blank with no mark, a huge CIGAR op wraps, many slices over one chain are slow to place, and a dotplot zoomed out shows a stub until the refetch."
---

# Small fixes in dotplot, synteny and diagonalize

## Looking up one alignment opens every genome

On a three-child `MultiPairwiseSyntenyAdapter`, the band fetch reads 1 file and
a by-id lookup reads 3; a 241-child star would open 241 indexes on each follow
settle. Reproduced with a test. Pass `targetAssemblyName` through
`findAlignmentById`, respelled for the adapter. This multiplies the whole-span
query in
[three-synteny-reads-that-do-more-than-they-need](three-synteny-reads-that-do-more-than-they-need.md).

## A slice with no ribbon can go unmarked

With no CIGAR, a record over `q:0-200, 2000-2200, 4000-4200` facing
`t:0-200, 4000-4200` leaves the middle slice blank with no off-screen mark,
where a `10000M` one marks it; `placeInProportion` answers only the pairs its
straight line meets. With a CIGAR, a facing region wholly inside a gap goes
unmarked the same way. On the target axis a slice with no ribbon goes unmarked even with a
plain `1000000M`. Reproduced with a test. Have `placeInProportion` answer
an unpaired part per own region, as `placeByOps` does.

## A CIGAR op of 2^28 bp or more wraps

`830829764M` parses to a length of 25523396 in `parseCigar2Typed`, and the
ribbon disappears on zooming in; it needs a PAF writing one op per
chromosome-scale block, in wheat or similar. Reproduced with a test. Split long
ops with the `pushPacked` helper in `coarseCigar.ts`.

## Many slices spread along one chain are slow to place

`placeByOps` walks the ops from the first for every slice: one 500,000-op chain
over 30 slices took 0.2 to 0.4 s, 300 took 1.5 to 3.7 s and 1000 took 4.5 s, with
no abort check inside. A gene's exons sit in a short span and stay cheap; a wide
multi-locus search does not. Measured with a test. Walk once with the slices
sorted, carrying the op and position reached.

## The synteny hover measures a deletion cut at a region's edge

`100000M100000D100000M` with the query row showing 80,000 to 120,000 reads
`20,000D`. The dotplot gives no length there (`segmentCigarOp`). Reproduced with
a test. In `getCigarOpAtInstance`, an op tile sharing an edge with its base block
was cut, since an alignment ends on matches.

## Zooming a dotplot out of a long chain shows a stub until the refetch

A 100 Mb chain fetched at 100 bp/px and redrawn at 1000 covers only the old
fetch window until the debounced refetch lands. Measured with a test.

## Ruled out

- Reverse strand with a reversed region: the walk and corner conventions agree
  and are tested.
- Whole-genome precision: cumulative bp stays Float64 until window-relative
  upload (ADR-067).
- Self-alignment mirrors are handled by `createSideDedupe`.
