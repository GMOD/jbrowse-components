---
name: a-legend-row-explains-itself-on-hover
description: "A legend row could show one sentence of help on hover, first for the variant genotype key. Waits on a user who is confused. Also holds two parked changes to that key."
---

# A legend row explains itself on hover

Colin raised a question mark icon in the variant display's key, to say why it
reads as it does, and doubted it was worth making (2026-12-30); the icon was
considered and not preferred. The rows that need saying are "No call", which
also covers a spanning deletion, and "Most common alt allele", which is a
different allele at every site. **Waits on a user
asking what a row means**: only we have been confused by it, and
`multivariant_track.md` explains the rows. Not for v5.

## Design

An optional `help` sentence on `LegendItem` and `ColorLegendEntry`
(`packages/core/src/ui/legendSpec.ts`), shown by `FloatingLegend` in the tooltip
it already uses. Every display's legend can then carry one. The variant key's:

| Row | Help |
| --- | --- |
| Most common alt allele | At each site, the alt allele the most haplotypes in the file carry. It can be a different allele at every site. |
| Other alt alleles | Any other alt allele at a site. Hover a cell to see which one. |
| No call | No genotype was called here, or a deletion in another record removed this base. |

An icon is easier to find, but adds a control to a small box that has close
buttons already and sits on the data. Neither reaches an SVG export.

## Parked for the same key

From the reviews behind ADR-284's 2026-12-30 revisions; each changes the look, so
show Colin captures first.

- **A color and row of its own for `*`**, such as "Deleted by another record",
  in place of the no-call's. It helps most in equal-width columns, where nothing
  covers the cell and a deletion's carriers read as missing data.
- **A heading naming the site over named alleles**, where one record paints two
  or more hues beside others and the key still reads one general row over
  several specific ones.
