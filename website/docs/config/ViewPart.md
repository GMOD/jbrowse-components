---
id: viewpart
title: ViewPart
description: "A part of a view that turns off through show: the resize handle, the track selector button, the import form and so on."
sidebar_label: View -> ViewPart
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/configuration/viewPartConfigSchema.ts).

A part of a view that turns off through `show`: the resize handle, the track
selector button, the import form and so on.

## Example usage

```js
{ type: 'CircularView', resizeHandle: { show: false } }
```

## Related links

- **Used by:** [HighlightBands](../highlightbands), as `labels`
- **Used by:** [LinearGenomeViewHeader](../lineargenomeviewheader), as `overview`

## Config slots

Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-show">**show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | draw the part |
