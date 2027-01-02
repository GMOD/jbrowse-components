---
name: small-fixes-in-dotplot-synteny-and-diagonalize
description: "Six synteny faults: a hover measures a cut deletion short, slices stay blank unmarked, many slices place slowly, a dotplot zoom-out shows a stub, a lane takes the wrong strain's name, and blastn ribbons can double."
---

# Small fixes in dotplot, synteny and diagonalize

## A slice with no ribbon can go unmarked

With no CIGAR, a record over `q:0-200, 2000-2200, 4000-4200` facing
`t:0-200, 4000-4200` leaves the middle slice blank with no off-screen mark,
where a `10000M` one marks it; `placeInProportion` answers only the pairs its
straight line meets. With a CIGAR, a facing region wholly inside a gap goes
unmarked the same way. On the target axis a slice with no ribbon goes unmarked even with a
plain `1000000M`. Reproduced with a test. Have `placeInProportion` answer
an unpaired part per own region, as `placeByOps` does.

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

## A lane keyed by assemblyNameToPanSN takes another strain's name

Opened on another strain, `rice_lanes` names its AGIS-1.0 lane Nipponbare, which
the config does not know. Reproduced with a test. `assemblyByPanSNPrefix`
(`comparative-adapters/src/util.ts`) maps only the track's `assemblyNames` and
ignores the keys of `assemblyNameToPanSN`.

## A by-name all-vs-all blastn can draw one ribbon twice

Where the two directions of a pair differ in identity,
`indexMultiGenomeRecords` (`comparative-adapters/src/multiGenomeIndex.ts`) keeps
both, since identity separates records there for tblastx. Reproduced with a test.
Get a real tblastx file as a fixture before changing it.

## Ruled out

- Reverse strand with a reversed region: the walk and corner conventions agree
  and are tested.
- Whole-genome precision: cumulative bp stays Float64 until window-relative
  upload (ADR-067).
- Self-alignment mirrors are handled by `createSideDedupe`.
