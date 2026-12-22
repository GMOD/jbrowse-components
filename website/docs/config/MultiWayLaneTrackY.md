---
id: multiwaylanetracky
title: MultiWayLaneTrackY
description: "A lane track's value axis, which a strip draws no guide for: only its scale, the mark display's YScale without share, since the entry's own lanes are what it is shared by."
sidebar_label: Display setting -> MultiWayLaneTrackY
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/laneTrackYConfigSchema.ts).

A lane track's value axis, which a strip draws no guide for: only its
`scale`, the mark display's [YScale](../yscale) without `share`, since the
entry's own lanes are what it is shared by. An axis, a grid or rules are
additive later.

## Example usage

```js
{ scale: { type: 'log', domainMin: 1 } }
```

## Related links

- **Used by:** [MultiWaySyntenyDisplay](../multiwaysyntenydisplay), as `laneTracks.encoding.y`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-scale">**scale**</span><br>[YScale](../yscale) | The scale every lane's strip draws through, a [YScale](../yscale) with no `share`, starting at a 0.99 fence. |
