---
id: gccontenttrack
title: GCContentTrack
description: "GC content, or GC skew, of the assembly's sequence, computed as the view moves by a GCContentAdapter and drawn by the wiggle display."
sidebar_label: Track -> GCContentTrack
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `gccontent` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/gccontent/src/GCContentTrack/configSchema.ts).

GC content, or GC skew, of the assembly's sequence, computed as the view
moves by a `GCContentAdapter` and drawn by the wiggle display. The adapter
holds the op, the window and the step; the track menu's GC parameters
write them there. The reference sequence track's menu has "Add GC
content track", which makes one.

## Example usage

```js
{
  type: 'GCContentTrack',
  trackId: 'gc',
  name: 'GC content',
  assemblyNames: ['hg38'],
  adapter: { type: 'GCContentAdapter' },
}
```

GC skew over a small, overlapping sliding window for a smoother signal
(a `step` under the `window` overlaps the windows):

```js
{
  type: 'GCContentTrack',
  trackId: 'gc_skew',
  name: 'GC skew',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'GCContentAdapter',
    op: 'skew',
    window: 50,
    step: 10,
  },
}
```

Cumulative GC skew as a line in one color, since where the count crosses 0
marks nothing:

```js
{
  type: 'GCContentTrack',
  trackId: 'gc_cumulative_skew',
  name: 'Cumulative GC skew',
  assemblyNames: ['hpylori'],
  adapter: { type: 'GCContentAdapter', op: 'cumulativeSkew' },
  displays: [
    {
      type: 'LinearWiggleDisplay',
      mark: { type: 'line', interpolate: 'linear' },
      encoding: { color: { value: '#0068d1' } },
    },
  ],
}
```

## Related links

- **Display:** [LinearWiggleDisplay](../linearwiggledisplay) ([state model](../../models/linearwiggledisplay))
- **Adapter:** [GCContentAdapter](../gccontentadapter)
- **Base config:** [BaseTrack](../basetrack)

## Config slots

Track slots are top-level fields of the track config, alongside `trackId` and `name`. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-displays">**displays**</span><br>[list of display configs](/docs/config#display) | As on [every track](../basetrack#slot-displays), except that a `LinearWiggleDisplay` entry defaults to `mark.extent: 'none'`. |
| <span class="slot-group">Inherited from [BaseTrack](../basetrack)</span> | <span class="slot-group-count">13 slots</span> |
| <span id="slot-name">**name**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | descriptive name of the track, falls back to the trackId when unset |
| <span id="slot-aliases">**aliases**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | Ids this track went by before, e.g. `["genes"]` after renaming the track `genes` to `genes_v2`. A saved session, share link, URL `tracks=` entry or text-search index naming an old id opens this track. An alias must not be another track's trackId, nor be claimed by two tracks.<br>_advanced_ |
| <span id="slot-assemblynames">**assemblyNames**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>['assemblyName']</code> | name of the assembly (or assemblies) track belongs to |
| <span id="slot-description">**description**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | a description of the track |
| <span id="slot-category">**category**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | the category and sub-categories of a track |
| <span id="slot-metadata">**metadata**</span><br>[`frozen`](/docs/config_guides/slot_types#frozen) = <code>{}</code> | anything to add about this track |
| <span id="slot-adapter">**adapter**</span><br>[adapter config](/docs/config#adapter) | The source of this track's data. Its `type` names the adapter for the file format (`BamAdapter`, `Gff3TabixAdapter`, ...) and the rest of the object is that adapter's own slots — see the adapter pages for each. Most adapters also accept a `uri` shorthand in place of writing their location slots out. |
| <span id="slot-textsearchattributes">**textSearch.attributes**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>['Name', 'ID', 'symbol', 'gene', 'locus_tag']</code> | list of which feature attributes to index for text searching<br>_advanced_ |
| <span id="slot-textsearchexcludetypes">**textSearch.excludeTypes**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>['CDS', 'exon']</code> | list of feature types to exclude in text search index<br>_advanced_ |
| <span id="slot-textsearchincludetypes">**textSearch.includeTypes**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | The only feature types to index, dropping every other type in the file. Empty (the default) means no allow list, i.e. index everything `excludeTypes` does not name.<br><br>Use this instead of the exclude list when the file draws from a vocabulary you do not control. An NCBI RefSeq GFF3 uses 115 feature types, 80 of them leaf records with nothing to search for — a `match` is labelled with a bare UUID, a `cDNA_match` with an MD5, every `biological_region` with the literal string "biological region" — so a deny list leaks whichever type is added next, while the allow list (gene, pseudogene, and the transcript types) does not grow. Both may be set: this one admits, the exclude list then narrows.<br><br>GFF3 only; the GTF and VCF indexers do not filter by type.<br>_advanced_ |
| <span id="slot-textsearchadapter">**textSearch.adapter**</span><br>[text search adapter config](/docs/config#adapter) | a per-track name search index, normally a `TrixTextSearchAdapter` over what `jbrowse text-index --tracks` built; `'genes.ix'` is enough, searching this track's assemblies. Without one, this track's features are only findable through an assembly-wide search adapter. |
| <span id="slot-formatdetails">**formatDetails**</span><br>[FormatDetails](../formatdetails) | jexl callbacks that add, rewrite or hide fields in this track's feature-details panel. The same schema exists session-wide as `configuration.formatDetails`. |
| <span id="slot-formatabout">**formatAbout**</span><br>[FormatAbout](../formatabout) | jexl callbacks that add, rewrite or hide fields in this track's About dialog. The same schema exists session-wide as `configuration.formatAbout`. |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `rpcDriverName` | ignored |
| `textSearching` | moved to `textSearch` |
| `textSearchAdapter` | moved to `textSearch.adapter` |
| `textSearchIndexingAttributes` | moved to `textSearch.attributes` |
