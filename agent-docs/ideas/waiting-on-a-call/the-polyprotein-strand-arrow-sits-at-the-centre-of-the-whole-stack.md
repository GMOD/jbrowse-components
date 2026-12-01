---
name: the-polyprotein-strand-arrow-sits-at-the-centre-of-the-whole-stack
description: a visual call on where a strand arrow sits; the polyprotein's position is measured and disagrees with the transcript path, and a childless isoform row draws none
---

# The polyprotein strand arrow sits at the centre of the whole stack

`glyphEmitters.ts`'s mature-protein `emitStrandArrow` passes `layout.height`,
every cleavage product's row at once, so on SARS-CoV-2 ORF1ab the arrow lands
about eight rows below the CDS top; the transcript call passes one row. The arrow
is a fixed size, so this is position only. Not verified wrong: an arrow for the
whole ORF centred on it is defensible. In `below` mode each product also owns a
label row.

A related gap: a childless isoform row (`lnc_RNA` with no children beside an
mRNA) falls through to `layoutBox`, and `emitBox` draws an arrow only
`if (isRoot)`, so the row has no direction. The fix names the isoform-stack row,
since a plain leaf child of a gene must not gain one. Get both visual calls
together.
