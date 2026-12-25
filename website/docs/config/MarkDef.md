---
id: markdef
title: MarkDef
description: "A marks entry's mark, Vega-Lite's mark object: the type it draws as, and the members one type alone reads, a line's or a link's interpolate, a rect's height, a line's gapBp and a link's bandPosition."
sidebar_label: Display setting -> MarkDef
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `marks` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/marks/src/LinearMarkDisplay/markDefConfigSchema.ts).

A `marks` entry's `mark`, Vega-Lite's mark object: the `type` it draws as,
and the members one type alone reads, a line's or a link's `interpolate`,
a rect's `height`, a line's `gapBp` and a link's `bandPosition`. A bare name is the `type`, so
`mark: "line"` and `mark: { type: "line" }` are one mark.

## Example usage

```js
{
  mark: { type: 'line', interpolate: 'linear' },
  encoding: { y: 'score' },
}
```

```js
{ mark: { type: 'rect', height: { band: 0.8 } } }
```

## Related links

- **Used by:** [LinearManhattanDisplay](../linearmanhattandisplay), as `marks.mark`
- **Used by:** [LinearMarkDisplay](../linearmarkdisplay), as `marks.mark`
- **Used by:** [LinearMultiRowFeatureDisplay](../linearmultirowfeaturedisplay), as `marks.mark`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-heightband">**height.band**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>1</code> | The fraction of its band a rect fills, centred in the band, so below 1 the rows stand apart. Read by a rect alone; the track menu's Row height presets set the tallest rect's and scale the others with it. |
| <span id="slot-type">**type**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('bar', 'point', 'rule', 'line', 'rect', 'text', 'link') = <code>'bar'</code> | `bar` spans from `origin` to `y`; `point` is a shape at `y` over the middle of `x` to `x2`; `rule` is a line across `x` to `x2` at `y`, `encoding.strokeWidth` px thick; `line` is a stroke through consecutive values, held across each span or run centre to centre as `interpolate` says, dropping to `origin` across a gap; `rect` is a band across the whole plot from `x` to `x2`; `text` prints a field over the middle of `x` to `x2`, just above `y` where it names one, at the apex of a link drawn between the same two ends, and in the middle of its band otherwise, and the display omits a label that would overlap one already placed to its left; `link` is a curve from `x` up and over to `x2`, which may lie on another sequence, its apex at `y` where it names one. |
| <span id="slot-interpolate">**interpolate**</span><br>[`maybeStringEnum`](/docs/config_guides/slot_types#the-maybe-types) ('step', 'linear', 'dome', 'arc', 'nested') | The path a `line` or a `link` takes between its ends. A line takes `step`, holding each value across its span as the data says, or `linear`, running from one span's centre to the next, smoother where the spans are few; unset is `step`. A link takes `dome`, a half-ellipse whose apex is the pair's half-width clamped to the band, `arc`, a true semicircle that may leave it, `nested`, an ellipse inside the band that never crosses a pair it holds or lies within while no `y` sets their heights, so curves cross only where their pairs do, or `linear`, a straight segment between the feet, on the baseline or at the `y` value; unset is `dome`. A curve wider than three view widths becomes a circle whose legs rise from each foot, unless its `y` lies inside the axis: then, past about 1.6 view widths, it climbs from each foot and runs level between them. |
| <span id="slot-height">**height**</span><br>[MarkHeight sub-schema](#slot-heightband) | The height a `rect` draws at, as a fraction of its band: `{ band: 0.8 }`, Vega-Lite's spelling. |
| <span id="slot-gapbp">**gapBp**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | The stretch in bp a `linear` line breaks across rather than bridge: where the next value's middle lies further on than this and bases are missing between the two. Unset behind a `window` step, each series breaks past the bases its frame spans at the series' usual spacing, or further on where that spacing is uneven. With no `window` step the line runs unbroken. Read by a `linear` line alone. |
| <span id="slot-bandposition">**bandPosition**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | How far across its base each foot of a `link` stands, Vega-Lite's `bandPosition`: unset or 0 is the base's left edge, where a breakpoint between two bases lies, and 0.5 its centre, for a pair of bases. Read by a link alone. |
