---
name: a-vector-variant-matrix-writes-each-cell-rect-several-times
description: A variant matrix exported as vector writes one rect per cell with rows snapped to whole px, so about two thirds of the file is exact duplicates. Dropping the duplicates shows hairline seams between columns, so the fix has to merge or snap columns too.
---

# A vector variant matrix writes each cell rect several times

With rasterizing off, `matrixCellMark.paintBlock` emits one `fillRect` per cell
with rows snapped to whole px, so sub-pixel rows land on identical rects:
`vcf_cluster_snapshot.svg` is 9.5 MB, 119,263 rects of which 40,892 are distinct.
Only a user who asks for vector pays. The rows layout's `cellMark` snaps x too;
uncounted.

Keeping the last opaque paint per distinct rect and merging same-color cells cut
it to 3.1 MB and was reverted: vertical seams show, since column edges sit at
fractional x and overpainting had hid them (4.4% of pixels changed). A fix first
snaps column edges to whole px in the vector path or merges horizontally too, and
lands on before/after captures. A cell may be dropped only under an opaque rect;
the merge of abutting same-color cells is exact.
