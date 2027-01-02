---
id: syntenyoffscreen
title: SyntenyOffscreen
description: "The synteny views' offscreen part: a mark along the edge of a band for every alignment whose other end lies where the facing row is not looking, which a hover names."
sidebar_label: View -> SyntenyOffscreen
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/LinearSyntenyView/offscreenConfigSchema.ts).

The synteny views' `offscreen` part: a mark along the edge of a band for
every alignment whose other end lies where the facing row is not looking,
which a hover names. The linear synteny view marks both edges, and a click
goes there. The multi-way display marks one edge of each band.

## Example usage

```js
{ type: 'LinearSyntenyView', offscreen: { show: false } }
```

## Related links

- **Used by:** [MultiWaySyntenyDisplay](../multiwaysyntenydisplay), as `offscreen`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-show">**show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | draw the marks; in the linear synteny view, off also skips the second query per pair of rows they cost, which Follow still makes |
