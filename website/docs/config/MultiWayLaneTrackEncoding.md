---
id: multiwaylanetrackencoding
title: MultiWayLaneTrackEncoding
description: "A lane track's encoding: y.scale, the value scale every lane's strip draws its marks through, spelled as the mark display's encoding.y.scale."
sidebar_label: Display setting -> MultiWayLaneTrackEncoding
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/laneTrackEncodingConfigSchema.ts).

A lane track's `encoding`: `y.scale`, the value scale every lane's strip
draws its marks through, spelled as the mark display's `encoding.y.scale`.
It starts at a 0.99 fence, so one lane's spike leaves the others legible,
and reaches 0, since a strip draws no axis to show a cut-off bar.

## Example usage

```js
{ encoding: { y: { scale: { domainMin: 0, domainMax: 1 } } } }
```

## Related links

- **Used by:** [MultiWaySyntenyDisplay](../multiwaysyntenydisplay), as `laneTracks.encoding`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-y">**y**</span><br>[MultiWayLaneTrackY](../multiwaylanetracky) | The value axis every lane's strip shares, a [MultiWayLaneTrackY](../multiwaylanetracky). |
