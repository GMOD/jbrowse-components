---
id: linearreferencesequencedisplay
title: LinearReferenceSequenceDisplay
description: "Draws a ReferenceSequenceTrack as rows of bases: the forward strand, the reverse complement and the translation frames."
sidebar_label: Display -> LinearReferenceSequenceDisplay
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `sequence` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/sequence/src/LinearReferenceSequenceDisplay/configSchema.ts).

Draws a `ReferenceSequenceTrack` as rows of bases: the forward strand, the
reverse complement and the translation frames.

## Example usage

The display goes in the `displays` array of the assembly's `sequence` track,
which is where a `ReferenceSequenceTrack` is authored, so the display sets
no assembly name. `forward`, `reverse` and `translation` each turn their rows
on and off with `show`:

```js
sequence: {
  type: 'ReferenceSequenceTrack',
  trackId: 'refseq',
  adapter: {
    type: 'IndexedFastaAdapter',
    uri: 'https://example.com/genome.fa',
  },
  displays: [
    {
      type: 'LinearReferenceSequenceDisplay',
      displayId: 'refseq-LinearReferenceSequenceDisplay',
      translation: { show: false },
    },
  ],
}
```

## Related links

- **Adapter:** [BgzipFastaAdapter](../bgzipfastaadapter)
- **Adapter:** [ChromSizesAdapter](../chromsizesadapter)
- **Adapter:** [FromConfigRegionsAdapter](../fromconfigregionsadapter)
- **Adapter:** [FromConfigSequenceAdapter](../fromconfigsequenceadapter)
- **Adapter:** [GenbankSequenceAdapter](../genbanksequenceadapter)
- **Adapter:** [IndexedFastaAdapter](../indexedfastaadapter)
- **Adapter:** [TwoBitAdapter](../twobitadapter)
- **Adapter:** [UnindexedFastaAdapter](../unindexedfastaadapter)
- **State model:** [runtime API](../../models/linearreferencesequencedisplay)

## Config slots

Display slots go on a display entry: `"displays": [{ "type": "LinearReferenceSequenceDisplay", ... }]`, or in the track's [`displayDefaults`](/docs/config_guides/tracks#configuring-displays), which routes each setting to every display of the track whose slot takes it. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-height">**height**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | explicit display height (e.g. from a drag-resize); unset means auto-fit to the zoom-aware computed height. See the model's `height` getter. |
| <span id="slot-forward">**forward**</span><br>[SequenceForward sub-schema](#slot-forwardshow) | The forward-strand base row. |
| <span id="slot-forwardshow">**forward.show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | draw the forward-strand base row |
| <span id="slot-reverse">**reverse**</span><br>[SequenceReverse sub-schema](#slot-reverseshow) | The reverse-complement base row; a protein sequence has none. |
| <span id="slot-reverseshow">**reverse.show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | draw the reverse-complement base row |
| <span id="slot-translation">**translation**</span><br>[SequenceTranslation sub-schema](#slot-translationshow) | The three translation frame rows per drawn strand; a protein sequence has none. |
| <span id="slot-translationshow">**translation.show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | draw the three translation frame rows per drawn strand |
| <span id="slot-fetchsizelimit">**fetchSizeLimit**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>1000000</code> | bytes a region may fetch before the display asks first. A limit written here wins over the adapter's own `fetchSizeLimit`; at this default, the adapter's applies where it has one<br>_advanced_ |
| <span id="slot-forceload">**forceLoad**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | Declarative equivalent of the "Force load" button on the "too much data" banner: when true the display always renders, however large the region or dense the features. Off by default (the gate guards against huge downloads). Set it on a view with no user interaction, such as an embedded or notebook view or a screenshot, where the region is known and should draw without a click.<br>_advanced_ |

## Retired keys

An older config may still write these. Each loads without an error, and `jbrowse validate` reports it as stale.

<!-- prettier-ignore -->
| Key | On load |
| --- | --- |
| `renderer` | ignored |
| `showForward` | moved to `forward.show` |
| `showReverse` | moved to `reverse.show` |
| `showTranslation` | moved to `translation.show` |
