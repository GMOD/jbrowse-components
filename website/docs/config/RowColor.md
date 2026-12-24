---
id: rowcolor
title: RowColor
description: "scale.unknown: '' colors no row but those rows.colors pins: the \"None\" of the Color rows by menu and dialog."
sidebar_label: Display setting -> RowColor
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/display-kit/src/rowColorConfigSchema.ts).

`scale.unknown: ''` colors no row but those `rows.colors` pins: the "None"
of the Color rows by menu and dialog.

`rows.color`, the row displays' rows colored by an attribute: one ordinal
color channel on the row axis. `field` names the row attribute whose values
take the colors, a samples table column or a subtrack's group, and
`scale.domain` and `scale.range` pair its values with CSS colors, the rest
each taking a palette color. By default (`field: 'name'`) each row is its
own value. Overlaid rows, as in a wiggle overlay, each take a palette color
(`scale.range`, then the row palette); stacked rows take none, since their
labels identify them. A `scale.unknown` color goes to every row instead,
and `''` to none. Under `name` a row's own color from its file wins over
both. A color pinned on one row is `rows.colors`, which wins over this, so
under `name` this takes no `scale.domain` and no `colors`. A string is the
field. `domain` and `range` are the palette its author designed; `colors`
changes one value and leaves the rest, the key's order included, as they are.

Each display paints a row's color on the element that identifies a row: the
quantitative display's plot, or the tint beside its label while a score
gradient paints; the multi-row feature display's blocks; the variant
display's label tint; the MAF display's label tint, over the adapter's
`samples[].color`; the mark display's label tint, over a listed source's
color. Not `encoding.color`, which on wiggle and the mark display paints by
value.

## Example usage

```js
{ type: 'LinearVariantDisplay', rows: { color: 'population' } }
```

```js
{
  type: 'LinearVariantDisplay',
  rows: {
    color: {
      field: 'population',
      scale: { domain: ['EUR', 'AFR'], range: ['#1f77b4', '#ff7f0e'] },
    },
  },
}
```

```js
{
  type: 'LinearMultiRowFeatureDisplay',
  rows: { color: { scale: { unknown: '' } }, colors: { mom: '#b2182b' } },
}
```

## Related links

- **Used by:** [LinearMafDisplay](../linearmafdisplay), as `rows.color`
- **Used by:** [LinearManhattanDisplay](../linearmanhattandisplay), as `rows.color`
- **Used by:** [LinearMarkDisplay](../linearmarkdisplay), as `rows.color`
- **Used by:** [LinearMultiRowFeatureDisplay](../linearmultirowfeaturedisplay), as `rows.color`
- **Used by:** [LinearVariantDisplay](../linearvariantdisplay), as `rows.color`
- **Used by:** [LinearWiggleDisplay](../linearwiggledisplay), as `rows.color`
- **Used by:** [Rows](../rows), as `color`
- **Used by:** [RowsWithStep](../rowswithstep), as `color`
- **Used by:** [WiggleRows](../wigglerows), as `color`

## Config slots

A setting written to it replaces it whole: a member left out returns to its default. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-scaleunknown">**scale.unknown**</span><br>[`maybeColor`](/docs/config_guides/slot_types#the-maybe-types) | The color every row the scale leaves out takes; `''` for none. It skips a row with no value of the field: a missing value is what a mark scale's `scale.invalid` paints, a separate setting. |
| <span id="slot-field">**field**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>'name'</code> | The row attribute whose values take the colors, or `name`, each row its own value. Under `name` with no `scale.unknown`, stacked rows keep only a file's own colors and the colors `rows.colors` pins, since the palette colors rows only where they share one panel. |
| <span id="slot-scale">**scale**</span><br>[RowColorScale sub-schema](#slot-scaleunknown) | Which color each value of the field takes. Under `name` it takes no `domain`: a row's own color is `rows.colors`. |
| <span id="slot-scaledomain">**scale.domain**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | The field's values that get a color, in order; none under `name`. |
| <span id="slot-scalerange">**scale.range**</span><br>[`colorArray`](/docs/config_guides/slot_types#colorarray) = <code>[]</code> | The CSS color each value in `domain` takes, in the same order; past them, the palette colors the other values take. |
| <span id="slot-colors">**colors**</span><br>[`stringMap`](/docs/config_guides/slot_types#stringmap) = <code>{}</code> | The color of one value, by value, over what `scale` gives it, as `rows.colors` is one row's; every other value keeps its color. The arrangement drawer's value swatches write it. None under `name`. |
