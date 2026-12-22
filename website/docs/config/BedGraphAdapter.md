---
id: bedgraphadapter
title: BedGraphAdapter
description: "Reads plain-text bedGraph signal files. The adapter loads the whole file into memory, so use BedGraphTabixAdapter for large files."
sidebar_label: Adapter -> BedGraphAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `bed` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/bed/src/BedGraphAdapter/configSchema.ts).

Reads plain-text bedGraph signal files. The adapter loads the whole file into
memory, so use `BedGraphTabixAdapter` for large files.

Several signals in one file are a `MultiQuantitativeTrack`'s subtracks:
one value column each, named by the header, or a `source` column naming each
row's, which is the form Save track data writes.

## Example usage

```js
{
  type: 'QuantitativeTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BedGraphAdapter',
    uri: 'https://example.com/signal.bedGraph',
  },
}
```

JBrowse infers `BedGraphAdapter` and `QuantitativeTrack` from `signal.bedGraph`, and `name` defaults to the file name. In a config declaring one assembly, `assemblyNames` comes from there too — see [the shortest track](/docs/config_guides/tracks#the-shortest-track).

```js
{
  trackId: 'my_track',
  uri: 'https://example.com/signal.bedGraph',
  assemblyNames: ['hg38'],
}
```

## Related links

- **Track:** [QuantitativeTrack](../quantitativetrack)
- **Display:** [LinearMarkDisplay](../linearmarkdisplay)
- **Display:** [LinearWiggleDisplay](../linearwiggledisplay)

## Config slots

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "BedGraphAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-bedgraphlocation">**bedGraphLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/my.bedgraph', locationType: 'UriLocation' }</code> | location of the plain-text bedGraph (`chrom start end value`, one line per interval). May be gzipped. |
| <span id="slot-columnnames">**columnNames**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | List of column names |
| <span id="slot-samplestsvlocation">**samplesTsvLocation**</span><br>[`maybeFileLocation`](/docs/config_guides/slot_types#the-maybe-types) | optional samples table: tab-separated, with a required header row whose first cell is not read. The first column is the key, each sample's name as the adapter spells it (a VCF sample, a MultiWiggle subtrack name, a bedGraph value column header, a MAF species id), or on a BED a value of `rows.field`. Every other column is an attribute of that row, which displays group, sort, filter and color rows by, show in the tooltip and draw as `rows.annotations` columns; a blank cell is no value. Reserved columns: `label` names the row; `color` colors it, below `rows.colors` and a `rows.color` by attribute; `sample`, `sampleName`, `HP` and `source` name a row, so `rows.filter` refuses them and a column to filter by needs another name; a VCF's table ignores `sampleName`, `HP` and `sole` with a warning; on a MAF, `assemblyName` names the assembly a species' rows open in, and `assemblyConfigLocation` is ignored, since it goes in `samples`. On VCF, MultiWiggle, bedGraph and MAF the track shows only the samples the table lists, with a warning naming the rest, and a table naming none is an error. On a BED the table adds attributes only, never adding or removing a row. An adapter naming no samples, such as MAF discovering species from the file, takes the table's rows |
