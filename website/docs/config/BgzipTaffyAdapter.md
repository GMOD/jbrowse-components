---
id: bgziptaffyadapter
title: BgzipTaffyAdapter
description: "Reads a bgzip-compressed TAF (Taffy) multiple alignment file through its .tai index."
sidebar_label: Adapter -> BgzipTaffyAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `maf` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/maf/src/BgzipTaffyAdapter/configSchema.ts).

Reads a bgzip-compressed TAF (Taffy) multiple alignment file through its
`.tai` index.

## Example usage

The `uri` shorthand auto-resolves the sibling `.tai` index; `tree` names the
Newick tree:

```js
{
  type: 'MafTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BgzipTaffyAdapter',
    uri: 'https://example.com/aln.taf.gz',
  },
}
```

## Related links

- **Track:** [MafTrack](../maftrack)
- **Display:** [LinearMafDisplay](../linearmafdisplay)
- **Display:** [LinearMarkDisplay](../linearmarkdisplay)

## Config slots

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "BgzipTaffyAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri`, `tree` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-tafgzlocation">**tafGzLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/my.taf.gz', locationType: 'UriLocation' }</code> | bgzip taffy file |
| <span id="slot-tailocation">**taiLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/my.taf.gz.tai', locationType: 'UriLocation' }</code> | taffy index |
| <span id="slot-samples">**samples**</span><br>[`frozen`](/docs/config_guides/slot_types#frozen) = <code>[]</code> | string[] or {id:string,label:string,color?:string,assemblyName?:string,assemblyConfigLocation?:UriLocation}[]; assemblyName makes rows for that sample navigable to the genome named by assemblyName, and assemblyConfigLocation gives the location to load that assembly from when the session lacks it. Any other key is an attribute of the species, as { id: 'mm39', clade: 'Glires' }: the arrangement drawer lists it as a column, and rows.color, rows.annotations, rows.subtitle and rows.filter read it |
| <span id="slot-treelocation">**treeLocation**</span><br>[`maybeFileLocation`](/docs/config_guides/slot_types#the-maybe-types) | newick tree naming and ordering the species rows; its leaf names are the sample ids, and any `samples` entries supply labels, colors and attributes matched by id |
| <span id="slot-summaryadapter">**summaryAdapter**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | optional swappable sub-adapter (a BedTabixAdapter over a maf2bed --summary BED, or a BigBedAdapter over UCSC bigMafSummary.bb) used for cheap zoom-out rendering; leave it unset to disable. The zoom-out tier works on the same terms as `BgzipMafAdapter`'s: the `.tai` makes a read cost the span on screen rather than the number of blocks it covers, but cost is span × depth, so a deep alignment stays expensive. Measured against HPRC's published v2.0 TAF index, 464 haplotypes cost about **2 compressed bytes per bp**, flat from 100 kb up — a ninth of the same alignment's MAF, and still 354 MB for chr6 whole. TAF moves the ceiling out by about 10x; it does not remove it |
| <span id="slot-samplestsvlocation">**samplesTsvLocation**</span><br>[`maybeFileLocation`](/docs/config_guides/slot_types#the-maybe-types) | optional samples table: tab-separated, with a required header row whose first cell is not read. The first column is the key, each sample's name as the adapter spells it (a VCF sample, a MultiWiggle subtrack name, a bedGraph value column header, a MAF species id), or on a BED a value of `rows.field`. Every other column is an attribute of that row, which displays group, sort, filter and color rows by, show in the tooltip and draw as `rows.annotations` columns; a blank cell is no value. Reserved columns: `label` names the row; `color` colors it, below `rows.colors` and a `rows.color` by attribute; `sample`, `sampleName`, `HP` and `source` name a row, so `rows.filter` refuses them and a column to filter by needs another name; a VCF's table ignores `sampleName`, `HP` and `sole` with a warning; on a MAF, `assemblyName` names the assembly a species' rows open in, and `assemblyConfigLocation` is ignored, since it goes in `samples`. On VCF, MultiWiggle, bedGraph and MAF the track shows only the samples the table lists, with a warning naming the rest, and a table naming none is an error. On a BED the table adds attributes only, never adding or removing a row. An adapter naming no samples, such as MAF discovering species from the file, takes the table's rows |
| <span id="slot-framesadapter">**framesAdapter**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | optional sub-adapter (typically a BigBedAdapter over a UCSC multiz&lt;N>wayFrames.bb) supplying each species' CDS reading frames for the frames strip, the codon view and the codon conservation band; leave it unset to disable |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `nhLocation` | moved to `treeLocation` |
