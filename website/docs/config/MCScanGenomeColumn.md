---
id: mcscangenomecolumn
title: MCScanGenomeColumn
description: "One entry of an MCScanBlocksAdapter's genomeColumns: the genome a column of the .blocks table holds, and the BED that places that column's gene ids."
sidebar_label: Adapter -> MCScanGenomeColumn
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `comparative-adapters` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/comparative-adapters/src/MCScanBlocksAdapter/genomeColumnConfigSchema.ts).

One entry of an MCScanBlocksAdapter's `genomeColumns`: the genome a column
of the `.blocks` table holds, and the BED that places that column's gene
ids.

## Example usage

```js
{ assemblyName: 'grape', bedLocation: 'grape.bed' }
```

## Config slots

`MCScanGenomeColumn` has no `uri` [shorthand](/docs/config_guides/file_types#the-uri-shorthand) — give it the location slots below. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-assemblyname">**assemblyName**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | the assembly whose gene ids this column of the table holds |
| <span id="slot-bedlocation">**bedLocation**</span><br>[`maybeFileLocation`](/docs/config_guides/slot_types#the-maybe-types) | the BED placing this column's gene ids, matched against its column 4, as a path or a fileLocation |
