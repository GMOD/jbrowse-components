---
id: bgzipmafadapter
title: BgzipMafAdapter
description: "A bgzip-compressed MAF with a Taffy .tai index — the form whole-genome multiple alignments are actually distributed in."
sidebar_label: Adapter -> BgzipMafAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `maf` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/maf/src/BgzipMafAdapter/configSchema.ts).

A bgzip-compressed MAF with a Taffy `.tai` index — the form whole-genome
multiple alignments are actually distributed in. HPRC release 2 publishes
`hprc-v2.1-mc-grch38.full.maf.gz` (53 GB, 464 haplotypes) with a sibling
`.tai`, and Cactus/taffy write the pair for any HAL export. The index gives
random access, so a locus is a small ranged read rather than a download: a
10 kb query against HPRC's own index resolves to about 924 KB.

Use `BgzipTaffyAdapter` for TAF (taffy's own, more compact format),
`MafTabixAdapter` for a `maf2bed` BED, and `BigMafAdapter` for bigMaf.

## Example usage

The `uri` shorthand auto-resolves the sibling `.tai` index; `nhUri` names the
Newick tree:

```js
{
  type: 'MafTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BgzipMafAdapter',
    uri: 'https://example.com/aln.maf.gz',
  },
}
```

## Related links

- **Track:** [MafTrack](../maftrack)
- **Display:** [LinearMafDisplay](../linearmafdisplay)
- **Display:** [LinearMarkDisplay](../linearmarkdisplay)

## Config slots

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "BgzipMafAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri`, `nhUri` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-mafgzlocation">**mafGzLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/my.maf.gz', locationType: 'UriLocation' }</code> | bgzip-compressed MAF file |
| <span id="slot-tailocation">**taiLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/my.maf.gz.tai', locationType: 'UriLocation' }</code> | The Taffy index. The same `.tai` format `BgzipTaffyAdapter` reads — it describes bgzf virtual offsets against reference coordinates and does not care which text format sits inside — so `taffy index` produces it for a MAF as readily as for a TAF. |
| <span id="slot-samples">**samples**</span><br>[`frozen`](/docs/config_guides/slot_types#frozen) = <code>[]</code> | string[] or {id:string,label:string,color?:string,assemblyName?:string,assemblyConfigLocation?:UriLocation}[]; assemblyName makes rows for that sample navigable to the genome named by assemblyName, and assemblyConfigLocation gives the location to load that assembly from when the session lacks it |
| <span id="slot-nhlocation">**nhLocation**</span><br>[`maybeFileLocation`](/docs/config_guides/slot_types#the-maybe-types) | newick tree naming and ordering the species rows; its leaf names are the sample ids, and any `samples` entries supply label/color overrides matched by id |
| <span id="slot-summaryadapter">**summaryAdapter**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | optional swappable sub-adapter (a BedTabixAdapter over a maf2bed --summary BED, or a BigBedAdapter over UCSC bigMafSummary.bb) used for cheap zoom-out rendering; leave it unset to disable. The `.tai` makes a read cost the span on screen rather than the blocks that span touches, but span is only half of the cost. Cost is span × depth, and measured against HPRC's v2.1 index the constant is about **19 compressed bytes per bp** at 464 haplotypes, flat from 100 kb up: 1 Mb is a 19 MB read and chr1 whole is 4.4 GB. So a deep alignment still runs out, just linearly instead of by block |
| <span id="slot-samplestsvlocation">**samplesTsvLocation**</span><br>[`maybeFileLocation`](/docs/config_guides/slot_types#the-maybe-types) | optional tab-separated table of per-sample metadata. It needs a header row, whose first cell is not read, and its first column is the sample name exactly as the adapter spells it: a VCF sample, a MultiWiggle subtrack's name, a bedGraph value column's header name, a MAF species id, or a value of the field a mark display over a BED draws its rows on (`rows: 'sample'`). Every other column (`population`, `tissue`, ...) becomes an attribute of that sample, which the variant and wiggle displays, and a mark display over a MultiWiggle or a BED, group, sort, color and tooltip rows by and draw as `rows.annotations` columns, and a blank cell is no value; `label` and `color` name and color the row. A VCF's table ignores a `sampleName`, `HP` or `sole` column, with a warning, since the variant display writes those fields on its haplotype rows. A MAF adapter reads only the `label`, `color` and `assemblyName` columns onto its species rows, over its `samples` entries. The table also narrows the adapter's samples to the ones it lists, with a warning naming the rest, and a table naming none of them is an error. On a BED it narrows nothing and adds no row: the features name the rows, and a row the table leaves out has no attributes. An adapter that names no samples (a MAF track discovering its species from the file) takes the table's rows as its samples |
| <span id="slot-framesadapter">**framesAdapter**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | optional sub-adapter (typically a BigBedAdapter over a UCSC multiz&lt;N>wayFrames.bb) supplying each species' CDS reading frames for the frames strip, the codon view and the codon conservation band; leave it unset to disable |
