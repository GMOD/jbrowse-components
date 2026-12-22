---
id: legend
title: Legend
description: "A display's legend: whether it draws its key, every channel's sections together. Hiding one section is the key's own close button, which the session forgets."
sidebar_label: Display setting -> Legend
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/display-kit/src/legendConfigSchema.ts).

A display's `legend`: whether it draws its key, every channel's sections
together. Hiding one section is the key's own close button, which the
session forgets.

## Example usage

```js
{ type: 'LinearBasicDisplay', legend: { show: false } }
```

## Related links

- **Used by:** [LinearBasicDisplay](../linearbasicdisplay), as `legend`
- **Used by:** [LinearMafDisplay](../linearmafdisplay), as `legend`
- **Used by:** [LinearManhattanDisplay](../linearmanhattandisplay), as `legend`
- **Used by:** [LinearMarkDisplay](../linearmarkdisplay), as `legend`
- **Used by:** [LinearMultiRowFeatureDisplay](../linearmultirowfeaturedisplay), as `legend`
- **Used by:** [LinearVariantDisplay](../linearvariantdisplay), as `legend`
- **Used by:** [LinearWiggleDisplay](../linearwiggledisplay), as `legend`
- **Used by:** [MultiWaySyntenyDisplay](../multiwaysyntenydisplay), as `legend`
- **Extended by:** [FigureLegend](../figurelegend)
- **Extended by:** [HiddenLegend](../hiddenlegend)

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-show">**show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | draw the key |
