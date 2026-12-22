---
id: mafconservation
title: MafConservation
description: "The MAF display's conservation setting: the band of identity to the reference drawn above the rows, its height, the unit one bar stands for, and the identities its axis runs between."
sidebar_label: Display setting -> MafConservation
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `maf` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/maf/src/LinearMafDisplay/mafConservationConfigSchema.ts).

The MAF display's `conservation` setting: the band of identity to the
reference drawn above the rows, its height, the unit one bar stands for,
and the identities its axis runs between.

## Example usage

```js
{ type: 'LinearMafDisplay', conservation: { show: true, unit: 'codon' } }
```

Close relatives, whose identity never leaves the top of a 0 to 1 axis:

```js
{
  type: 'LinearMafDisplay',
  conservation: {
    show: true,
    encoding: { y: { scale: { domainMin: 0.9 } } },
  },
}
```

## Related links

- **Used by:** [LinearMafDisplay](../linearmafdisplay), as `conservation`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-show">**show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | draw the conservation band |
| <span id="slot-height">**height**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>40</code> | height of the conservation band in pixels |
| <span id="slot-unit">**unit**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('base', 'codon') = <code>'base'</code> | `codon` reads frames off the MAF adapter's `framesAdapter`, and every species with the reference contig's genetic code. |
| <span id="slot-encoding">**encoding**</span><br>[MafConservationEncoding sub-schema](#slot-encodingy) | The band's channels: `encoding.y`, its identity axis. |
| <span id="slot-encodingy">**encoding.y**</span><br>[MafConservationY sub-schema](#slot-encodingyscale) | The identity axis, which holds only its `scale`. |
| <span id="slot-encodingyscale">**encoding.y.scale**</span><br>[MafConservationYScale sub-schema](#slot-encodingyscaledomainmin) | The identities the axis runs between, as fractions. A bar outside them stops at the edge it passed, under the red strip a cut coverage bar wears; the tooltip reads its own identity. |
| <span id="slot-encodingyscaledomainmin">**encoding.y.scale.domainMin**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the identity at the bottom of the axis, 0 to 1; unset is 0, and 0.9 spreads the bars of close relatives |
| <span id="slot-encodingyscaledomainmax">**encoding.y.scale.domainMax**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the identity at the top of the axis, 0 to 1; unset is 1 |
