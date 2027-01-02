---
name: small-fixes-in-gene-labels-and-row-names
description: "Gene track labels: an expanded lone gene has no way back, a name past its gene's end ignores the mouse, and names go missing at a circular origin or the left edge. Also, renaming a row to its own id shows the file's label."
---

# Small fixes in gene labels and row names

Found in the 2027-01-02 review. The placement code is
`plugins/features/src/LinearBasicDisplay/components/labelPositioning.ts`.

## Expanding the only gene in a fitted track leaves no "show fewer" badge

When the one gene with several isoforms is expanded in a track fitted to its
height, nothing on the track collapses it again. Reproduced with a test, in
`LinearBasicDisplay/isoformTrim.ts`.

## A transcript name past its gene's end takes no hover or click

With labels below, a name can run wider than its gene, and `placedLabelHit`
(`components/hitTesting.ts`) misses that part. Reproduced with a test.

## A feature cut at a circular origin loses its name while panning

For about a label's width of panning, neither piece is named, because the region
drawn first counts as having named it. Reproduced with a test.

## A repeat part's moved label can land under the next part

With labels below, the `isFree` check on a moved label passes a spot the next part
then draws over. Reproduced with a test, and rare.

## An expanded gene's name goes before its description at the left edge

With about 120 px of the gene left on screen, its name and badge disappear while
its description stays. Seen while checking another fix.

## Renaming a row to its own sample id shows the file's label

`NameCell` (`packages/tree-sidebar/src/rowArrangementDrawer/RowShowTable.tsx`)
reads the id typed as "no name of its own" and drops the entry, so a row the file
labels goes back to that label. Reproduced with a test. Drop it only where the
text is blank or matches what the row shows with no entry.
