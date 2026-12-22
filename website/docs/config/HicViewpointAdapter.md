---
id: hicviewpointadapter
title: HicViewpointAdapter
description: "Reads one locus's row of a .hic matrix as a signal, a virtual 4C: each bin's score is its contacts with the viewpoint. A MultiQuantitativeTrack of two puts two conditions on one axis."
sidebar_label: Adapter -> HicViewpointAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `hic` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/hic/src/HicViewpointAdapter/configSchema.ts).

Reads one locus's row of a `.hic` matrix as a signal, a virtual 4C: each
bin's score is its contacts with the `viewpoint`. A `MultiQuantitativeTrack`
of two puts two conditions on one axis.

## Example usage

The contacts of the _MYC_ promoter, in 10 kb bins:

```js
{
  type: 'QuantitativeTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'HicViewpointAdapter',
    uri: 'https://example.com/map.hic',
    viewpoint: 'chr8:127,730,001-127,740,000',
    binSize: 10000,
  },
}
```

## Related links

- **Track:** [QuantitativeTrack](../quantitativetrack)
- **Display:** [LinearMarkDisplay](../linearmarkdisplay)
- **Display:** [LinearWiggleDisplay](../linearwiggledisplay)

## Config slots

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "HicViewpointAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-hiclocation">**hicLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/my.hic', locationType: 'UriLocation' }</code> | location of the `.hic` contact matrix, the one a `HicTrack` draws |
| <span id="slot-viewpoint">**viewpoint**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | the locus whose contacts are read, such as `chr8:127,730,001-127,740,000`, with the chromosome spelled as the file spells it (`8` in many). Every bin it touches counts whole, and several add up. A normalization that masks the locus leaves the track empty |
| <span id="slot-normalization">**normalization**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'KR'</code> | the matrix normalization (KR, SCALE, VC, VC_SQRT, NONE). One the file lacks falls back to one it has, and a chromosome it did not balance to raw counts; each feature's `normalization` says which it got |
| <span id="slot-binsize">**binSize**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | one of the file's binsizes, in bp. Unset follows the zoom, and a wider bin holds more contacts, so set it to compare two files or to pin the y axis |
| <span id="slot-unit">**unit**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('contacts', 'contactsPerBillion') = <code>'contacts'</code> | `contacts`, the matrix's counts, or `contactsPerBillion`, those scaled to a library of a billion contacts, so two files sequenced to different depths share an axis |
