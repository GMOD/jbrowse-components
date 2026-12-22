---
id: rowannotation
title: RowAnnotation
description: "One entry of rows.annotations: a color column beside the row labels, the row attribute field through a categorical scale as rows.color assigns one, with a legend titled legend.title."
sidebar_label: Display setting -> RowAnnotation
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/display-kit/src/rowAnnotationConfigSchema.ts).

One entry of `rows.annotations`: a color column beside the row labels, the
row attribute `field` through a categorical `scale` as `rows.color`
assigns one, with a legend titled `legend.title`. A string is the field.
An entry naming no field, or `name`, which the label already shows, is
refused.

## Example usage

```js
{ type: 'LinearVariantDisplay', rows: { annotations: ['population', 'sex'] } }
```

```js
{
  type: 'LinearVariantDisplay',
  rows: {
    annotations: [
      {
        field: 'sex',
        scale: { domain: ['female', 'male'], range: ['#d95f02', '#1b9e77'] },
        legend: { title: 'Sex (reported)' },
      },
    ],
  },
}
```

## Related links

- **Used by:** [LinearMafDisplay](../linearmafdisplay), as `rows.annotations`
- **Used by:** [LinearManhattanDisplay](../linearmanhattandisplay), as `rows.annotations`
- **Used by:** [LinearMarkDisplay](../linearmarkdisplay), as `rows.annotations`
- **Used by:** [LinearMultiRowFeatureDisplay](../linearmultirowfeaturedisplay), as `rows.annotations`
- **Used by:** [LinearVariantDisplay](../linearvariantdisplay), as `rows.annotations`
- **Used by:** [LinearWiggleDisplay](../linearwiggledisplay), as `rows.annotations`
- **Used by:** [Rows](../rows), as `annotations`
- **Used by:** [RowsWithStep](../rowswithstep), as `annotations`
- **Used by:** [WiggleRows](../wigglerows), as `annotations`

## Config slots

Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-field">**field**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | The row attribute whose values take the column's colors: a column of a multi-sample adapter's `samplesTsvLocation`, such as `population`, or a subtrack's `group`. |
| <span id="slot-scale">**scale**</span><br>[RowAnnotationScale sub-schema](#slot-scaledomain) | Which color each value of the field takes: `domain` paired with `range`, the rest taking colors from the column's palette. |
| <span id="slot-scaledomain">**scale.domain**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | The field's values that get a color, in order. |
| <span id="slot-scalerange">**scale.range**</span><br>[`colorArray`](/docs/config_guides/slot_types#colorarray) = <code>[]</code> | The CSS color each value in `domain` takes, in the same order; past them, the column's palette. |
| <span id="slot-scaleunknown">**scale.unknown**</span><br>[`maybeColor`](/docs/config_guides/slot_types#the-maybe-types) | The color every row the scale leaves out takes; `''` for none. It skips a row with no value of the field, which leaves a gap: a missing value is what a mark scale's `scale.invalid` paints, a separate setting. |
| <span id="slot-legend">**legend**</span><br>[RowAnnotationLegend sub-schema](#slot-legendtitle) | The column's legend. |
| <span id="slot-legendtitle">**legend.title**</span><br>[`maybeString`](/docs/config_guides/slot_types#the-maybe-types) | The title of the column's legend and the label over its column; unset, the field capitalised. |
