---
name: small-fixes-in-dotplot-synteny-and-diagonalize
description: "Five synteny faults: the dotplot ignores refName aliases and walks whole CIGARs, by-id lookup opens every genome, some displayed slices stay blank with no mark, and a huge CIGAR op wraps."
---

# Small fixes in dotplot, synteny and diagonalize

## A contig filter that works in synteny blanks the dotplot

Where a file says `NC_1` and the assembly `chr1`, `filter: [{field:'query',
equal:'chr1'}]` makes every alignment transparent in the dotplot. Reproduced
with a test at function level; the missing rename in
`DotplotDisplay/afterAttach.ts` is from reading. Run the two refName lanes
through `renameDictLane` as the synteny display does, leaving `skippedHRefNames`
and `skippedVRefNames` in file spelling.

## The dotplot walks a whole chain at every zoom step

One 97.5 Mb block of a million ops builds up to a million segments on the main
thread, 224 to 787 ms per zoom, where clipping to the fetch window builds under
5,000. Measured. Pass the fetch window to `placeBlockInRegions` in the dotplot
worker as synteny does, and ship untrimmed `starts` and `ends` so the tooltip does not report the
clipped span.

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
unmarked the same way. Reproduced with a test. Have `placeInProportion` answer
an unpaired part per own region, as `placeByOps` does.

## A CIGAR op of 2^28 bp or more wraps

`830829764M` parses to a length of 25523396 in `parseCigar2Typed`, and the
ribbon disappears on zooming in; it needs a PAF writing one op per
chromosome-scale block, in wheat or similar. Reproduced with a test. Split long
ops with the `pushPacked` helper in `coarseCigar.ts`.

## Ruled out

- Reverse strand with a reversed region: the walk and corner conventions agree
  and are tested.
- Whole-genome precision: cumulative bp stays Float64 until window-relative
  upload (ADR-067).
- Self-alignment mirrors are handled by `createSideDedupe`.
