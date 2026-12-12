---
id: gwasadapter
title: GWASAdapter
description: "Reads GWAS results from a bgzip-compressed, tabix-indexed BED-like file."
sidebar_label: Adapter -> GWASAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `gwas` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/gwas/src/GWASAdapter/configSchema.ts).

Reads GWAS results from a bgzip-compressed, tabix-indexed BED-like file. The
adapter is a `BedTabixAdapter` whose `scoreColumn` defaults to
`neg_log_pvalue`, so a file loads with a Manhattan plot score and no further
config.

## Example usage

```js
{
  type: 'GWASTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'GWASAdapter',
    uri: 'https://example.com/summary_stats.txt.gz',
  },
}
```

JBrowse infers `GWASAdapter` and `GWASTrack` from `summary_stats.txt.gz`, and `name` defaults to the file name. In a config declaring one assembly, `assemblyNames` comes from there too — see [the shortest track](/docs/config_guides/tracks#the-shortest-track).

```js
{
  trackId: 'my_track',
  uri: 'https://example.com/summary_stats.txt.gz',
  assemblyNames: ['hg38'],
}
```

Reading a raw p-value column instead, transformed to -log10(p) at load:

```js
{
  type: 'GWASTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'GWASAdapter',
    uri: 'https://example.com/summary_stats.txt.gz',
    scoreColumn: 'pval',
    scoreTransform: 'negLog10',
  },
}
```

## Related links

- **Track:** [GWASTrack](../gwastrack)
- **Display:** [LinearManhattanDisplay](../linearmanhattandisplay)
- **Base config:** [BedTabixAdapter](../bedtabixadapter)

## Config slots

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "GWASAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri`, `csi` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-scorecolumn">**scoreColumn**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'neg_log_pvalue'</code> | a file that declares no column by this name, such as a headerless BED, plots its BED `score` column instead |
| <span id="slot-scoretransform">**scoreTransform**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'none'</code> | transform applied to `scoreColumn` to produce the Manhattan -log10(p) value: `none` (column is already -log10, e.g. Pan-UKBB neglog10_pval_*), `negLog10` (column is a raw p-value), `negLog10FromLn` (column is a natural-log p-value, e.g. Pan-UKBB Hail `ln P`), or a `jexl:...` expression of `score` for anything else (e.g. `jexl:-score` for a log10(p) column) — arbitrary but slower than the native modes, so opt-in only. A raw p-value takes `negLog10`, which keeps a p of 0 finite.<br>_callback args:_ `score` |
| <span id="slot-ldadapter">**ldAdapter**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | optional PLINK .ld sub-adapter (PlinkLDAdapter / PlinkLDTabixAdapter) supplying each SNP's r² to an index SNP, which a fetch joins as the `r2` and `ld_role` fields while the Manhattan display's plot names one, and a column of the file under either name is then dropped; leave it unset to disable |
| <span class="slot-group">Inherited from [BedTabixAdapter](../bedtabixadapter)</span> | <span class="slot-group-count">6 slots</span> |
| <span id="slot-bedgzlocation">**bedGzLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/my.bed.gz', locationType: 'UriLocation' }</code> | location of the bgzip-compressed BED, sorted by position. Must be bgzip rather than plain gzip, which tabix cannot index. |
| <span id="slot-index">**index**</span><br>[TabixIndex](../tabixindex) | The tabix index location and its kind. The `uri` shorthand derives both, so a config using it states neither. |
| <span id="slot-columnnames">**columnNames**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | List of column names. A column named like a standard BED column is parsed as that column's type (chromStart numeric, blockSizes a numeric list); any other column is text |
| <span id="slot-autosql">**autoSql**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | The autoSql definition for the data fields in the file |
| <span id="slot-disablegeneheuristic">**disableGeneHeuristic**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | Disable the heuristic that auto-detects BED12 features as gene/transcript structures. Useful for files that have BED12-like structure but are not genes (e.g. tandem duplications) |
| <span id="slot-samplestsvlocation">**samplesTsvLocation**</span><br>[`maybeFileLocation`](/docs/config_guides/slot_types#the-maybe-types) | optional tab-separated table of per-sample metadata. It needs a header row, whose first cell is not read, and its first column is the sample name exactly as the adapter spells it: a VCF sample, a MultiWiggle subtrack's name, a bedGraph value column's header name, a MAF species id, or a value of the field a mark display over a BED draws its rows on (`rows: 'sample'`). Every other column (`population`, `tissue`, ...) becomes an attribute of that sample, which the variant and wiggle displays, and a mark display over a MultiWiggle or a BED, group, sort, color and tooltip rows by and draw as `rows.annotations` columns, and a blank cell is no value; `label` and `color` name and color the row. A VCF's table ignores a `sampleName`, `HP` or `sole` column, with a warning, since the variant display writes those fields on its haplotype rows. A MAF adapter reads only the `label`, `color` and `assemblyName` columns onto its species rows, over its `samples` entries. The table also narrows the adapter's samples to the ones it lists, with a warning naming the rest, and a table naming none of them is an error. On a BED it narrows nothing and adds no row: the features name the rows, and a row the table leaves out has no attributes. An adapter that names no samples (a MAF track discovering its species from the file) takes the table's rows as its samples |
