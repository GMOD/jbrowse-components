---
name: small-fixes-in-dotplot-synteny-and-diagonalize
description: "Six synteny faults: chromosome re-ordering downloads the fine tier, a chain over several slices draws once or not at all, the dotplot ignores refName aliases and walks whole CIGARs, by-id lookup opens every genome, and a huge CIGAR op wraps."
---

# Small fixes in dotplot, synteny and diagonalize

## A chain over several slices draws in one, or none

A 1 Mb `1000000M` record over three query slices draws only over the first, and
with a target showing `t:200000-200200`, adding a second query slice can erase
the alignment both axes show; "Collapse introns" and multi-locus searches reach
it. Reproduced with a test through both workers. `placeBlockInRegions` and the
large-block clip choose one region by overlap: return one placement per pair of
regions the ops connect, keeping the fast path for one region per axis, and
check hover, selection and `pickFollowFeature`, since one id would own several
rows.

## A contig filter that works in synteny blanks the dotplot

Where a file says `NC_1` and the assembly `chr1`, `filter: [{field:'query',
equal:'chr1'}]` makes every alignment transparent in the dotplot. Reproduced
with a test at function level; the missing rename in
`DotplotDisplay/afterAttach.ts` is from reading. Run the two refName lanes
through `renameDictLane` as the synteny display does, leaving `skippedHRefNames`
and `skippedVRefNames` in file spelling.

## "Re-order chromosomes" downloads the fine tier genome-wide

On a PIF track it reads the fine rows, 64 MB against 1.3 MB coarse for hs1
against mm39, though the algorithm never reads a CIGAR, so `autoDiagonalize`
pays this before the first picture. Reproduced with a test. `executeDiagonalize`
sends `bpPerPx`, which no adapter reads, and no `lodTier`: set `lodTier:
'coarse'` there and delete `DiagonalizeArgs.bpPerPx`; a file without a coarse
tier falls back to fine.

## The dotplot walks a whole chain at every zoom step

One 97.5 Mb block of a million ops builds up to a million segments on the main
thread, 224 to 787 ms per zoom, where clipping to the fetch window builds under
5,000. Measured. Call `clipLargeBlockToWindow` in the dotplot worker as synteny
does, and ship untrimmed `starts` and `ends` so the tooltip does not report the
clipped span. Do this with the slices fix above, which changes the same call.

## Looking up one alignment opens every genome

On a three-child `MultiPairwiseSyntenyAdapter`, the band fetch reads 1 file and
a by-id lookup reads 3; a 241-child star would open 241 indexes on each follow
settle. Reproduced with a test. Pass `targetAssemblyName` through
`findAlignmentById`, respelled for the adapter. This multiplies the whole-span
query in
[three-synteny-reads-that-do-more-than-they-need](three-synteny-reads-that-do-more-than-they-need.md).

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
