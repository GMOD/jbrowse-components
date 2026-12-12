---
name: a-row-listing-carries-its-rows-attributes
description: A mark display over a VCF sees none of its samples, and one over a MAF none of its samples table's columns, and no mark display bands a facet by a listed attribute. Read before adding a row attribute source or a listRowSources.
---

# A row listing carries its rows' attributes

`ListedRowSource.attributes` (`BaseAdapter/rowSources.ts`) carries a row's
fields; `MultiWiggleAdapter` fills it, as do the BED adapters from a
`samplesTsvLocation` (a listing naming no field, which adds no row), and the
mark family reads it in
`rows.filter`, `rows.color` and `rows.annotations` (ADR-260). Left:

- **The VCF adapters list no rows**, so a mark display over a VCF sees no samples.
  ADR-189 names the listing (`field: 'samples'`, behind a `flatten`); build it on
  `vcfSourcesAndWarnings`. Uncached on purpose: a split VCF reports a contig that
  failed to open as a warning. `MarkScanPlotFields` calls it on every scan, so a
  split VCF opens every contig header for a count it discards.
- **A MAF listing carries no attributes**: `mergeSamplesTsv`
  (`plugins/maf/src/util/getSamples.ts`) keeps `label`, `color`, `assemblyName`.
- **A facet does not band by a listed attribute**: `rowAttributeFields`
  (`markConfigViews.ts`) is config alone. Counting listed ones flips `bandsRows`
  after a first fetch.

Declined 2026-11-09: a `rows.data` table in config. A map by row name must clear
when `rows.field` changes and a regex list must survive it, and the samples table
already is the per-row table.
