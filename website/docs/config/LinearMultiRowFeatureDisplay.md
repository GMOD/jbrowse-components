---
id: linearmultirowfeaturedisplay
title: LinearMultiRowFeatureDisplay
description: "Colored features in stacked rows, one row per value of a feature attribute: a chromosome painting, an ancestry painting, a chromatin-state track per cell type."
sidebar_label: Display -> LinearMultiRowFeatureDisplay
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `marks` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/marks/src/LinearMultiRowFeatureDisplay/configSchema.ts).

Colored features in stacked rows, one row per value of a feature
attribute: a chromosome painting, an ancestry painting, a chromatin-state
track per cell type. It is the mark display with a `rect` per feature as
its plot, so every mark, scale, facet and row setting applies. The mark
settings it shares with `LinearMarkDisplay` are experimental in v5 and may
change.

It draws what the config states and saves no guess. Rows: one per value
of `rows.field`, whose declared default is `type`, so a GFF3 draws a row per
feature type and a ClinVar bigBed a row per variant type. `rows: 'sample'`
or `rows: { field: 'sample', ... }` overrides it, as the examples write, and
`rows: ''` is one row. Where no feature in view carries the field in force,
as a plain BED carries no `type`, the features draw in the one row of no
value and the display opens the track menu's One row per picker once,
listing the attributes the features in view carry. Color: a stated `rows.colors` entry, else each feature's own BED
color (`itemRgb`, a bigBed's `reserved`, a BED9's ninth column), else the
default; a placeholder `0` or `0,0,0` reads as no color. A key appears only
where a color names its values: a field, or an identity scale's `domain`
and `names`, as the second example writes. Shape: one `rect` per feature;
"Edit plot..." offers a BED12 row's blocks joined by a line, and a
transcript with its protein domains over it.

## Example usage

A custom BED with a column naming each row, its columns named by a
`#`-prefixed header line (tab-separated, shown space-aligned):

```text
#chrom  start    end      name  sample
chr1    0        2000000  seg1  HG00096
chr1    2000000  5500000  seg2  HG00096
chr1    0        3500000  seg3  HG00097
```

Paint one row per `sample`, pinning each row's color in `rows.colors` and fixing
HG00097 above HG00096 regardless of file order:

```js
{
  type: 'FeatureTrack',
  trackId: 'ancestry_painting',
  name: 'Ancestry painting',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BedTabixAdapter',
    uri: 'https://example.com/painting.bed.gz',
  },
  displays: [
    {
      type: 'LinearMultiRowFeatureDisplay',
      rows: {
        field: 'sample',
        sort: ['HG00097', 'HG00096'],
        colors: { HG00096: '#4e79a7', HG00097: '#f28e2b' },
      },
    },
  ],
}
```

The `rows` shorthand, a row per `sample`, and each feature in its file's
BED color, with a key naming three of them;
where black is a color the file means, the written identity scale also
paints `0,0,0` as black:

```js
{
  type: 'LinearMultiRowFeatureDisplay',
  rows: 'sample',
  encoding: {
    color: {
      scale: {
        type: 'identity',
        domain: ['rgb(227,26,28)', 'rgb(31,120,180)', 'rgb(170,170,170)'],
        names: ['Maternal', 'Paternal', 'Unknown'],
      },
    },
  },
}
```

One row, written so the `type` default does not split the features:

```js
{ type: 'LinearMultiRowFeatureDisplay', rows: '' }
```

## Related links

- **Adapter:** [BedAdapter](../bedadapter)
- **Adapter:** [BedTabixAdapter](../bedtabixadapter)
- **Adapter:** [BigBedAdapter](../bigbedadapter)
- **Adapter:** [CrisprGuideAdapter](../crisprguideadapter)
- **Adapter:** [FromConfigAdapter](../fromconfigadapter)
- **Adapter:** [GenbankAdapter](../genbankadapter)
- **Adapter:** [Gff3Adapter](../gff3adapter)
- **Adapter:** [Gff3TabixAdapter](../gff3tabixadapter)
- **Adapter:** [GtfAdapter](../gtfadapter)
- **Adapter:** [GtfTabixAdapter](../gtftabixadapter)
- **Adapter:** [NCListAdapter](../nclistadapter)
- **Adapter:** [SequenceSearchAdapter](../sequencesearchadapter)
- **Adapter:** [SPARQLAdapter](../sparqladapter)
- **State model:** [runtime API](../../models/linearmultirowfeaturedisplay)
- **Base config:** [LinearMarkDisplay](../linearmarkdisplay)

## Color channels

<!-- prettier-ignore -->
| Setting | Page | `scale.type` | Preset fields |
| --- | --- | --- | --- |
| `marks.encoding.color` | [](/docs/config/markcolor#preset-fields) | ordinal, linear, log, symlog, threshold, identity | `strand`, `svType`, `impact`, `gieStain`, `score` |
| `encoding.color` | [](/docs/config/markcolor#preset-fields) | ordinal, linear, log, symlog, threshold, identity | `strand`, `svType`, `impact`, `gieStain`, `score` |

## Config slots

Display slots go on a display entry: `"displays": [{ "type": "LinearMultiRowFeatureDisplay", ... }]`, or in the track's [`displayDefaults`](/docs/config_guides/tracks#configuring-displays), which routes each setting to every display of the track whose slot takes it. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-fetchsizelimit">**fetchSizeLimit**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>5000000</code> | The bytes a region may download before the display asks first: a painting's rows stack many features over each base.<br>_advanced_ |
| <span id="slot-marks">**marks**</span><br>[list of Mark entries](#slot-marksencodingshapevalue) | The plot, as `LinearMarkDisplay` reads it: unwritten, a `rect` per feature. |
| <span id="slot-rows">**rows**</span><br>[MultiRowRows](../multirowrows) | The rows, a [MultiRowRows](../multirowrows): a row per value of `field`, `type` unless written, and `''` for one row. |
| <span id="slot-tooltip">**tooltip**</span><br>[MultiRowTooltip](../multirowtooltip) | The box hovering a feature opens, a [MultiRowTooltip](../multirowtooltip): its first line names the feature, its name else its ID, unless `field` says otherwise. |
| <span class="slot-group">Inherited from [LinearMarkDisplay](../linearmarkdisplay)</span> | <span class="slot-group-count">36 slots</span> |
| <span id="slot-marksencodingshapevalue">**marks.encoding.shape.value**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('circle', 'triangle-down', 'diamond', 'square') = <code>'circle'</code> | `circle`, `triangle-down`, `diamond` or `square`, or a jexl callback over `feature` returning one, for a point mark whose shape is not a scale.<br>_callback args:_ `feature` |
| <span id="slot-marksencodingshapefield">**marks.encoding.shape.field**</span><br>[`featureField`](/docs/config_guides/slot_types#featurefield) = <code>''</code> | The feature field an ordinal scale reads, or a jexl expression over `feature`, which is slower per feature. |
| <span id="slot-marksencodingshapescale">**marks.encoding.shape.scale**</span><br>[MarkShapeScale sub-schema](#slot-marksencodingshapescaletype) | How the field's values map to shapes, Vega-Lite's scale object. |
| <span id="slot-marksencodingshapescaletype">**marks.encoding.shape.scale.type**</span><br>[`maybeStringEnum`](/docs/config_guides/slot_types#the-maybe-types) ('ordinal') | `ordinal` assigns each distinct value of `field` a shape from `range`. Unset beside a `field`, it is `ordinal`. |
| <span id="slot-marksencodingshapescalerange">**marks.encoding.shape.scale.range**</span><br>[`stringEnumArray`](/docs/config_guides/slot_types#stringenumarray) ('circle', 'triangle-down', 'diamond', 'square') = <code>[]</code> | The shape names an ordinal scale assigns, in order. When empty, the scale uses `circle`, `triangle-down` and `diamond`. `square` is used only if listed. |
| <span id="slot-marksencodingshapescaledomain">**marks.encoding.shape.scale.domain**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | The values in legend order, walking `range` from the first entry; left empty, each value's shape is computed from the value, so every region agrees. |
| <span id="slot-marksencodingshapescalenames">**marks.encoding.shape.scale.names**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | The key's name for each `domain` value, one each in order; a value past the end of the list shows its name. |
| <span id="slot-marksencodingshapelegend">**marks.encoding.shape.legend**</span><br>[MarkShapeLegend sub-schema](#slot-marksencodingshapelegendtitle) | The key this channel's scale draws. |
| <span id="slot-marksencodingshapelegendtitle">**marks.encoding.shape.legend.title**</span><br>[`maybeString`](/docs/config_guides/slot_types#the-maybe-types) | The heading of the key an ordinal scale draws, naming what the shape marks. Unset, the key is titled with `field`; `""` is a key with no title. |
| <span id="slot-marksencodingshapelegendvalues">**marks.encoding.shape.legend.values**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | The values the key lists, in this order; empty lists every value the loaded regions met. A value left out still takes its shape. |
| <span id="slot-marksencodingshapelegendinvalid">**marks.encoding.shape.legend.invalid**</span><br>[`maybeString`](/docs/config_guides/slot_types#the-maybe-types) | The key's name for a feature with nothing in `field`; unset is "(no value)", as a color's `legend.invalid` names the records its `scale.invalid` colors. |
| <span id="slot-marksencodingtextvalue">**marks.encoding.text.value**</span><br>[`maybeString`](/docs/config_guides/slot_types#the-maybe-types) | The text every instance prints, while no `field` is written. |
| <span id="slot-marksencodingtextfield">**marks.encoding.text.field**</span><br>[`featureField`](/docs/config_guides/slot_types#featurefield) = <code>''</code> | The feature field, or jexl expression over `feature`, each instance prints; empty with no `value` reads `name`. A feature with nothing there prints nothing. |
| <span id="slot-marksencodingx">**marks.encoding.x**</span><br>[`featureField`](/docs/config_guides/slot_types#featurefield) = <code>'start'</code> | The feature field, or jexl expression over `feature`, giving the mark's left edge in bp. |
| <span id="slot-marksencodingx2">**marks.encoding.x2**</span><br>[MarkLocus](../marklocus) | The feature field, or jexl expression, giving the mark's right edge in bp, or for a link its far foot: an object naming the field holding the foot's sequence beside the one holding its position, where a mate may lie on another sequence. Left at `end` behind a `mate` step, it is the other end the step found. |
| <span id="slot-marksencodingy">**marks.encoding.y**</span><br>[`featureField`](/docs/config_guides/slot_types#featurefield) = <code>''</code> | The feature field, or jexl expression over `feature`, plotted on the score axis. A feature whose value is not a finite number is skipped. When empty, the field is the one the steps before this mark's encode produce: a `coverage` step's depth, or the single output of an `aggregate` with one op. A bar or point with neither draws nothing and the track shows a corner notice, while a text with neither stands at the apex of a link drawn between its two ends, or in the middle of its band where none is. The scale it is read through is the display's `encoding.y`. |
| <span id="slot-marksencodingrow">**marks.encoding.row**</span><br>[`featureField`](/docs/config_guides/slot_types#featurefield) = <code>''</code> | The feature field, or jexl expression, naming the band the mark stands in, an integer from 0; a feature with nothing there sits on band 0. Empty reads the field the last `pileup` before this mark's encode wrote, this mark's own, the facet's or the display's, and puts every mark on one band across the whole plot where none packs. |
| <span id="slot-marksencodingcolor">**marks.encoding.color**</span><br>[MarkColor](../markcolor) | The mark's color: a field through an ordinal or continuous `scale`, written bare or as an object, or a constant `{ value }`, a CSS color or a jexl callback returning one. `legend` shapes the key the scale draws. |
| <span id="slot-marksencodingshape">**marks.encoding.shape**</span><br>[MarkShape sub-schema](#slot-marksencodingshapevalue) | For a point mark: a field through an ordinal scale over `circle`, `triangle-down` and `diamond`, written bare or as an object, or a constant `{ value }`, one of those names, `square`, or a jexl callback returning one. `legend` shapes the key the scale draws. |
| <span id="slot-marksencodingtext">**marks.encoding.text**</span><br>[MarkText sub-schema](#slot-marksencodingtextvalue) | For a text mark: what it prints, the `field` it reads, written bare or as an object, or a constant `{ value }` printed at every instance. |
| <span id="slot-marksencodingsize">**marks.encoding.size**</span><br>[MarkSize](../marksize) | A point's diameter in px. The track menu's Point size writes every point mark's number. It is a px diameter, not Vega-Lite's area. |
| <span id="slot-marksencodingstrokewidth">**marks.encoding.strokeWidth**</span><br>[MarkSize](../marksize) | A stroked mark's width in px, Vega-Lite's stroke width: a rule's or a line's thickness, or a link's stroke; a field, which a link alone reads, goes through a linear or log `scale` into a width, `scale.range` the px at each end of the domain. |
| <span id="slot-marksmark">**marks.mark**</span><br>[MarkDef](../markdef) | What the mark draws, a [](/docs/config/markdef) object or its `type` alone: `bar`, `point`, `rule`, `line`, `rect`, `text` or `link`, with the members one type reads, a line's or a link's `interpolate`, a rect's `height`, a line's `gapBp` and a link's `bandPosition`. |
| <span id="slot-marksencoding">**marks.encoding**</span><br>[MarkEncoding sub-schema](#slot-marksencodingshapevalue) | The feature field each of the mark's channels reads. Every channel has a default, so `{}` draws a bar from `start` to `end` with no value. |
| <span id="slot-markstransform">**marks.transform**</span><br>[list of MarkTransform entries](../marktransform) | Steps over the region's features before this mark encodes them, in order, after the display's own `transform`, and over each section alone under a facet. A `bin` then an `aggregate` grouped by `start` and `end` is a density: `count` per bin, which the mark plots as `y` unless its encoding names another field. |
| <span id="slot-marksfilter">**marks.filter**</span><br>[list of FieldPredicate entries](../fieldpredicate) | The records this mark draws, a list of [](/docs/config/fieldpredicate) entries each must pass, tested after this mark's own `transform`, so it reads the fields those steps write; the display's `filter` has already kept the features every mark draws. A threshold for drawing one layer's records is its filter, where a jexl `filter` step stays the tool for a cut partway through the steps. |
| <span id="slot-marksminbpperpx">**marks.minBpPerPx**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>0</code> | The mark draws when the view's bp per px is at least this value. 0 sets no bound. With `maxBpPerPx` on another mark, one config shows a density zoomed out and the features zoomed in. |
| <span id="slot-marksmaxbpperpx">**marks.maxBpPerPx**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>0</code> | The mark draws only when the view is zoomed in past this, in bp per px. 0 sets no bound. |
| <span id="slot-transform">**transform**</span><br>[list of MarkTransform entries](../marktransform) | Steps over the region's features before the facet splits them and before any mark's own, after `filter`: where a field the facet reads is made, such as a formula lifting a read's tag. |
| <span id="slot-facet">**facet**</span><br>[MarkFacet](../markfacet) | Labelled sections, one per value of a field, each as tall as its steps pack it: `"tags.HP"`, or `{ field, sort, transform }` with the order the sections stack in and the steps each runs before any mark's, a per-section `pileup` among them. A chip names each section and hides it. Split after `transform` and before any mark's own steps. Beside `rows`, a facet on a row attribute stacks the rows in labelled bands instead, each band's rows in their arranged order: the `group` `rows.groups` writes, or on a BED, multi-BigWig or MAF adapter with a `samplesTsvLocation`, any field but the rows' own, read as a column of that table. |
| <span id="slot-encoding">**encoding**</span><br>[MarkDisplayEncoding](../markdisplayencoding) | The display-level [MarkDisplayEncoding](../markdisplayencoding), shared by all marks. `y` is the [YChannel](../ychannel) that every mark's `encoding.y` uses, and it names no field because each mark sets its own. `color` is the default color for any mark whose `encoding.color` is unset, as a ggplot2 layer inherits the plot's aesthetics. `encoding.y.axis` is the value axis; the row axis is `rows.axis`.<br><span class="cell-more"><button type="button" class="cell-more-trigger">example</button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ encoding: { y: { scale: { type: 'log' }, axis: { title: 'depth' } } } }</code></pre></dialog></span> |
| <span id="slot-origin">**origin**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>0</code> | The value bars grow from and a line drops to across a gap. The axis reaches it whenever a bar draws, unless a log scale cannot. |
| <span id="slot-legend">**legend**</span><br>[Legend](../legend) | The key for every mark whose color or shape is a scale; `show` defaults to on. |
| <span id="slot-filter">**filter**</span><br>[list of FieldPredicate entries](../fieldpredicate) | The features the display draws, a list of [](/docs/config/fieldpredicate) entries a feature must all pass: a field of the feature's own (`{ field: "score", gte: 5 }`) or a `jexl:` expression that must hold. |
| <span id="slot-height">**height**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>150</code> | default height for the track |
| <span id="slot-forceload">**forceLoad**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | Declarative equivalent of the "Force load" button on the "too much data" banner: when true the display always renders, however large the region or dense the features. Off by default (the gate guards against huge downloads). Set it on a view with no user interaction, such as an embedded or notebook view or a screenshot, where the region is known and should draw without a click.<br>_advanced_ |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `maxFeatureScreenDensity` | ignored |
| `maxDisplayedBpPerPx` | ignored |
| `mouseover` | ignored |
| `jexlFilters` | moved to `filter` |
