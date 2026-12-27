---
id: formatabout
title: FormatAbout
description: "Holds jexl callbacks that add, rewrite or hide fields in a track's About dialog."
sidebar_label: Root -> FormatAbout
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/configuration/formatAboutConfigSchema.ts).

Holds jexl callbacks that add, rewrite or hide fields in a track's About
dialog. Every track has this schema, and so does the root config as
`configuration.formatAbout`, which applies to every track at once. Where both
are set the track's object is spread over the session's, so a track can
override individual keys the global callback added.

## Example usage

On a track. The callback's variable is `config`, not `feature`, since the
dialog shows the track's configuration and no feature:

```js
{
  type: 'FeatureTrack',
  trackId: 'genes',
  name: 'Genes',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'Gff3TabixAdapter',
    uri: 'https://example.com/genes.gff.gz',
  },
  formatAbout: {
    uris: { show: false },
    config: "jexl:{Source:'GENCODE v44', adapter:undefined}",
  },
}
```

## Related links

- **Used by:** [AlignmentsTrack](../alignmentstrack), as `formatAbout`
- **Used by:** [FeatureTrack](../featuretrack), as `formatAbout`
- **Used by:** [GCContentTrack](../gccontenttrack), as `formatAbout`
- **Used by:** [GWASTrack](../gwastrack), as `formatAbout`
- **Used by:** [HicTrack](../hictrack), as `formatAbout`
- **Used by:** [JBrowseConfiguration](../jbrowseconfiguration), as `configuration.formatAbout`
- **Used by:** [LDTrack](../ldtrack), as `formatAbout`
- **Used by:** [MafTrack](../maftrack), as `formatAbout`
- **Used by:** [MultiQuantitativeTrack](../multiquantitativetrack), as `formatAbout`
- **Used by:** [QuantitativeTrack](../quantitativetrack), as `formatAbout`
- **Used by:** [ReferenceSequenceTrack](../referencesequencetrack), as `formatAbout`
- **Used by:** [SyntenyTrack](../syntenytrack), as `formatAbout`
- **Used by:** [VariantTrack](../varianttrack), as `formatAbout`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-formataboutconfig">**formatAbout.config**</span><br>[`frozen`](/docs/config_guides/slot_types#frozen) = <code>{}</code> | callback returning an object of fields to merge over the config shown<br>_callback args:_ `config` |
| <span id="slot-formatabouturis">**formatAbout.uris**</span><br>[FormatAboutUris sub-schema](#slot-formatabouturisshow) | the file locations the dialog prints |
| <span id="slot-formatabouturisshow">**formatAbout.uris.show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | `false` leaves file locations out of the About dialog, for a deployment that would rather not show users where the data sits. Hides URIs and local paths alike, drops the "Copy config" button, and suppresses the File info panel — a BAM's `@SQ UR:` and `@PG CL:` lines are locations too. "Show ref names" stays, since it exposes none. Locations show only where both tiers allow it, so a track cannot turn back on what a session-wide `false` hides. It hides the locations from the dialog only, not from `config.json` |
