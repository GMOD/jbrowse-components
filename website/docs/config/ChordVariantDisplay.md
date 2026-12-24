---
id: chordvariantdisplay
title: ChordVariantDisplay
description: "Draws the structural variants of a VariantTrack in a CircularView, each translocation as a chord across the circle."
sidebar_label: Display -> ChordVariantDisplay
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `circular-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/circular-view/src/ChordVariantDisplay/models/configSchema.ts).

Draws the structural variants of a `VariantTrack` in a `CircularView`, each
translocation as a chord across the circle.

## Example usage

The circular-view display for a `VariantTrack` of structural variants;
translocations are drawn as chords across the circle. `encoding.color` is
the chord's resting color, a constant or a field of the record with a key; a
hovered chord darkens it and a selected one takes the theme's highlight:

```js
{
  type: 'VariantTrack',
  trackId: 'sv',
  name: 'Structural variants',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'VcfTabixAdapter',
    uri: 'https://example.com/sv.vcf.gz',
  },
  displays: [
    {
      type: 'ChordVariantDisplay',
      displayId: 'sv-ChordVariantDisplay',
      encoding: { color: 'svType', opacity: 0.45 },
    },
  ],
}
```

## Related links

- **Adapter:** [BcfAdapter](../bcfadapter)
- **Adapter:** [BedpeAdapter](../bedpeadapter)
- **Adapter:** [SplitVcfTabixAdapter](../splitvcftabixadapter)
- **Adapter:** [StarFusionAdapter](../starfusionadapter)
- **Adapter:** [VcfAdapter](../vcfadapter)
- **Adapter:** [VcfTabixAdapter](../vcftabixadapter)
- **State model:** [runtime API](../../models/chordvariantdisplay)

## Color channels

<!-- prettier-ignore -->
| Setting | Page | `scale.type` | Preset fields |
| --- | --- | --- | --- |
| `encoding.color` | [](/docs/config/chordcolor#preset-fields) | ordinal, threshold | `strand`, `svType`, `impact`, `gieStain` |

## Config slots

Display slots go on a display entry: `"displays": [{ "type": "ChordVariantDisplay", ... }]`, or in the track's [`displayDefaults`](/docs/config_guides/tracks#configuring-displays), which routes each setting to every display of the track whose slot takes it. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-mark">**mark**</span><br>[ChordMark](../chordmark) | How far each chord curves toward the center, a [](/docs/config/chordmark) object |
| <span id="slot-onchordclick">**onChordClick**</span><br>[`maybeString`](/docs/config_guides/slot_types#the-maybe-types) | a jexl callback run when a chord is clicked, in place of opening the record's details; unset opens the details<br>_callback args:_ `feature`, `track` |
| <span id="slot-encoding">**encoding**</span><br>[ChordEncoding](../chordencoding) | The channels each resting chord paints through: `encoding.color`, its line color, and `encoding.opacity`, its alpha. |
| <span id="slot-fetchsizelimit">**fetchSizeLimit**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>1000000</code> | bytes the whole circle may fetch, every displayed region at once, before the display asks first. A limit written here wins over the adapter's own `fetchSizeLimit`; at this default, the adapter's applies where it has one<br>_advanced_ |
| <span id="slot-forceload">**forceLoad**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | Declarative equivalent of the "Force load" button on the "too much data" banner: when true the display always renders, however large the region or dense the features. Off by default (the gate guards against huge downloads). Set it on a view with no user interaction, such as an embedded or notebook view or a screenshot, where the region is known and should draw without a click.<br>_advanced_ |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `strokeColor` | moved to `encoding.color.value` |
| `strokeColorSelected` | ignored |
| `strokeColorHover` | ignored |
| `renderer` | moved to `encoding.color.value` |
