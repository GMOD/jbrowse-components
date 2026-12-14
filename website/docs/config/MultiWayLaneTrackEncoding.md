---
id: multiwaylanetrackencoding
title: MultiWayLaneTrackEncoding
description: "A lane track's encoding: y, the value axis every lane's strip draws its marks through, spelled as the mark display's encoding.y."
sidebar_label: Display setting -> MultiWayLaneTrackEncoding
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/laneTrackEncodingConfigSchema.ts).

A lane track's `encoding`: `y`, the value axis every lane's strip draws its
marks through, spelled as the mark display's `encoding.y`. Its scale starts
at a 0.99 fence, so one lane's spike leaves the others legible, and reaches
0, since a strip draws no axis to show a cut-off bar. A strip draws no axis
title, grid or rules, and its scale is shared by its own lanes rather than
other tracks, so each of those, and `scale.share`, is said in the band's
title rather than honored.

## Example usage

```js
{ encoding: { y: { scale: { domainMin: 0, domainMax: 1 } } } }
```

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-y">**y**</span><br>[YChannel](../ychannel) | The value axis every lane's strip shares, a [YChannel](../ychannel): its `scale` is read. |
