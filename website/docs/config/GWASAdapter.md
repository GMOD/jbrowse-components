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
| <span id="slot-scorecolumn">**scoreColumn**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'neg_log_pvalue'</code> | a headerless BED, which declares no column by the default name, plots its BED `score` column instead. A column no header names goes by its number, counted from 0: `field6` is the seventh |
| <span id="slot-scoretransform">**scoreTransform**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'none'</code> | transform applied to `scoreColumn` to produce the Manhattan -log10(p) value: `none` (column is already -log10, e.g. Pan-UKBB neglog10_pval_*), `negLog10` (column is a raw p-value), `negLog10FromLn` (column is a natural-log p-value, e.g. Pan-UKBB Hail `ln P`), or a `jexl:...` expression of `score` for anything else (e.g. `jexl:-score` for a log10(p) column) — arbitrary but slower than the native modes, so opt-in only. A raw p-value takes `negLog10`, which keeps a p of 0 finite.<br>_callback args:_ `score` |
| <span id="slot-ldadapter">**ldAdapter**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | optional PLINK .ld sub-adapter (PlinkLDAdapter / PlinkLDTabixAdapter) supplying each SNP's r² to an index SNP, which a fetch joins as the `r2` and `ld_role` fields while the Manhattan display's plot names one, and a column of the file under either name is then dropped; leave it unset to disable |
| <span class="slot-group">Inherited from [BedTabixAdapter](../bedtabixadapter)</span> | <span class="slot-group-count">6 slots</span> |
| <span id="slot-bedgzlocation">**bedGzLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/my.bed.gz', locationType: 'UriLocation' }</code> | location of the bgzip-compressed BED, sorted by position. Must be bgzip rather than plain gzip, which tabix cannot index. |
| <span id="slot-index">**index**</span><br>[TabixIndex](../tabixindex) | The tabix index location and its kind. The `uri` shorthand derives both, so a config using it states neither. |
| <span id="slot-columnnames">**columnNames**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | List of column names. A column named like a standard BED column is parsed as that column's type (chromStart numeric, blockSizes a numeric list); any other column is text |
| <span id="slot-autosql">**autoSql**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | The autoSql definition for the data fields in the file |
| <span id="slot-geneheuristic">**geneHeuristic**</span><br>[BedGeneHeuristic](../bedgeneheuristic) | whether a BED12 line whose blocks look like exons is drawn as a gene, see BedGeneHeuristic |
| <span id="slot-samplestsvlocation">**samplesTsvLocation**</span><br>[`maybeFileLocation`](/docs/config_guides/slot_types#the-maybe-types) | optional samples table: tab-separated, with a required header row whose first cell is not read. The first column is the key, each sample's name as the adapter spells it (a VCF sample, a MultiWiggle subtrack name, a bedGraph value column header, a MAF species id), or on a BED a value of `rows.field`. Every other column is an attribute of that row, which displays group, sort, filter and color rows by, show in the tooltip and draw as `rows.annotations` columns; a blank cell is no value. Reserved columns: `label` names the row; `color` colors it, below `rows.colors` and a `rows.color` by attribute; `sample`, `sampleName`, `HP` and `source` name a row, so `rows.filter` refuses them and a column to filter by needs another name; a VCF's table ignores `sampleName`, `HP` and `sole` with a warning; on a MAF, `assemblyName` names the assembly a species' rows open in, and `assemblyConfigLocation` is ignored, since it goes in `samples`. On VCF, MultiWiggle, bedGraph and MAF the track shows only the samples the table lists, with a warning naming the rest, and a table naming none is an error. On a BED the table adds attributes only, never adding or removing a row. An adapter naming no samples, such as MAF discovering species from the file, takes the table's rows |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `disableGeneHeuristic` | moved to a current slot |
