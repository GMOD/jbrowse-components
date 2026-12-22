---
id: lanerowaxis
title: LaneRowAxis
description: "rows.axis on the multi-way synteny display: whether and how the tree rows.tree holds draws left of the lanes. A lane's name draws on the lane, by labels.lanes."
sidebar_label: Display setting -> LaneRowAxis
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/laneRowAxisConfigSchema.ts).

`rows.axis` on the multi-way synteny display: whether and how the tree
`rows.tree` holds draws left of the lanes. A lane's name draws on the lane,
by `labels.lanes`.

## Example usage

```js
{ type: 'MultiWaySyntenyDisplay', rows: { axis: { width: 140 } } }
```

## Related links

- **Used by:** [MultiWaySyntenyDisplay](../multiwaysyntenydisplay), as `rows.axis`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-tree">**tree**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | Whether the tree draws. The lanes stack down it either way. |
| <span id="slot-branchlength">**branchLength**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | place the tree’s nodes by branch length, where the newick has lengths, rather than evenly by topology |
| <span id="slot-width">**width**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>80</code> | A drag on the tree's right edge writes this. |
