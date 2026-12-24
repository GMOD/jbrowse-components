---
id: markcolor
title: MarkColor
description: "A mark's encoding.color: one CSS color or jexl: callback for every instance in value, or a field through scale, Vega-Lite's scale object: an ordinal scale (a range color per value), a linear, log or…"
sidebar_label: Display setting -> MarkColor
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `marks` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/marks/src/LinearMarkDisplay/markColorConfigSchema.ts).

A mark's `encoding.color`: one CSS color or `jexl:` callback for every
instance in `value`, or a `field` through `scale`, Vega-Lite's scale
object: an ordinal scale (a `range` color per value), a `linear`, `log` or
`symlog` scale (a ramp between `domainMin` and `domainMax`, `domainMid`
placing its middle stop where a diverging ramp turns; `symlog` runs
logarithmic away from 0 and linear through it, so a signed fold change
ramps on both sides) or a `threshold` scale (a `range` color per interval
between the cut points `domain` lists). An `identity` scale paints each
feature the CSS color its `field` holds, or with no field the BED color it
carries. A string is the field, as
every channel's is inside `encoding`; a constant is `{ value }`, and
`{ value, name }` gives it a key entry. `legend` shapes the key the scale
draws.

## Example usage

```js
{ mark: 'bar', encoding: { y: 'score', color: { value: 'steelblue' } } }
```

```js
{
  mark: 'rect',
  encoding: { color: { value: 'crimson', name: 'Active site' } },
}
```

```js
{ mark: 'point', encoding: { y: 'score', color: 'type' } }
```

```js
{
  mark: 'point',
  encoding: {
    y: 'score',
    color: { field: 'strand', scale: { domain: ['1', '-1'] } },
  },
}
```

```js
{
  mark: 'rect',
  encoding: {
    color: {
      field: 'score',
      scale: {
        type: 'log',
        domainMin: 1,
        domainMax: 1000,
        range: ['white', 'red'],
      },
    },
  },
}
```

```js
{
  mark: 'bar',
  encoding: {
    y: 'score',
    color: {
      field: 'score',
      scale: {
        type: 'linear',
        domainMin: -2,
        domainMax: 6,
        domainMid: 0,
        range: ['blue', 'white', 'red'],
      },
    },
  },
}
```

```js
{
  mark: 'point',
  encoding: {
    y: 'score',
    color: {
      field: 'pip',
      scale: {
        type: 'threshold',
        domain: [0.1, 0.5],
        range: ['#357ebd', '#eea236', '#d43f3a'],
      },
      legend: { title: 'PIP', descending: true },
    },
  },
}
```

```js
{
  mark: 'rect',
  encoding: {
    row: 'cellType',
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

## Related links

- **Used by:** [LinearManhattanDisplay](../linearmanhattandisplay), as `encoding.color`, `marks.encoding.color`
- **Used by:** [LinearMarkDisplay](../linearmarkdisplay), as `encoding.color`, `marks.encoding.color`
- **Used by:** [LinearMultiRowFeatureDisplay](../linearmultirowfeaturedisplay), as `encoding.color`, `marks.encoding.color`

## Preset fields

A `field` named here paints through its own scale while `scale.type` is unset, and `range` and `names` index its levels in order while `domain` is unwritten. Any other field is ordinal.

<!-- prettier-ignore -->
| Field | Scale | Levels | Names | Other defaults |
| --- | --- | --- | --- | --- |
| `strand` | ordinal | `1`, `-1`, `0` | Forward strand, Reverse strand, No strand | `range`: `tomato`, `cornflowerblue`, `goldenrod` |
| `svType` | ordinal | `DEL`, `DUP`, `INS`, `INV`, `CNV`, `TR`, `BND`, `CPX`, `OTHER` | Deletion, Duplication, Insertion, Inversion, Copy-number variable, Tandem repeat, Breakend / translocation, Complex, Other / mixed | `range`: `#e41a1c`, `#377eb8`, `#800080`, `#ff7f00`, `#7e6148`, `#e7298a`, `#17becf`, `#66a61e`, `#000000`; key "SV type" |
| `impact` | ordinal | `HIGH`, `MODERATE`, `LOW`, `MODIFIER`, `Unannotated` |  | `range`: `#d32f2f`, `#f57c00`, `#fbc02d`, `#9e9e9e`, `#607d8b`; key "Consequence impact" |
| `gieStain` | ordinal | `gneg`, `gpos25`, `gpos33`, `gpos50`, `gpos66`, `gpos75`, `gpos100`, `gpos`, `gvar`, `stalk`, `acen` |  | `unknown: rgb(160,160,160)`; `range`: `rgb(227,227,227)`, `rgb(142,142,142)`, `rgb(142,142,142)`, `rgb(85,85,85)`, `rgb(85,85,85)`, `rgb(57,57,57)`, `rgb(0,0,0)`, `rgb(0,0,0)`, `rgb(0,0,0)`, `rgb(127,127,127)`, `#800`; key "Giemsa stain" |
| `score` | linear |  |  |  |

## Config slots

A setting written to it replaces it whole: a member left out returns to its default. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-value">**value**</span><br>[`maybeColor`](/docs/config_guides/slot_types#the-maybe-types) | A CSS color, or a jexl callback over `feature` returning one, for a mark whose color is not a scale. Unset, a mark paints in the default blue, `#0068d1`, and a text mark prints in the page's text color.<br>_callback args:_ `feature` |
| <span id="slot-name">**name**</span><br>[`maybeString`](/docs/config_guides/slot_types#the-maybe-types) | The key entry a constant `value` draws, its text, as `scale.names` gives a scaled value its text. Marks whose constants share a name share one entry, in the first one's color, listed after the scaled keys. A mark writing `name` alone keys the constant it inherits from the display. A constant with no name draws no key; a name beside a `field`, a jexl `value` or an inherited field is unread, since no one entry stands for it. |
| <span id="slot-scale">**scale**</span><br>[MarkColorScale sub-schema](#slot-scaletype) | How the field's values map to colors, Vega-Lite's scale object. |
| <span id="slot-legend">**legend**</span><br>[MarkColorLegend sub-schema](#slot-legendvalues) | The key this channel's scale draws. |
| <span id="slot-legendvalues">**legend.values**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | The values an ordinal key lists, in this order; empty lists every value the loaded regions met. A value left out still paints, as Vega-Lite's `legend.values` and ggplot2's `breaks` leave it. |
| <span id="slot-legendinvalid">**legend.invalid**</span><br>[`maybeString`](/docs/config_guides/slot_types#the-maybe-types) | The key's name for a feature with nothing in `field`, the records `scale.invalid` colors: the scale gives them their color and the key their name. Unset is "(no value)". |
| <span id="slot-field">**field**</span><br>[`featureField`](/docs/config_guides/slot_types#featurefield) = <code>''</code> | the feature field a scale reads, or a jexl expression over feature, which is slower per feature |
| <span id="slot-scaletype">**scale.type**</span><br>[`maybeStringEnum`](/docs/config_guides/slot_types#the-maybe-types) ('ordinal', 'linear', 'log', 'symlog', 'threshold', 'identity') | ordinal assigns each distinct value a color from range; linear, log and symlog read the value between domainMin and domainMax into a ramp; threshold compares the value against the domain and gives each interval a range color; identity uses the CSS color its field holds, or with no field its own BED color, black included, the key naming the colors in domain; unset is linear for score and ordinal for any other field |
| <span id="slot-scaledomain">**scale.domain**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | for an ordinal scale, the values in legend order, walking the range from the first entry and continuing past its end into the scheme where one is set, else the default palette (a value left out takes a color no listed value or value met before it paints, the first time the track shows it, and keeps it); for a threshold scale, the cut points in ascending order, a value taking the range entry for the number of them it is at or past, so range has one entry more than this; a linear, log or symlog scale reads domainMin and domainMax instead |
| <span id="slot-scaledomainmin">**scale.domainMin**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the bottom of a ramp's domain; unset follows the loaded values |
| <span id="slot-scaledomainmax">**scale.domainMax**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the top of a ramp's domain; unset follows the loaded values |
| <span id="slot-scaledomainquantile">**scale.domainQuantile**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>1</code> | the quantile an open end of a ramp follows over the loaded values: 1 their extremes, 0.99 clips the outermost 1% at each end, each sign measured on its own; a y scale fences at twice that span with fenceQuantile instead<br>_advanced_ |
| <span id="slot-scalerange">**scale.range**</span><br>[`colorArray`](/docs/config_guides/slot_types#colorarray) = <code>[]</code> | CSS colors an ordinal scale hands its domain in order, a threshold scale its intervals, or a ramp's evenly spaced stops; empty, or short of the domain, takes the rest from the scheme where one is set, else the default palette for ordinal or the default ramp sampled per interval for threshold |
| <span id="slot-scaleunknown">**scale.unknown**</span><br>[`maybeColor`](/docs/config_guides/slot_types#the-maybe-types) | color for a value missing from domain. Unset: the next palette color where the display deals one, and the levels a preset field names, such as strand's, keep their own colors. A color: that color. "": no color dealt, so a feature paints the no-value grey, a variant cell the alt hue, and a row keeps the color it already has |
| <span id="slot-scaleinvalid">**scale.invalid**</span><br>[`maybeColor`](/docs/config_guides/slot_types#the-maybe-types) | color for a feature with no value under the field, through an ordinal, ramp or threshold scale, shown on the key's no-value row; unset, the display's no-value color |
| <span id="slot-scalenames">**scale.names**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | key name for each domain value, one each in order; under threshold for each interval from the lowest; under a linear, log or symlog ramp for its low end then its high end, in place of the number, whichever way reverse turns the colors; a value past the end of the list shows its own |
| <span id="slot-scalescheme">**scale.scheme**</span><br>[`maybeStringEnum`](/docs/config_guides/slot_types#the-maybe-types) ('viridis', 'magma', 'inferno', 'cividis', 'juicebox', 'fall', 'reds', 'blues', 'redblue', 'purpleorange', 'redgreyblue', 'redyellowblue', 'tableau10', 'tableau20', 'category10', 'set1', 'set2', 'dark2', 'okabeito', 'tolbright', 'tolmuted') | a named ramp or categorical scheme: a ramp scale colors along a ramp; a threshold scale that writes cuts gives each interval one color from a ramp, end to end; an ordinal scale that lists a domain gives each value one color sampled from a ramp, and a categorical scheme (tableau10, tableau20, category10, set1, set2, dark2, okabeito, tolbright, tolmuted) gives the domain's values its colors in order and deals any other value one the first time it is met, so which one can follow the order values arrive in (list them in domain to pin them), never leaving the scheme (its re-lit laps past its end), reverse turning it round; a ramp scale or threshold under a categorical scheme paints its default ramp; range's colors, where it lists any, win over it |
| <span id="slot-scalereverse">**scale.reverse**</span><br>[`maybeBoolean`](/docs/config_guides/slot_types#the-maybe-types) | turns the ramp round, so its last color paints the bottom of a ramp's domain or a threshold's lowest interval; unset follows the field's preset, else runs as written |
| <span id="slot-scaledomainmid">**scale.domainMid**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the value the ramp's middle stop sits at, so a diverging ramp centres somewhere other than the middle of the domain, both sides on one scale: the farther end of the domain reaches its end color and equal distances from the middle take equal colors; unset, the stops are evenly spaced across it |
| <span id="slot-legendtitle">**legend.title**</span><br>[`maybeString`](/docs/config_guides/slot_types#the-maybe-types) | key title; unset keeps the display's own heading, "" draws none |
| <span id="slot-legenddescending">**legend.descending**</span><br>[`maybeBoolean`](/docs/config_guides/slot_types#the-maybe-types) | threshold key lists the highest interval first; unset follows the field's preset, else the lowest first |
