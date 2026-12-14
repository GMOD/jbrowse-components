---
id: trixtextsearchadapter
title: TrixTextSearchAdapter
description: "Looks up search-box terms in a Trix index (.ix and .ixx) built by jbrowse text-index."
sidebar_label: Adapter -> TrixTextSearchAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `trix` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/trix/src/TrixTextSearchAdapter/configSchema.ts).

Looks up search-box terms in a Trix index (`.ix` and `.ixx`) built by
`jbrowse text-index`.

## Example usage

`jbrowse text-index` writes this entry into `aggregateTextSearchAdapters` for
you. The `uri` shorthand points at the `.ix` and the sibling `.ixx` is derived
from it, so the pair only needs spelling out when they are named against
convention. Written by hand, the string `'trix/hg38.ix'` is the whole entry,
the same as `{ uri: 'trix/hg38.ix' }`: a `.ix` implies this type, and
`assemblyNames` defaults to the track's own for a per-track index or to the
config's one assembly.

```js
{
  type: 'TrixTextSearchAdapter',
  uri: 'trix/hg38.ix',
  assemblyNames: ['hg38'],
}
```

## Config slots

`TrixTextSearchAdapter` has no `uri` [shorthand](/docs/config_guides/file_types#the-uri-shorthand) — give it the location slots below. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-ixlocation">**ixLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: 'out.ix', locationType: 'UriLocation' }</code> | location of the Trix `.ix` index written by `jbrowse text-index`: the sorted term-to-feature table the search box reads. |
| <span id="slot-ixxlocation">**ixxLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: 'out.ixx', locationType: 'UriLocation' }</code> | location of the `.ixx` prefix index, which records where in the `.ix` each prefix begins, so a lookup takes a couple of range requests instead of a download of the whole index. |
| <span id="slot-assemblynames">**assemblyNames**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | List of assemblies covered by text search adapter |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `ixFilePath` | moved into a current slot |
| `ixxFilePath` | moved into a current slot |
| `textSearchAdapterId` | ignored |
| `metaFilePath` | ignored |
| `tracks` | ignored |
