---
id: bedadapter
title: BedAdapter
description: "Reads plain-text BED files. The adapter loads the whole file into memory, so use BedTabixAdapter for large files."
sidebar_label: Adapter -> BedAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `bed` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/bed/src/BedAdapter/configSchema.ts).

Reads plain-text BED files. The adapter loads the whole file into memory, so
use `BedTabixAdapter` for large files.

## Example usage

```js
{
  type: 'FeatureTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BedAdapter',
    uri: 'https://example.com/features.bed',
  },
}
```

JBrowse infers `BedAdapter` and `FeatureTrack` from `features.bed`, and `name` defaults to the file name. In a config declaring one assembly, `assemblyNames` comes from there too — see [the shortest track](/docs/config_guides/tracks#the-shortest-track).

```js
{
  trackId: 'my_track',
  uri: 'https://example.com/features.bed',
  assemblyNames: ['hg38'],
}
```

:::caution Gotcha

Named BED columns past `name`/`score`/`strand` (`itemRgb`, `thickStart`, ...) are only guaranteed for BED12 or a track with an `autoSql`/`columnNames`. For a BED7-BED11 file JBrowse cannot know what the extra columns mean, so it exposes them generically as `field6`, `field7`, ... and `feature.itemRgb` reads as `undefined` in a jexl callback. Set `columnNames` to refer to them by name. A `.narrowPeak` or `.broadPeak` file needs neither: its columns are read as `signalValue`, `pValue`, `qValue` and `peak`, the summit's offset from the start.

:::

## Related links

- **Track:** [FeatureTrack](../featuretrack)
- **Display:** [LinearBasicDisplay](../linearbasicdisplay)
- **Display:** [LinearManhattanDisplay](../linearmanhattandisplay)
- **Display:** [LinearMarkDisplay](../linearmarkdisplay)
- **Display:** [LinearMultiRowFeatureDisplay](../linearmultirowfeaturedisplay)
- **Display:** [LinearScoreDisplay](../linearscoredisplay)
- **Display:** [LinearWiggleDisplay](../linearwiggledisplay)

## Config slots

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "BedAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-bedlocation">**bedLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/my.bed.gz', locationType: 'UriLocation' }</code> | path to bed file, also allows gzipped bed |
| <span id="slot-columnnames">**columnNames**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | List of column names. A column named like a standard BED column is parsed as that column's type (chromStart numeric, blockSizes a numeric list); any other column is text |
| <span id="slot-scorecolumn">**scoreColumn**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | The column to use as a "score" attribute |
| <span id="slot-autosql">**autoSql**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | The autoSql definition for the data fields in the file |
| <span id="slot-refnamecolumn">**refNameColumn**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>0</code> | The 0-based number of the column holding the "refName" attribute |
| <span id="slot-startcolumn">**startColumn**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>1</code> | The 0-based number of the column holding the "start" attribute |
| <span id="slot-endcolumn">**endColumn**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>2</code> | The 0-based number of the column holding the "end" attribute. Set it to startColumn for a file with one position column (a GWAS or plink table), which is then read as 1-based |
| <span id="slot-disablegeneheuristic">**disableGeneHeuristic**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | Disable the heuristic that auto-detects BED12 features as gene/transcript structures. Useful for files that have BED12-like structure but are not genes (e.g. tandem duplications) |
| <span id="slot-samplestsvlocation">**samplesTsvLocation**</span><br>[`maybeFileLocation`](/docs/config_guides/slot_types#the-maybe-types) | optional samples table: tab-separated, with a required header row whose first cell is not read. The first column is the key, each sample's name as the adapter spells it (a VCF sample, a MultiWiggle subtrack name, a bedGraph value column header, a MAF species id), or on a BED a value of `rows.field`. Every other column is an attribute of that row, which displays group, sort, filter and color rows by, show in the tooltip and draw as `rows.annotations` columns; a blank cell is no value. Reserved columns: `label` names the row; `color` colors it, below `rows.colors` and a `rows.color` by attribute; `sample`, `sampleName`, `HP` and `source` name a row, so `rows.filter` refuses them and a column to filter by needs another name; a VCF's table ignores `sampleName`, `HP` and `sole` with a warning; on a MAF, `assemblyName` names the assembly a species' rows open in, and `assemblyConfigLocation` is ignored, since it goes in `samples`. On VCF, MultiWiggle, bedGraph and MAF the track shows only the samples the table lists, with a warning naming the rest, and a table naming none is an error. On a BED the table adds attributes only, never adding or removing a row. An adapter naming no samples, such as MAF discovering species from the file, takes the table's rows |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `colRef` | moved to `refNameColumn` |
| `colStart` | moved to `startColumn` |
| `colEnd` | moved to `endColumn` |
