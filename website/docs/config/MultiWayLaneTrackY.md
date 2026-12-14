---
id: multiwaylanetracky
title: MultiWayLaneTrackY
description: "A lane track's value scale, the members of the mark display's encoding.y.scale (YScale) a strip honors."
sidebar_label: Display setting -> MultiWayLaneTrackY
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/laneTrackYConfigSchema.ts).

A lane track's value scale, the members of the mark display's
`encoding.y.scale` ([YScale](../yscale)) a strip honors. A strip draws no
axis, grid or rules, and its scale is shared by the entry's own lanes, so
it takes no `share`; each is additive later.

## Example usage

```js
{ scale: { type: 'log', domainMin: 1 } }
```

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-scale">**scale**</span><br>[MultiWayLaneTrackScale sub-schema](#slot-scaletype) | The scale every lane's strip draws through. |
| <span id="slot-scaletype">**scale.type**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('linear', 'log', 'symlog') = <code>'linear'</code> | `linear`, `log` or `symlog`, as the mark display's. |
| <span id="slot-scaledomainmin">**scale.domainMin**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | The scale's pinned bottom; unset autoscales it over every lane. |
| <span id="slot-scaledomainmax">**scale.domainMax**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | The scale's pinned top; unset autoscales it over every lane. |
| <span id="slot-scalezero">**scale.zero**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | Whether an autoscaled linear or symlog scale reaches 0, on by default since a strip draws no axis to show a cut-off bar. |
| <span id="slot-scalefencequantile">**scale.fenceQuantile**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>0.99</code> | The fence for an unpinned end's outliers, as the mark display's; 0.99 by default, so one lane's spike leaves the others legible. |
| <span id="slot-scaleconstant">**scale.constant**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>0</code> | Width of symlog's linear region around zero; `0` derives it from the domain.<br>_advanced_ |
