---
id: mafpart
title: MafPart
description: "One part drawn over the MAF display's rows, alignments.inversions or .frames, which show turns on."
sidebar_label: Display setting -> MafPart
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `maf` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/maf/src/LinearMafDisplay/mafPartConfigSchema.ts).

One part drawn over the MAF display's rows, `alignments.inversions` or
`.frames`, which `show` turns on.

## Example usage

```js
{ type: 'LinearMafDisplay', alignments: { inversions: { show: true } } }
```

## Related links

- **Used by:** [LinearMafDisplay](../linearmafdisplay), as `alignments.frames`, `alignments.inversions`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-show">**show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | draw this part: under `inversions`, the hatching over each block a species aligns on the strand opposite its other blocks on that chromosome; under `frames`, each species' CDS reading-frame strip from the adapter's `framesAdapter` |
