---
id: junctionlabels
title: JunctionLabels
description: "The junctions band's labels layer, the track menu's Show aggregate arc counts: each junction's supporting-read count, drawn at its arc's apex."
sidebar_label: Display setting -> JunctionLabels
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `alignments` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/alignments/src/LinearAlignmentsDisplay/junctionLabelsConfigSchema.ts).

The junctions band's `labels` layer, the track menu's Show aggregate arc
counts: each junction's supporting-read count, drawn at its arc's apex.
Counts that would print over or within 4.5 px of one another, such as those
of two arcs leaving one breakpoint, are set side by side in the order their
arcs run, the count pushed aside and the one it was pushed off each
underlined in its arc's color. A count that would stand far from its arc is
left out, and of arcs of one color and class whose apexes and spans lie
within 2 px of each other on screen, only the heaviest's count shows.

## Example usage

```js
{ type: 'LinearAlignmentsDisplay', junctions: { labels: { show: true } } }
```

## Related links

- **Used by:** [LinearAlignmentsDisplay](../linearalignmentsdisplay), as `junctions.labels`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-show">**show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | draw the supporting-read count on each arc |
