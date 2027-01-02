---
id: linearvariantdisplay
title: LinearVariantDisplay
description: "Draws a VariantTrack: its records, stacked as a feature track stacks them (records), over one genotype row per sample or per phased haplotype (genotypes)."
sidebar_label: Display -> LinearVariantDisplay
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `variants` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/variants/src/LinearVariantDisplay/configSchema.ts).

Draws a `VariantTrack`: its records, stacked as a feature track stacks
them (`records`), over one genotype row per sample or per phased haplotype
(`genotypes`). A VCF with no samples draws its records alone. The
default display of a `VariantTrack`.

## Example usage

Minimal `VariantTrack` config. See the
[variant track guide](/docs/config_guides/variant_track) for all options:

```js
{
  type: 'VariantTrack',
  trackId: 'cohort',
  name: 'Cohort variants',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'VcfTabixAdapter',
    uri: 'https://example.com/cohort.vcf.gz',
  },
}
```

Preloading sample metadata: point the adapter's `samplesTsvLocation` at a TSV
whose first column is the sample name and whose other columns are per-sample
attributes (e.g. `population`), then `rows.color` one of those attributes to
color the sidebar rows on load. This is the 1000 Genomes "colored by
population" demo config:

```js
{
  type: 'VariantTrack',
  trackId: 'cohort',
  name: 'Cohort variants',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'VcfTabixAdapter',
    uri: 'https://example.com/cohort.vcf.gz',
    samplesTsvLocation: { uri: 'https://example.com/samples.tsv' },
  },
  displays: [
    {
      type: 'LinearVariantDisplay',
      height: 800,
      rows: { color: 'population' },
    },
  ],
}
```

Phased haplotype rows, one per haplotype of each sample, named
`HG002 HP1`, `HG002 HP2`. A sample's name stands for its haplotype rows,
so the order below puts both of HG002's rows first:

```js
{
  type: 'VariantTrack',
  trackId: 'cohort',
  name: 'Cohort variants',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'VcfTabixAdapter',
    uri: 'https://example.com/cohort.vcf.gz',
  },
  displays: [
    {
      type: 'LinearVariantDisplay',
      height: 400,
      rows: { field: 'haplotype', sort: ['HG002'] },
    },
  ],
}
```

One equal-width column per variant, tied to the genome by connector lines,
for reading a genotype pattern across variants too close together to
separate at their positions:

```js
{
  type: 'LinearVariantDisplay',
  variantLayout: 'columns',
}
```

## Related links

- **Adapter:** [BcfAdapter](../bcfadapter)
- **Adapter:** [BedpeAdapter](../bedpeadapter)
- **Adapter:** [SplitVcfTabixAdapter](../splitvcftabixadapter)
- **Adapter:** [StarFusionAdapter](../starfusionadapter)
- **Adapter:** [VcfAdapter](../vcfadapter)
- **Adapter:** [VcfTabixAdapter](../vcftabixadapter)
- **State model:** [runtime API](../../models/linearvariantdisplay)
- **Base config:** [BaseLinearDisplay](../baselineardisplay)

## Color channels

<!-- prettier-ignore -->
| Setting | Page | `scale.type` | Preset fields |
| --- | --- | --- | --- |
| `encoding.color` | [](/docs/config/variantcellcolor#preset-fields) | ordinal, threshold, linear, log, symlog, identity | `strand`, `svType`, `impact`, `gieStain`, `score` |

## Config slots

Display slots go on a display entry: `"displays": [{ "type": "LinearVariantDisplay", ... }]`, or in the track's [`displayDefaults`](/docs/config_guides/tracks#configuring-displays), which routes each setting to every display of the track whose slot takes it. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-height">**height**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | Height in pixels of the whole track, drag-resizable. While genotype rows draw, the bands above them come out of it (the records band and its 20 px chip strip, or in columns the connectors) and the rows take the rest, dividing it while row height is on auto-fit. With `genotypes.show` off the track is the records band and its chip strip, and `height` waits for the rows' return. With no rows to draw (no samples, or one with `genotypes.show` unset) it is the height of the records. Unset, a VCF with genotype rows takes 390, and one with none opens once at its records' stack, up to 200. One too large to draw holds 100 until its records land. A circular view's ring sets its own height |
| <span id="slot-variantlayout">**variantLayout**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('genomic', 'columns') = <code>'genomic'</code> | `'genomic'` draws each variant across the bases it covers; `'columns'` draws one equal-width column per variant in view, with a line tying each column to its position. Columns keep variants a few bases apart readable at any zoom, at the cost of their lengths. Columns lay out genotype rows: with none drawing (a VCF with no samples, or `genotypes.show` off) the records draw at their genomic positions. The LD display takes the same slot for the same choice. |
| <span id="slot-connectors">**connectors**</span><br>[VariantConnectors sub-schema](#slot-connectorsshow) | The band of connector lines tying each column to its genomic position, above the columns: `show` and `height`, taken from the genotype rows' height. Drawn in the `'columns'` layout only. |
| <span id="slot-connectorsshow">**connectors.show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | draw the connector lines above the columns |
| <span id="slot-connectorsheight">**connectors.height**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>20</code> | height of the connector band in pixels, taken from the genotype rows'; its seam drag writes it |
| <span id="slot-filter">**filter**</span><br>[list of FieldPredicate entries](../fieldpredicate) | The variants the display draws, a list of [](/docs/config/fieldpredicate) entries a site must all pass: a field of the record's own, a `jexl:` expression that must hold, `minorAlleleFrequency`, the share of its called alleles the second most frequent one makes up, and `missingness`, the share of its alleles uncalled. `[{ field: "minorAlleleFrequency", gte: 0.05 }]` drops the rare variants. A site no sample calls draws its record, and a no-call cell where a sample writes `./.`; a `minorAlleleFrequency` or `missingness` entry drops it from a VCF with samples, and the columns layout always does. |
| <span id="slot-rows">**rows**</span><br>[VariantRows](../variantrows) | What one row is, `rows.field`: a sample, or with `'haplotype'` one phased haplotype of one, named `"<sample> HP1"`, `"HP2"`. The rest of the object is the arrangement a reader gives the rows, each member by row name, where a sample's name stands for its haplotype rows. The samples `sort` lists come first and the rest keep the file's order; a facet groups within it. `rows.step` is the row height. |
| <span id="slot-tooltip">**tooltip**</span><br>[SampleTooltip sub-schema](#slot-tooltipshow) | The hover tooltip naming the record under the pointer, and over a genotype cell its genotype and sample too. Off, the crosshairs, the highlighted cell or record and the cross-display `session.hovered` channel stay. The record's line in it is `records.tooltip.field`. |
| <span id="slot-tooltipshow">**tooltip.show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | show the hover tooltip over the records and the genotype rows; the crosshairs and the hover highlight stay either way |
| <span id="slot-encoding">**encoding**</span><br>[VariantCellEncoding](../variantcellencoding) | The channels the records and the genotype cells share: `encoding.color`, the hue of every record and of every cell with an alt allele. |
| <span id="slot-legend">**legend**</span><br>[Legend](../legend) | The floating key over the display. It is clipped to the display's own bounds, so turn it off to size a short display to its rows rather than to its key. |
| <span id="slot-facet">**facet**</span><br>[Facet](../facet) | A sample-metadata attribute (a column in the adapter's samplesTsvLocation, e.g. `"population"`) whose values each take a band of rows; or `{ field, sort }`, the listed values banding first and the rest sorted. Unset, the rows keep their existing order.<br><br>The band is applied when the rows are read, over whatever order the reader has arranged, so a drag that moves a sample into another band snaps back while this is set. Each band is labelled beside the tree and draws the clade of the cluster tree whose leaves are exactly its rows; a clustering run under bands clusters each band apart. |
| <span id="slot-records">**records**</span><br>[RecordsBand](../recordsband) | The records, stacked as a feature track stacks them, an SV colored by its type. `show` (default on), `height`, the band's height over the rows, `labels`, and a feature track's record settings: `compactness`, `collapsed`, `mark`, `facet`, `maxFeatureScreenDensity` and `tooltip.field`. |
| <span id="slot-genotypes">**genotypes**</span><br>[Genotypes sub-schema](#slot-genotypesshow) | The genotype rows: `show` and `reference.show`. A cell with an alt allele paints its hue lightened by its dosage, the share of its called alleles that are non-reference, so a homozygote paints the hue itself and a heterozygote a lighter version of it. Unset, a VCF with two or more samples draws its rows, and a one-sample VCF, a call set, draws as one with no samples does: the records alone, every one the filter admits, sized by `heightMode`. Off, the display reads no genotypes and the track is the records band, every record the filter admits, at the band's `records.height`, with a chip that brings the rows back.<br><span class="cell-more"><button type="button" class="cell-more-trigger">example</button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{&#10;&#160;&#160;type: 'LinearVariantDisplay',&#10;&#160;&#160;genotypes: { reference: { show: true } },&#10;}</code></pre></dialog></span> |
| <span id="slot-genotypesshow">**genotypes.show**</span><br>[`maybeBoolean`](/docs/config_guides/slot_types#the-maybe-types) | draw a row per sample. Unset, a VCF with two or more samples draws its rows and a one-sample VCF draws its records alone, as one with no samples does; off, the track is the records band alone |
| <span id="slot-genotypesreference">**genotypes.reference**</span><br>[GenotypeReference sub-schema](#slot-genotypesreferenceshow) | The cells of reference calls. Off, the default, the rows are filled grey and only alt and no-call cells draw over them, so an alt allele under a long reference call stays visible; on, each reference call draws as a cell of its own. At genomic positions only: columns draw every reference cell. |
| <span id="slot-genotypesreferenceshow">**genotypes.reference.show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | draw each reference call as a cell; off, the rows are filled grey and only alt and no-call cells draw over them |
| <span id="slot-heightmode">**heightMode**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('fixed', 'grow', 'fit') = <code>'fit'</code> | Track-sizing strategy while the records are the display (no samples, or one with `genotypes.show` unset), as on a feature track: `fit` keeps the track height and gives up labels, then squeezes the records; `fixed` keeps the track height at full record size; `grow` sizes the track to its records up to `growMaxHeight`. Otherwise it changes nothing: while genotype rows draw the track is `height`, and with them hidden it is the records band and its chip strip |
| <span id="slot-growmaxheight">**growMaxHeight**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>800</code> | Ceiling in pixels for `heightMode: 'grow'`<br>_advanced_ |
| <span class="slot-group">Inherited from [BaseLinearDisplay](../baselineardisplay)</span> | <span class="slot-group-count">2 slots</span> |
| <span id="slot-fetchsizelimit">**fetchSizeLimit**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>1000000</code> | bytes a region may fetch before the display asks first. A limit written here wins over the adapter's own `fetchSizeLimit`; at this default, the adapter's applies where it has one<br>_advanced_ |
| <span id="slot-forceload">**forceLoad**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | Declarative equivalent of the "Force load" button on the "too much data" banner: when true the display always renders, however large the region or dense the features. Off by default (the gate guards against huge downloads). Set it on a view with no user interaction, such as an embedded or notebook view or a screenshot, where the region is known and should draw without a click.<br>_advanced_ |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `maxFeatureScreenDensity` | moved to `records.maxFeatureScreenDensity` |
| `maxDisplayedBpPerPx` | ignored |
| `mouseover` | moved to `records.tooltip.field` |
| `jexlFilters` | moved to `filter` |
| `renderer` | moved to `encoding.color.value` |
| `displayMode` | moved to `records.collapsed`, `records.compactness` |
| `featureHeight` | moved to `records.mark.height` |
| `showLabels` | moved to `records.labels.name.show` |
| `showDescriptions` | moved to `records.labels.description.show` |
| `color1` | moved to `encoding.color.value` |
| `maxHeight` | ignored |
| `renderingMode` | moved to `rows.field` |
| `showSidebarLabels` | moved to `rows.axis.labels` |
| `showTree` | moved to `rows.axis.tree` |
| `showReferenceAlleles` | moved to `genotypes.reference.show` |
| `colorBy` | moved to `rows.color` |
| `autoscale` | ignored |
| `minScore` | ignored |
| `maxScore` | ignored |
| `scaleType` | ignored |
| `inverted` | ignored |
| `numStdDev` | ignored |
| `minimalTicks` | ignored |
| `minorAlleleFrequencyFilter` | moved to `filter` |
| `layout` | moved to `rows.sort` |
| `clusterTree` | moved to `rows.tree` |
| `subtreeFilter` | moved to `rows.kept` |
| `treeAreaWidth` | moved to `rows.axis.width` |
| `showTreeSetting` | moved to `rows.axis.tree` |
| `showSidebarLabelsSetting` | moved to `rows.axis.labels` |
| `jexlFiltersSetting` | moved to `filter` |
| `renderingModeSetting` | moved to `rows.field` |
| `lineZoneHeight` | moved to `connectors.height` |
| `minorAlleleFrequencyFilterSetting` | ignored |
| `referenceDrawingModeSetting` | moved to `genotypes.reference.show` |
| `rowHeightMode` | moved to `rows.step` |
| `trackDisplayMode` | moved to `records.collapsed`, `records.compactness` |
| `trackShowLabels` | moved to `records.labels.name.show` |
| `trackShowDescriptions` | moved to `records.labels.description.show` |
