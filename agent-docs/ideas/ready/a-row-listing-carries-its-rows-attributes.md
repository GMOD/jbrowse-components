---
name: a-row-listing-carries-its-rows-attributes
description: A mark display over a VCF sees none of its samples, and a mark display bands a facet by a samples table's column but no other listed attribute. Read before adding a row attribute source or a listRowSources.
---

# A row listing carries its rows' attributes

`ListedRowSource.attributes` (`BaseAdapter/rowSources.ts`) carries a row's
fields; `MultiWiggleAdapter` and the MAF adapters fill it, as do the BED
adapters from a `samplesTsvLocation` (a listing naming no field, which adds no
row), and the mark family reads it in `rows.filter`, `rows.color` and
`rows.annotations` (ADR-260). Left:

- **The VCF adapters list no rows**, so a mark display over a VCF sees no samples.
  ADR-189 names the listing (`field: 'samples'`, behind a `flatten`); build it on
  `vcfSourcesAndWarnings`. Uncached on purpose: a split VCF reports a contig that
  failed to open as a warning. `MarkScanPlotFields` calls it on every scan, so a
  split VCF opens every contig header for a count it discards.
- **A facet bands by a `samplesTsvLocation` column, not by another listing's
  attribute**, a subtrack's `group` say. `plotSplitOf` reads config alone: the
  slot being set says a table is coming, and nothing in the config says a
  listing will carry attributes, so counting those flips `bandsRows` after a
  first fetch. The VCF and bedGraph adapters take the slot and list no rows, so
  there the facet bands nothing and a notice says so.

Declined 2026-11-09: a `rows.data` table in config. A map by row name must clear
when `rows.field` changes and a regex list must survive it, and the samples table
already is the per-row table.
