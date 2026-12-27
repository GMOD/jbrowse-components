---
id: bedgeneheuristic
title: BedGeneHeuristic
description: "A BED adapter's geneHeuristic: whether a BED12 line whose blocks look like exons is drawn as a gene with transcripts."
sidebar_label: Adapter -> BedGeneHeuristic
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `bed` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/bed/src/geneHeuristicConfigSchema.ts).

A BED adapter's `geneHeuristic`: whether a BED12 line whose blocks look like
exons is drawn as a gene with transcripts.

## Example usage

```js
{
  type: 'FeatureTrack',
  trackId: 'duplications',
  name: 'Tandem duplications',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BedTabixAdapter',
    uri: 'https://example.com/duplications.bed.gz',
    geneHeuristic: { enabled: false },
  },
}
```

## Related links

- **Used by:** [BedAdapter](../bedadapter), as `geneHeuristic`
- **Used by:** [BedTabixAdapter](../bedtabixadapter), as `geneHeuristic`
- **Used by:** [BigBedAdapter](../bigbedadapter), as `geneHeuristic`
- **Used by:** [GWASAdapter](../gwasadapter), as `geneHeuristic`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-enabled">**enabled**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | Auto-detect BED12 features as gene/transcript structures. Turn off for files that have BED12-like structure but are not genes (e.g. tandem duplications) |
