---
id: variants
title: "@jbrowse/plugin-variants"
description: "JBrowse 2 variant adapters, tracks, etc."
---

Auto-generated from exported functions tagged `#api` in the source. See
[imports and re-exports](/docs/developer_guides/imports_and_reexports) for how to
import these from a plugin.

## variantDensityAlpha

Each record's alpha factor where records too short to see share pixels at
`bpPerPx`, as the variant display fades a zoomed-out row
(`recordDensityAlpha`) at the power of two `bpPerPx` rounds to: 1 where a
record covers its pixels alone. For a host that draws the cells at its own
scale. A column may be a number, read as one record, as R's jsonlite
unboxes a one-row table.

```ts
import { variantDensityAlpha } from '@jbrowse/plugin-variants/tables'

function variantDensityAlpha(opts: {
  start: number | readonly number[]
  end: number | readonly number[]
  bpPerPx: number
}): number[]
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/plugins/variants/src/tables.ts)

## variantFeatureTables

A VCF's records over `regions` as the variant display draws them with no
sample rows, its records band the whole track, in the tables
`featureTables` gives a feature track: `display` is the
`LinearVariantDisplay`'s config as a VariantTrack's `displays` entry writes
it, its record settings under `records` (`compactness`, `collapsed`,
`mark`, `labels`, `facet`, `tooltip.field`), `encoding.color`, `filter`, `heightMode`,
`height` and `growMaxHeight` top-level. Each record takes the band's color,
its SV class's or `featureDefaultColor` under no picked `encoding.color`,
and the key lists the classes the placed records hold, as the browser's
does. The display's own views lay the band out, run on a static host over
the payload the display fetches, which reads no genotype, so every record
the filter admits is listed, a record calling none included. The band
packs `regions` and the view's margin around each (`fetchRegions`). No
density gate refuses a dense window. The adapters must be registered on
`pluginManager` (`registerVariantAdapters`).

```ts
import { variantFeatureTables } from '@jbrowse/plugin-variants/tables'

function variantFeatureTables(
  pluginManager: PluginManager,
  opts: VariantTablesArgs & Pick<FeatureTablesArgs, 'bpPerPx'>,
): Promise<{
  bpPerPx: number
  config: Record<string, unknown>
  fetchRegions: {
    refName: string
    start: number
    end: number
    originalRefName?: string
    assemblyName: string
  }[]
  truncated: number
  sections: { key: string[]; label: string[]; top: number[]; height: number[] }
  legend: { label: string[]; color: string[] }
  legendTitle: string
  ramps: {
    offset: number[]
    color: string[]
    opacity: number[]
    minLabel: string
    maxLabel: string
    id: string
    title: string
  }[]
  glyph: {
    fontSize: number
    arrowLength: number
    arrowStemHalfHeight: number
    chevronWidth: number
    chevronHeight: number
    aminoAcidHalo: string
    sectionLabelHeight: number
  }
  height: number
  features: {
    id: string[]
    name: string[]
    type: string[]
    start: number[]
    end: number[]
    strand: number[]
    top: number[]
    bottom: number[]
    gene: boolean[]
    section: string[]
  } & { region: number[] }
  subfeatures: {
    id: string[]
    name: string[]
    type: string[]
    start: number[]
    end: number[]
    top: number[]
    bottom: number[]
    feature: number[]
  } & { region: number[] }
  rects: {
    start: number[]
    end: number[]
    top: number[]
    height: number[]
    color: string[]
    feature: number[]
    subfeature: number[]
  } & { region: number[] }
  lines: {
    start: number[]
    end: number[]
    y: number[]
    color: string[]
    feature: number[]
    subfeature: number[]
  } & { region: number[] }
  chevrons: {
    position: number[]
    y: number[]
    halfHeight: number[]
    direction: number[]
    color: string[]
    feature: number[]
    subfeature: number[]
  } & { region: number[] }
  arrows: {
    position: number[]
    y: number[]
    direction: number[]
    headHalfHeight: number[]
    color: string[]
    feature: number[]
    subfeature: number[]
  } & { region: number[] }
  aminoAcids: {
    start: number[]
    end: number[]
    aminoAcid: string[]
    proteinIndex: number[]
    top: number[]
    height: number[]
    stopOrNonTriplet: boolean[]
    translExcept: boolean[]
    text: string[]
    fontSize: number[]
    y: number[]
    color: string[]
    feature: number[]
    subfeature: number[]
  } & { region: number[] }
  labels: {
    text: string[]
    kind: string[]
    position: number[]
    y: number[]
    fontSize: number[]
    color: string[]
    feature: number[]
    subfeature: number[]
  } & { region: number[] }
}>
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/plugins/variants/src/tables.ts)

## variantGenotypeMatrix

The matrix the variant display's "Cluster rows by genotype" clusters, over
the records and rows `variantTables` gives for the same args
(`genotypeMatrixOf`): `rows`, named and ordered as its `rows`; `columns`,
each record in `variants.key` order, its key as `variant`, and its `name`,
that key 1-based. With a row per sample, a record takes a column per ALT but
`*`, which reads as missing, `allele` its 1-based index and named
`<key>.<allele>` where it has several, scored 0 to 2 as twice that allele's
share of the called alleles (`readAltDosages`). A record with no ALT but `*`
keeps one column, 0 or NaN. With a row per haplotype, one
column, `allele` 0, 1 where the haplotype carries any ALT but `*`, which is
NaN. `values` holds
them row-major, NaN for a no-call, an unphased call's haplotype, and a sample
the record's file does not list.

```ts
import { variantGenotypeMatrix } from '@jbrowse/plugin-variants/tables'

function variantGenotypeMatrix(
  pluginManager: PluginManager,
  variantArgs: VariantTablesArgs,
): Promise<{
  rows: string[]
  columns: { name: string[]; variant: number[]; allele: number[] }
  values: Float32Array<ArrayBuffer>
}>
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/plugins/variants/src/tables.ts)

## variantRecordTables

The VCF columns of the records a feature table lists, by its `features.id`,
for a host drawing a VCF's records as the variant display's records band
does (`variantFeatureTables`), every record, one calling no genotype
included:
- `records`: each one's `ref`, `alt` (its alleles joined by `,`) and
  `filter`, aligned to `ids`.
- `info` and `infoFields`: its INFO, as `variantTables` gives them.
- `samples`: a row per record and each sample its own file lists, in that
  file's header order (a split VCF's per-contig files may differ), `feature` (an
  index into `ids`) and `sample`; `format`, a column per FORMAT key aligned
  to it, typed as INFO is; and `formatFields`, each key's declaration.
- `annotations` and `annotationFields`: its ANN or CSQ consequences, as
  `variantTables` gives them, `feature` an index into `ids`.

A record `ids` lists more than once, as a feature table lists one crossing
regions in each, has its `samples` and `annotations` rows once, `feature`
its first index. More `samples` rows than `rowLimit` are refused before any
sample is decoded.

```ts
import { variantRecordTables } from '@jbrowse/plugin-variants/tables'

function variantRecordTables(
  pluginManager: PluginManager,
  opts: {
    adapterConfig: Record<string, unknown>
    sequenceAdapter?: Record<string, unknown>
    regions: { refName: string; start: number; end: number }[]
    ids: readonly string[]
    rowLimit?: number
  },
): Promise<{
  samples: { feature: number[]; sample: string[] }
  format: Record<string, unknown[]>
  formatFields: {
    key: string[]
    number: string[]
    type: string[]
    description: string[]
  }
  annotations: {
    [x: string]: number[] | string[] | (string | null)[]
    key: string[]
  }
  annotationFields: { key: string[]; field: string[] }
  info: Record<string, unknown[]>
  infoFields: {
    key: string[]
    number: string[]
    type: string[]
    description: string[]
  }
  records: { ref: string[]; alt: string[]; filter: (string | null)[] }
}>
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/plugins/variants/src/tables.ts)

## variantTables

A region of a multi-sample VCF as the variant display fetches,
filters and paints it, as tables: `variants`, each record the display
keeps, with its `color` as the records band paints it (its SV class's,
else `featureDefaultColor`, under no picked `encoding.color` and under
`phaseSet`; else the alt cells' hue at full dose) and its `filter`;
`info`, each INFO key's
values aligned to `variants`, and `infoFields`, the header's declaration
of each key; `annotations`, each record's SnpEff `ANN` or VEP `CSQ`
consequences, a row per record and consequence, which then leave `info`
(`consequenceTables`); `cells`, each sample's (or under
`rows.field: 'haplotype'` each haplotype's) cell at each record, with its
genotype, its `dosage` and the fill the display paints it; `rows`, the
rows the cells name, top to bottom as the display arranges them by `rows`
and stacks them in `facet`'s bands, each with its label and band; `bands`,
each band's value and label, in stacking order; `legend`, `legendTitle`
and `ramps`, the key the display shows; `rowBackground`, the fill the
display paints behind its rows; `height`, the display's `height` slot
resolved (as written, else its default, 390 for a VCF with genotype rows
and 200 for one with none), which while rows draw is the whole track, the
records band and its chips' strip inside it; `rowHeight`, the px each row
draws at, `rows.step` or what the track leaves the rows divided between
them, under a records band at `records.height`, or unset at its default up
to its share of the track, which is the display's band wherever the
records in view stack that high; and `warnings`, the samples file's, then
the display's notices on its rows' banding and narrowing, such as a
`rows.kept` naming no sample, and on a `filter` field no variant carries. With
`genotypes.reference.show` off, the default, a
reference call draws no cell, and `rowBackground` is the reference call's
color, standing in for every one; on, `rowBackground` is `''`. With
`genotypes.show` off, and unset on a one-sample VCF, no row draws, so
`rows` and `cells` are empty, the key is the records', and no genotype is
read, so `minorAlleleFrequency` and `missingness` filter nothing, as on a
sites-only VCF. The records sit at their genomic positions whatever
`variantLayout` says. Several regions share the rows and the key, as the
display's regions do: a record crossing regions is listed in each, under
one `key`, with its `annotations` once, under its first listing; every
`variants` and `cells` row names its `region`'s index, and `cells.variant`
indexes the joined `variants`. For a host that draws them itself, such as
R through V8. The adapters must be registered on `pluginManager`
(`registerVariantAdapters`).

```ts
import { variantTables } from '@jbrowse/plugin-variants/tables'

function variantTables(
  pluginManager: PluginManager,
  variantArgs: VariantTablesArgs,
): Promise<{
  rowLegend: { label: string[]; color: string[] }
  rowLegendTitle: string
  bands: { key: string[]; label: string[] }
  rowBackground: string
  height: number
  rowHeight: number
  config: Record<string, unknown>
  warnings: string[]
  legend: { label: string[]; color: string[]; section: string[] }
  legendTitle: string
  ramps: {
    offset: number[]
    color: string[]
    opacity: number[]
    minLabel: string
    maxLabel: string
    id: string
    title: string
  }[]
  cells: {
    variant: number[]
    row: string[]
    genotype: string[]
    dosage: (number | null)[]
    color: string[]
    region: number[]
  }
  rows: {
    name: string[]
    label: string[]
    sample: string[]
    haplotype: number[]
    ploidy: number[]
    band: string[]
    color: string[]
  }
  annotations: {
    [x: string]: number[] | string[] | (string | null)[]
    key: string[]
  }
  annotationFields: { key: string[]; field: string[] }
  info: Record<string, unknown[]>
  infoFields: {
    key: string[]
    number: string[]
    type: string[]
    description: string[]
  }
  variants: {
    start: number[]
    end: number[]
    id: string[]
    name: string[]
    ref: string[]
    alt: string[]
    type: string[]
    color: string[]
    filter: (string | null)[]
    region: number[]
    key: number[]
  }
}>
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/plugins/variants/src/tables.ts)
