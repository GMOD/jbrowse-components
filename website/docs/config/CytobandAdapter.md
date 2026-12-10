---
id: cytobandadapter
title: CytobandAdapter
description: "Reads an assembly's cytoband file, which the linear genome view draws as ideogram banding in its overview bar."
sidebar_label: Adapter -> CytobandAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/data_adapters/CytobandAdapter/configSchema.ts).

Reads an assembly's cytoband file, which the linear genome view draws as
ideogram banding in its overview bar. The view menu's "Show → Open cytoband
track" opens the same file as a feature track colored by stain.

## Example usage

Goes on an ASSEMBLY, under `cytobands`. It draws the ideogram banding in the
linear genome view's overview bar:

```js
{
  name: 'hg38',
  sequence: {
    type: 'ReferenceSequenceTrack',
    trackId: 'hg38-ReferenceSequenceTrack',
    adapter: {
      type: 'BgzipFastaAdapter',
      uri: 'https://example.com/hg38.fa.gz',
    },
  },
  cytobands: {
    adapter: {
      type: 'CytobandAdapter',
      uri: 'https://example.com/hg38.cytoBand.txt.gz',
    },
  },
}
```

## Config slots

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "CytobandAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-cytobandlocation">**cytobandLocation**</span><br>[`maybeFileLocation`](/docs/config_guides/slot_types#the-maybe-types) | location of a UCSC-style `cytoBand.txt` (`chrom start end name gieStain`), which draws the ideogram banding in the view's overview bar. May be gzipped. Configured on an assembly. |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `cytobandsLocation` | moved into a current slot |
