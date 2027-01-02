---
id: linearwiggledisplay
title: LinearWiggleDisplay
description: "Draws quantitative signal as bars, points, a line or a color strip (rect), for one source or many; rows: 'source' draws each source in a separate row."
sidebar_label: Display -> LinearWiggleDisplay
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `wiggle` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/wiggle/src/LinearWiggleDisplay/configSchema.ts).

Draws quantitative signal as bars, points, a line or a color strip (`rect`),
for one source or many; `rows: 'source'` draws each source in a separate row.

Per-source metadata (a `name`, `color` and `group` for each) is preloaded on
the *adapter* rather than here — see `MultiWiggleAdapter`'s `subadapters`
slot, where `group` adds a "Rows by group" layout to the Plot type menu and
`color` sets each source's line or fill.

These are display-level slots: set them inside a track's `displays` to
change its defaults (setting them at the track top level has no effect).
The object shorthand `displayDefaults: { key: value }` writes `key` to this
display and to every other display of the track whose slot takes it, as
`displays: [{ type: 'LinearWiggleDisplay', displayId: '...', key: value }]`
writes it to this one alone — see
[configuring displays](/docs/config_guides/tracks#configuring-displays).

## Example usage

Minimal `QuantitativeTrack` config. See the
[quantitative track guide](/docs/config_guides/quantitative_track) for all
adapter and display options:

```js
{
  type: 'QuantitativeTrack',
  trackId: 'coverage',
  name: 'Coverage',
  assemblyNames: ['hg38'],
  adapter: { type: 'BigWigAdapter', uri: 'https://example.com/coverage.bw' },
}
```

Several bigWigs, which a `MultiQuantitativeTrack` stacks one per row:

```js
{
  type: 'MultiQuantitativeTrack',
  trackId: 'coverage_by_sample',
  name: 'Coverage by sample',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'MultiWiggleAdapter',
    bigWigs: [
      'https://example.com/sample1.bw',
      'https://example.com/sample2.bw',
    ],
  },
}
```

Taller track, log scale, custom color:

```js
{
  type: 'QuantitativeTrack',
  trackId: 'coverage',
  name: 'Coverage',
  assemblyNames: ['hg38'],
  adapter: { type: 'BigWigAdapter', uri: 'https://example.com/coverage.bw' },
  displayDefaults: {
    height: 200,
    encoding: {
      y: { scale: { type: 'log' } },
      color: { value: 'darkgreen' },
    },
  },
}
```

## Related links

- **Adapter:** [BedGraphAdapter](../bedgraphadapter)
- **Adapter:** [BedGraphTabixAdapter](../bedgraphtabixadapter)
- **Adapter:** [BigWigAdapter](../bigwigadapter)
- **Adapter:** [HicViewpointAdapter](../hicviewpointadapter)
- **State model:** [runtime API](../../models/linearwiggledisplay)

## Color channels

<!-- prettier-ignore -->
| Setting | Page | `scale.type` | Preset fields |
| --- | --- | --- | --- |
| `encoding.color` | [](/docs/config/wigglecolor#preset-fields) | linear, threshold | `source` |

## Config slots

Display slots go on a display entry: `"displays": [{ "type": "LinearWiggleDisplay", ... }]`, or in the track's [`displayDefaults`](/docs/config_guides/tracks#configuring-displays), which routes each setting to every display of the track whose slot takes it. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-mark">**mark**</span><br>[WiggleMark](../wigglemark) | The shape each score is drawn as, using the mark display's names: `bar` draws a bar from the `origin` to the score, `point` a point at it, `line` a line through the scores, stepped or as `interpolate` says, and `rect` a strip whose color is the score. `extent` is the band of each bin's min and max drawn around it. The track menu's Plot type writes it. v4's `defaultRendering` loads as its `mark`: `xyplot` a bar, `scatter` a point, `density` a rect, `line` a stepped line and `linecenter` a linear one. A [](/docs/config/wigglemark) object, or its `type` alone.<br><span class="cell-more"><button type="button" class="cell-more-trigger">example</button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{&#10;&#160;&#160;"type": "LinearWiggleDisplay",&#10;&#160;&#160;"mark": "rect"&#10;}</code></pre></dialog></span> |
| <span id="slot-rows">**rows**</span><br>[QuantitativeRows](../quantitativerows) | One row per value of a field, stacked down the track with a label, a separator and the clustering sidebar, and the arrangement a reader gives them. `source` is one row per subtrack; any other attribute the subtracks carry, such as a `group` or a samples table's column, is one row per value, its subtracks overlaid there. Leave it unset and every source is drawn in one shared plot. `sort` is the row order: the subtracks it names lead, the rest keep the adapter's order, and a clustering run rotates its dendrogram towards it rather than discarding it. `labels`, `colors`, `tree` and `kept` are what the arrangement dialog, a clustering run and a focus write, each as a session edit to this object. `colors` pins a subtrack's color ahead of the adapter's and the palette: its plot, on both sides of the `origin`, while `encoding.color` colors by `source`, and otherwise, or under a score gradient, the tint beside its label.<br><span class="cell-more"><button type="button" class="cell-more-trigger">example</button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{&#10;&#160;&#160;"type": "LinearWiggleDisplay",&#10;&#160;&#160;"rows": "source"&#10;}</code></pre><pre><code>{&#10;&#160;&#160;"type": "LinearWiggleDisplay",&#10;&#160;&#160;"rows": { "colors": { "tumor": "#b2182b" } }&#10;}</code></pre></dialog></span> |
| <span id="slot-fetchsizelimit">**fetchSizeLimit**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>5000000</code> | The feature display's budget: a quantitative track over a tabix or bigBed feature file reads the same bytes a feature track would, and draws them as one bar each. A bigWig answers no estimate and is never asked.<br>_advanced_ |
| <span id="slot-encoding">**encoding**</span><br>[WiggleEncoding](../wiggleencoding) | The channels the marks paint through. `encoding.color` is one CSS color in `value`, the score through a `scale` — `threshold` for solid bands, `linear` for a gradient — or `source`, each subtrack in its row color. Unset, it colors by `source` on bars, points and lines, so a subtrack with no color draws the pos/neg pair about the `origin`, and a heatmap fades to that pair from white there. `encoding.y` is the field plotted and the value axis it is drawn through: `field`, `scale`, `axis` and `rules`. `encoding.size` is a point's diameter and `encoding.strokeWidth` a line's width, in px. The row axis is `rows.axis`.<br><span class="cell-more"><button type="button" class="cell-more-trigger">example</button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{&#10;&#160;&#160;"type": "LinearWiggleDisplay",&#10;&#160;&#160;"encoding": { "color": { "scale": { "type": "threshold", "domain": [2] } } }&#10;}</code></pre><pre><code>{&#10;&#160;&#160;"type": "LinearWiggleDisplay",&#10;&#160;&#160;"encoding": { "y": { "rules": [{ "value": 30, "label": "2 copies" }, 15] } }&#10;}</code></pre></dialog></span> |
| <span id="slot-data">**data**</span><br>[WiggleData](../wiggledata) | What the fetch reads, a [](/docs/config/wiggledata) object: `resolution` is the points per pixel asked of a tiered file. |
| <span id="slot-legend">**legend**</span><br>[Legend](../legend) | The key: density's score color ramp, a threshold's bands, or the source colors where several share one plot. |
| <span id="slot-height">**height**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>100</code> | default height for the track |
| <span id="slot-forceload">**forceLoad**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | Declarative equivalent of the "Force load" button on the "too much data" banner: when true the display always renders, however large the region or dense the features. Off by default (the gate guards against huge downloads). Set it on a view with no user interaction, such as an embedded or notebook view or a screenshot, where the region is known and should draw without a click.<br>_advanced_ |
| <span id="slot-origin">**origin**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>0</code> | The value bars grow from and a line drops to across a gap; a threshold color scale with no `domain` cut splits its two colors there |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `maxFeatureScreenDensity` | ignored |
| `maxDisplayedBpPerPx` | ignored |
| `mouseover` | ignored |
| `jexlFilters` | ignored |
| `displayCrossHatches` | moved to `encoding.y.axis.grid` |
| `minimalTicks` | ignored |
| `scaleType` | moved to `encoding.y.scale.type` |
| `autoscale` | moved to `encoding.y.scale.fenceQuantile` |
| `minScore` | moved to `encoding.y.scale.domainMin` |
| `maxScore` | moved to `encoding.y.scale.domainMax` |
| `numStdDev` | ignored |
| `inverted` | ignored |
| `renderers` | moved to `encoding.color.value`, `encoding.y.field`, `mark.extent` |
| `defaultRendering` | moved to `mark.interpolate`, `mark.type`, `rows.field` |
| `rendererTypeNameState` | moved to `mark.type` |
| `scale` | moved to `encoding.y.scale.type` |
| `constraints` | moved to `encoding.y.scale.domainMax`, `encoding.y.scale.domainMin` |
| `color` | moved to `encoding.color.value` |
| `posColor` | moved to `encoding.color.scale.range` |
| `negColor` | moved to `encoding.color.scale.range` |
| `summaryScoreMode` | moved to `encoding.y.field`, `mark.extent` |
| `resolution` | moved to `data.resolution` |
| `showSidebar` | moved to `encoding.y.axis.show`, `legend.show` |
| `layout` | moved to `rows.colors`, `rows.sort` |
| `clusterTree` | moved to `rows.tree` |
| `subtreeFilter` | moved to `rows.kept` |
| `treeAreaWidth` | moved to `rows.axis.width` |
| `showTreeSetting` | moved to `rows.axis.tree` |
| `showSidebarLabelsSetting` | moved to `rows.axis.labels` |
