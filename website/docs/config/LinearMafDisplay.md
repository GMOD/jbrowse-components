---
id: linearmafdisplay
title: LinearMafDisplay
description: "The display for a MafTrack: one row per aligned species, with a conservation summary above them."
sidebar_label: Display -> LinearMafDisplay
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `maf` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/maf/src/LinearMafDisplay/configSchema.ts).

The display for a `MafTrack`: one row per aligned species, with a
conservation summary above them. The slots are show/hide defaults and band
sizes; the bands and overlays derive from the alignment and toggle from the
track menu.

## Example usage

Set through the track's `displayDefaults`, so the track opens in this state
for every viewer.

```js
{
  type: 'MafTrack',
  trackId: 'multiz_example',
  name: 'Multiz alignment',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BigMafAdapter',
    bigBedLocation: { uri: 'https://example.com/multiz.bb' },
    samples: ['hg38', 'panTro6', 'rheMac10', 'mm39'],
  },
  displayDefaults: {
    height: 400,
    conservation: { show: true, height: 40 },
    rows: { axis: { labels: true } },
  },
}
```

## Related links

- **Adapter:** [BgzipMafAdapter](../bgzipmafadapter)
- **Adapter:** [BgzipTaffyAdapter](../bgziptaffyadapter)
- **Adapter:** [BigMafAdapter](../bigmafadapter)
- **Adapter:** [MafTabixAdapter](../maftabixadapter)
- **State model:** [runtime API](../../models/linearmafdisplay)
- **Base config:** [BaseLinearDisplay](../baselineardisplay)

## Color channels

<!-- prettier-ignore -->
| Setting | Page | `scale.type` | Preset fields |
| --- | --- | --- | --- |
| `encoding.color` | [](/docs/config/mafcolor#preset-fields) | fixed by the field | `identity`, `refNameRank` |

## Config slots

Display slots go on a display entry: `"displays": [{ "type": "LinearMafDisplay", ... }]`, or in the track's [`displayDefaults`](/docs/config_guides/tracks#configuring-displays), which routes each setting to every display of the track whose slot takes it. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-fetchsizelimit">**fetchSizeLimit**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>5000000</code> | The bytes a region may cost before the display stops and offers to load it anyway, the whole budget since no MAF adapter declares a `fetchSizeLimit`. 5 MB (5,000,000 bytes), as `LinearBasicDisplay` uses, because the index estimate is block-granular.<br>_advanced_ |
| <span id="slot-encoding">**encoding**</span><br>[MafEncoding](../mafencoding) | The channels the aligned cells paint through: `encoding.color`, the field that colors them (see [MafColor](../mafcolor)), and `encoding.y`, the field a row's bar height shows.<br><span class="cell-more"><button type="button" class="cell-more-trigger">example</button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ encoding: { color: 'identity' } }</code></pre></dialog></span> |
| <span id="slot-rows">**rows**</span><br>[RowArrangement](../rowarrangement) | The arrangement a reader gives the species rows, each member by row name. `sort` is the row order: the guide tree turns to it while some rotation lists the species in that order; otherwise the tree hides, the listed species lead and the rest keep adapter order. `labels`, `tree` and `kept` are what the arrangement drawer, a clustering run and a focus write. The adapter's guide tree is never written here. `rows.axis` is the guide down their left, the species tree and names, with no `grid`: the rows keep a gap instead. `rows.colors` pins a species row's color, drawn as the bar beside its label over the color the adapter's `samples` entry gives it; a copy row (`mm10~2`, where a block aligns a species twice) takes its species'. A row is always a species, so `rows` takes no `field`.<br><br>An attribute of the species, an extra key of its `samples` entry or a column of the adapter's `samplesTsvLocation` table such as `clade`, colors the label bar through `color`, draws as a color column beside the labels through `annotations`, follows each label through `subtitle`, and chooses the species through `filter`. A species that `filter`, `kept` or `hidden` leaves out also leaves the coverage and conservation bands, the reference included, where `alignments.reference.show: false` only stops drawing the reference.<br><span class="cell-more"><button type="button" class="cell-more-trigger">example</button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ rows: { sort: ['mm10'], labels: { mm10: 'Mouse' } } }</code></pre><pre><code>{ rows: { colors: { mm10: '#f28e2b' } } }</code></pre><pre><code>{ rows: { annotations: ['clade', 'lifestyle'], subtitle: 'clade' } }</code></pre><pre><code>{ rows: { filter: [{ field: 'clade', noneOf: ['I'] }] } }</code></pre></dialog></span> |
| <span id="slot-legend">**legend**</span><br>[Legend](../legend) | The color key for the active row rendering: codon-change categories, source-chromosome ranks, the identity ramp and the CDS frame swatches. A constant fill and the bases have nothing to key. |
| <span id="slot-coverage">**coverage**</span><br>[CoverageBand](../coverageband) | The coverage band: `show`, `height`, `encoding.y`, `interbase` and `alleles`, as the alignments display spells it. |
| <span id="slot-alignments">**alignments**</span><br>[MafAlignments](../mafalignments) | The per-species rows, which take the height the bands above them leave: `show`, `mark.height.band`, and the `inversions`, `frames` and `reference` parts. |
| <span id="slot-conservation">**conservation**</span><br>[MafConservation](../mafconservation) | The band of identity to the reference: `show` (default off), `height`, `unit`, `base` or `codon`, and `encoding.y`, the identities its axis runs between. |
| <span id="slot-height">**height**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>300</code> | display height in pixels, the bands above the rows included; the rows divide what is left between them, however many there are |
| <span class="slot-group">Inherited from [BaseLinearDisplay](../baselineardisplay)</span> | <span class="slot-group-count">1 slot</span> |
| <span id="slot-forceload">**forceLoad**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | Declarative equivalent of the "Force load" button on the "too much data" banner: when true the display always renders, however large the region or dense the features. Off by default (the gate guards against huge downloads). Set it on a view with no user interaction, such as an embedded or notebook view or a screenshot, where the region is known and should draw without a click.<br>_advanced_ |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `maxFeatureScreenDensity` | ignored |
| `maxDisplayedBpPerPx` | ignored |
| `mouseover` | ignored |
| `jexlFilters` | ignored |
| `treeAreaWidth` | moved to `rows.axis.width` |
| `subtreeFilter` | moved to `rows.kept` |
