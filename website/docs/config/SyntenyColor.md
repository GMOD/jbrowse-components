---
id: syntenycolor
title: SyntenyColor
description: "The linear synteny, dotplot and circular views' encoding.color, which every track in the view paints with: one color for every alignment, or a field of each alignment — its strand, the sequence at…"
sidebar_label: View -> SyntenyColor
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/synteny-core/src/syntenyColorConfigSchema.ts).

The linear synteny, dotplot and circular views' `encoding.color`, which
every track in the view paints with: one color for every alignment, or a
field of each alignment — its strand, the sequence at either end, the
anchor assembly's, the track it came from, a measurement through its preset
(`identity` and `dnds` on a ramp, `mapq` in the alignments display's bins,
`syntenicDepth` grey for a one-to-one ortholog and orange where genes share
one),
or a column the tracks declare in `attributeColumns`: a ramp for numbers
and a color per label once a value is text, unless `scale.type` says
otherwise (`ordinal` paints integer group ids a color each). A string is
the field.

## Example usage

```js
{ type: 'LinearSyntenyView', encoding: { color: 'strand' } }
```

```js
{ type: 'DotplotView', encoding: { color: { field: 'query' } } }
```

```js
{
  type: 'LinearSyntenyView',
  encoding: {
    color: { field: 'identity', scale: { scheme: 'magma', domainMin: 0.9 } },
  },
}
```

```js
{
  type: 'LinearSyntenyView',
  encoding: {
    color: {
      field: 'identity',
      scale: { type: 'threshold', domain: [0.95, 0.99] },
    },
  },
}
```

```js
{
  type: 'LinearSyntenyView',
  encoding: {
    color: {
      field: 'gene_group',
      scale: {
        domain: ['A1a', 'B1'],
        range: ['#1b9e77', '#d95f02'],
        names: ['Subgenome A', 'Subgenome B'],
      },
      legend: { title: 'Gene group' },
    },
  },
}
```

## Related links

- **Used by:** [SyntenyEncoding](../syntenyencoding), as `color`

## Config slots

Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-value">**value**</span><br>[`maybeColor`](/docs/config_guides/slot_types#the-maybe-types) | The color of every alignment while no field paints, in place of the view's default scheme: the match block of a synteny ribbon, whose insertions and deletions keep their colors, or a dotplot point. Unset, the default scheme paints. |
| <span id="slot-scale">**scale**</span><br>[SyntenyColorScale sub-schema](#slot-scaletype) | How the field's values map to colors, Vega-Lite's scale object. |
| <span id="slot-legend">**legend**</span><br>[SyntenyColorLegend sub-schema](#slot-legendtitle) | The key this channel draws. |
| <span id="slot-field">**field**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | field to color each alignment by: strand paints forward and reverse; query and target one color per sequence on that side, reference one per chromosome of the anchor assembly across a stack, track one per overlaid track (pinned under Track colors); identity and dnds paint their preset ramps, mapq its bins and syntenicDepth grey for a one-to-one MCScan .anchors or .blocks link and orange where genes share an ortholog; any other name is a column the tracks declare in attributeColumns, a ramp over the values seen for numbers and one color per label for text (or the color a color column put beside it) |
| <span id="slot-scaletype">**scale.type**</span><br>[`maybeStringEnum`](/docs/config_guides/slot_types#the-maybe-types) ('linear', 'threshold', 'ordinal') | linear runs a number along a ramp, threshold bins it at the cuts domain lists, and ordinal paints a column's values one color each, numbers included (a measurement keeps its preset); a written type wins over the values, so a text value under linear or threshold paints as missing; unset, a measurement uses its preset scale and a column linear for numbers and ordinal once a value is text |
| <span id="slot-scaledomain">**scale.domain**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | a text column's labels that take the palette first, in order, and lead the key, the rest following sorted, strand's values (1, -1) in the order range colors them, or a threshold's cuts; a label left out takes a color no listed label or label met before it paints, the first time the view meets it, and keeps it. On query, target or reference, with unknown set, the sequences picked out: each keeps its color, and every other alignment paints unknown, beneath them in the linear synteny and circular views |
| <span id="slot-scalerange">**scale.range**</span><br>[`colorArray`](/docs/config_guides/slot_types#colorarray) = <code>[]</code> | CSS colors a text column's labels or strand's values take, in domain order, continuing past its end into the scheme where one is set, else the default palette; with no domain, each label takes one of them by its name; on a ramp (identity, dnds or a numeric column), its stops, evenly spaced, in place of the field's default stops; under threshold, one per interval; on query, target or reference, the picked-out sequences in domain order |
| <span id="slot-scalescheme">**scale.scheme**</span><br>[`maybeStringEnum`](/docs/config_guides/slot_types#the-maybe-types) ('viridis', 'magma', 'inferno', 'cividis', 'juicebox', 'fall', 'reds', 'blues', 'redblue', 'purpleorange', 'redgreyblue', 'redyellowblue', 'tableau10', 'tableau20', 'category10', 'set1', 'set2', 'dark2', 'okabeito', 'tolbright', 'tolmuted') | a named ramp or categorical scheme: a ramp scale colors along a ramp; a threshold scale that writes cuts gives each interval one color from a ramp, end to end; an ordinal scale that lists a domain gives each value one color sampled from a ramp, and a categorical scheme (tableau10, tableau20, category10, set1, set2, dark2, okabeito, tolbright, tolmuted) gives the domain's values its colors in order and deals any other value one the first time it is met, so which one can follow the order values arrive in (list them in domain to pin them), never leaving the scheme (its re-lit laps past its end), reverse turning it round; a ramp scale or threshold under a categorical scheme paints its default ramp; range's colors, where it lists any, win over it |
| <span id="slot-scalereverse">**scale.reverse**</span><br>[`maybeBoolean`](/docs/config_guides/slot_types#the-maybe-types) | turns the ramp round, so its last color paints the bottom of a ramp's domain or a threshold's lowest interval; unset follows the field's preset, else runs as written |
| <span id="slot-scaledomainmid">**scale.domainMid**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the value the ramp's middle stop sits at, so a diverging ramp centres somewhere other than the middle of the domain, both sides on one scale: the farther end of the domain reaches its end color and equal distances from the middle take equal colors; unset, the stops are evenly spaced across it |
| <span id="slot-scaledomainmin">**scale.domainMin**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the bottom of a ramp's domain; unset follows the loaded values |
| <span id="slot-scaledomainmax">**scale.domainMax**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the top of a ramp's domain; unset follows the loaded values |
| <span id="slot-scalenames">**scale.names**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | key name for each domain value, one each in order; under threshold for each interval from the lowest; under a linear, log or symlog ramp for its low end then its high end, in place of the number, whichever way reverse turns the colors; a value past the end of the list shows its own |
| <span id="slot-scaleunknown">**scale.unknown**</span><br>[`maybeColor`](/docs/config_guides/slot_types#the-maybe-types) | color for a value missing from domain. Unset: the next palette color where the display deals one, and the levels a preset field names, such as strand's, keep their own colors. A color: that color. "": no color dealt, so a feature paints the no-value grey, a variant cell the alt hue, and a row keeps the color it already has |
| <span id="slot-scaleinvalid">**scale.invalid**</span><br>[`maybeColor`](/docs/config_guides/slot_types#the-maybe-types) | color for a feature with no value under the field, through an ordinal, ramp or threshold scale, shown on the key's no-value row; unset, the display's no-value color |
| <span id="slot-legendtitle">**legend.title**</span><br>[`maybeString`](/docs/config_guides/slot_types#the-maybe-types) | key title; unset keeps the display's own heading, "" draws none |
| <span id="slot-legenddescending">**legend.descending**</span><br>[`maybeBoolean`](/docs/config_guides/slot_types#the-maybe-types) | threshold key lists the highest interval first; unset follows the field's preset, else the lowest first |
