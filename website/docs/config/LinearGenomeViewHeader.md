---
id: lineargenomeviewheader
title: LinearGenomeViewHeader
description: "The linear genome view's header: the bar above the tracks with the location box and navigation buttons, and the whole-chromosome overview strip below it. Hiding the header hides the overview too."
sidebar_label: View -> LinearGenomeViewHeader
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-genome-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-genome-view/src/LinearGenomeView/headerConfigSchema.ts).

The linear genome view's `header`: the bar above the tracks with the location
box and navigation buttons, and the whole-chromosome `overview` strip below
it. Hiding the header hides the overview too.

## Example usage

```js
{ type: 'LinearGenomeView', header: { overview: { show: false } } }
```

## Config slots

Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-show">**show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | draw the header bar and the overview below it |
| <span id="slot-overview">**overview**</span><br>[ViewPart](../viewpart) | the whole-chromosome strip below the bar, a [](/docs/config/viewpart) object |
