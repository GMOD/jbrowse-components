---
id: featurecolor
title: FeatureColor
description: "The feature displays' encoding.color: a CSS color or jexl: callback in value, or a field whose values each take a range color, whose numbers each take the color of the interval between cut points…"
sidebar_label: Display setting -> FeatureColor
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/display-kit/src/colorConfigSchema.ts).

The feature displays' `encoding.color`: a CSS color or `jexl:`
callback in `value`, or a field whose values each take a range color, whose
numbers each take the color of the interval between cut points they fall
in, or whose numbers run along a color ramp, with a key. A string is the
field; a written field always paints, but under identity a set `value`
paints over it. `scale.type: "identity"` paints each feature the CSS color
its `field` holds, as the mark displays do, a part with none taking its
nearest ancestor's and a feature with none anywhere the default; with no
field it keeps each feature's own color, the file's itemRgb or what a
`value` callback returns, and names the colors `scale.domain` lists in the
key either way. Like UCSC's `itemRgb on`, the fieldless form paints an itemRgb of `0,0,0` or `0` black, which
otherwise reads as no color, and reads a comma-free itemRgb as a packed
integer.

## Example usage

```js
{ type: 'LinearBasicDisplay', encoding: { color: { value: 'goldenrod' } } }
```

```js
{
  type: 'LinearBasicDisplay',
  encoding: {
    color: { field: 'gene_biotype', scale: { range: ['#1f77b4', '#ff7f0e'] } },
  },
}
```

```js
{
  type: 'LinearBasicDisplay',
  encoding: {
    color: {
      field: 'type',
      scale: {
        domain: ['prophage', 'plasmid'],
        range: ['#d95f02', '#1b9e77'],
        unknown: '#cccccc',
      },
    },
  },
}
```

```js
{
  type: 'LinearBasicDisplay',
  encoding: {
    color: {
      field: 'score',
      scale: {
        type: 'threshold',
        domain: [0.5, 0.9],
        range: ['#c6dbef', '#6baed6', '#08519c'],
      },
    },
  },
}
```

```js
{
  type: 'LinearBasicDisplay',
  encoding: { color: { field: 'score', scale: { scheme: 'viridis', domainMin: 0 } } },
}
```

```js
{
  type: 'LinearMultiRowFeatureDisplay',
  encoding: {
    color: {
      scale: {
        type: 'identity',
        domain: ['rgb(255,0,0)', 'rgb(0,128,0)'],
        names: ['Active TSS', 'Strong transcription'],
      },
    },
  },
}
```

```js
{
  type: 'LinearBasicDisplay',
  encoding: { color: { field: 'color', scale: { type: 'identity' } } },
}
```

## Related links

- **Used by:** [LinearBasicDisplay](../linearbasicdisplay), as `encoding.color`

## Preset fields

A `field` named here paints through its own scale while `scale.type` is unset, and `range` and `names` index its levels in order while `domain` is unwritten. Any other field is ordinal.

<!-- prettier-ignore -->
| Field | Scale | Levels | Names | Other defaults |
| --- | --- | --- | --- | --- |
| `strand` | ordinal | `1`, `-1`, `0` | Forward strand, Reverse strand, No strand | `range`: `tomato`, `cornflowerblue`, `goldenrod` |
| `svType` | ordinal | `DEL`, `DUP`, `INS`, `INV`, `CNV`, `TR`, `BND`, `CPX`, `OTHER` | Deletion, Duplication, Insertion, Inversion, Copy-number variable, Tandem repeat, Breakend / translocation, Complex, Other / mixed | `range`: `#e41a1c`, `#377eb8`, `#800080`, `#ff7f00`, `#7e6148`, `#e7298a`, `#17becf`, `#66a61e`, `#000000`; key "SV type" |
| `impact` | ordinal | `HIGH`, `MODERATE`, `LOW`, `MODIFIER`, `Unannotated` |  | `range`: `#d32f2f`, `#f57c00`, `#fbc02d`, `#9e9e9e`, `#607d8b`; key "Consequence impact" |
| `gieStain` | ordinal | `gneg`, `gpos25`, `gpos33`, `gpos50`, `gpos66`, `gpos75`, `gpos100`, `gvar`, `stalk`, `acen` |  | `unknown: rgb(160,160,160)`; `range`: `rgb(227,227,227)`, `rgb(142,142,142)`, `rgb(142,142,142)`, `rgb(85,85,85)`, `rgb(85,85,85)`, `rgb(57,57,57)`, `rgb(0,0,0)`, `rgb(0,0,0)`, `rgb(127,127,127)`, `#800`; key "Giemsa stain" |
| `score` | linear |  |  |  |

## Config slots

A setting written to it replaces it whole: a member left out returns to its default. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-value">**value**</span><br>[`maybeColor`](/docs/config_guides/slot_types#the-maybe-types) | A CSS color, or a jexl callback over `feature` returning one. Unset, a feature's own BED itemRgb paints it if it has one, else goldenrod; under an identity scale with a `field`, the CSS color that field holds. Alignments' `value` is constant-only; here a callback stays, since the worker evaluates it per box, where a `field` reads the transcript.<br>_callback args:_ `feature` |
| <span id="slot-scale">**scale**</span><br>[FeatureColorScale sub-schema](#slot-scaletype) | How the field's values map to colors, Vega-Lite's scale object. |
| <span id="slot-legend">**legend**</span><br>[FeatureColorLegend sub-schema](#slot-legendtitle) | The key this channel draws. |
| <span id="slot-field">**field**</span><br>[`featureField`](/docs/config_guides/slot_types#featurefield) = <code>''</code> | a feature field, or a jexl expression over feature, whose values each take one range color, with a key; a transcript and its parts paint the transcript's value, or its gene's where the transcript has none; strand paints forward tomato and reverse cornflowerblue unless scale.domain or scale.range says otherwise |
| <span id="slot-scaletype">**scale.type**</span><br>[`maybeStringEnum`](/docs/config_guides/slot_types#the-maybe-types) ('ordinal', 'threshold', 'linear', 'log', 'symlog', 'identity') | ordinal a range color per value of field; threshold a range color per interval between the cut points in domain; linear, log or symlog a color along a ramp from domainMin to domainMax; identity paints the CSS color field holds, or with no field each feature's own color, as a channel with no field does, except that an itemRgb of 0,0,0 or 0 paints black and a comma-free one reads as a packed integer, and the key names the colors in domain; unset is linear for score and ordinal for any other field |
| <span id="slot-scaledomain">**scale.domain**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | the values that take the range first, in order; a value left out takes a color no listed value or value met before it paints, the first time the track shows it, and keeps it. Under threshold, the ascending cut points, a value on a cut taking the interval above it. Under identity, the CSS colors the key names, in order |
| <span id="slot-scalerange">**scale.range**</span><br>[`colorArray`](/docs/config_guides/slot_types#colorarray) = <code>[]</code> | CSS colors the domain takes, in order, a value past the end of the list sampling the scheme where one is set, else continuing into the default palette; under threshold one per interval, one more than the cuts, an interval left out sampling the scheme, else the default ramp; under linear, log or symlog the ramp's stops, winning over scheme |
| <span id="slot-scaleunknown">**scale.unknown**</span><br>[`maybeColor`](/docs/config_guides/slot_types#the-maybe-types) | color for a value missing from domain. Unset: the next palette color where the display deals one, and the levels a preset field names, such as strand's, keep their own colors. A color: that color. "": no color dealt, so a feature paints the no-value grey, a variant cell the alt hue, and a row keeps the color it already has |
| <span id="slot-scaleinvalid">**scale.invalid**</span><br>[`maybeColor`](/docs/config_guides/slot_types#the-maybe-types) | color for a feature with no value under the field, through an ordinal, ramp or threshold scale, shown on the key's no-value row; unset, the display's no-value color |
| <span id="slot-scalenames">**scale.names**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | key name for each domain value, one each in order; under threshold for each interval from the lowest; under a linear, log or symlog ramp for its low end then its high end, in place of the number, whichever way reverse turns the colors; a value past the end of the list shows its own |
| <span id="slot-scalescheme">**scale.scheme**</span><br>[`maybeStringEnum`](/docs/config_guides/slot_types#the-maybe-types) ('viridis', 'magma', 'inferno', 'cividis', 'juicebox', 'fall', 'reds', 'blues', 'redblue', 'purpleorange', 'redgreyblue', 'redyellowblue', 'tableau10', 'tableau20', 'category10', 'set1', 'set2', 'dark2', 'okabeito', 'tolbright', 'tolmuted') | a named ramp or categorical scheme: a ramp scale colors along a ramp; a threshold scale that writes cuts gives each interval one color from a ramp, end to end; an ordinal scale that lists a domain gives each value one color sampled from a ramp, and a categorical scheme (tableau10, tableau20, category10, set1, set2, dark2, okabeito, tolbright, tolmuted) gives the domain's values its colors in order and deals any other value one the first time it is met, so which one can follow the order values arrive in (list them in domain to pin them), never leaving the scheme (its re-lit laps past its end), reverse turning it round; a ramp scale or threshold under a categorical scheme paints its default ramp; range's colors, where it lists any, win over it |
| <span id="slot-scalereverse">**scale.reverse**</span><br>[`maybeBoolean`](/docs/config_guides/slot_types#the-maybe-types) | turns the ramp round, so its last color paints the bottom of a ramp's domain or a threshold's lowest interval; unset follows the field's preset, else runs as written |
| <span id="slot-scaledomainmid">**scale.domainMid**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the value the ramp's middle stop sits at, so a diverging ramp centres somewhere other than the middle of the domain, both sides on one scale: the farther end of the domain reaches its end color and equal distances from the middle take equal colors; unset, the stops are evenly spaced across it |
| <span id="slot-scaledomainmin">**scale.domainMin**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the bottom of a ramp's domain; unset follows the loaded values |
| <span id="slot-scaledomainmax">**scale.domainMax**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the top of a ramp's domain; unset follows the loaded values |
| <span id="slot-scaledomainquantile">**scale.domainQuantile**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>1</code> | the quantile an open end of a ramp follows over the loaded values: 1 their extremes, 0.99 clips the outermost 1% at each end, each sign measured on its own; a y scale fences at twice that span with fenceQuantile instead<br>_advanced_ |
| <span id="slot-legendtitle">**legend.title**</span><br>[`maybeString`](/docs/config_guides/slot_types#the-maybe-types) | key title; unset keeps the display's own heading, "" draws none |
| <span id="slot-legenddescending">**legend.descending**</span><br>[`maybeBoolean`](/docs/config_guides/slot_types#the-maybe-types) | threshold key lists the highest interval first; unset follows the field's preset, else the lowest first |
