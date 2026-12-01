---
name: stop-rewriting-the-workers-arrays-to-lay-out-features
description: The basic display's feature payload is an object per feature on both sides of the worker hop; struct-of-arrays on the wire cuts a 365 ms structured clone at 60k features to about 60 ms. A row-offset array was measured and is the wrong lever.
---

# Stop rewriting the worker's arrays to lay out features

`computeLaidOutData` (`plugins/features/src/LinearBasicDisplay/layout.ts`) clones
each region before adding per-feature row offsets. The typed-array lanes are 2%
of that clone (~0.6 ms each at 60k features); moving the offset into eight
consumers is **not worth building**. The objects are the cost (one region, 60k
labeled features, node):

| | ms |
| --- | --- |
| structured clone of `flatbushItems` + `subfeatureInfos` | 365 |
| the same content as typed arrays and two `string[]` | ~30 |
| `flatbushItems.map` + `subfeatureInfos.map` in the layout clone | 58 |
| `floatingLabelsData` Map clone | 128, but labels are decimated at that density |
| `buildFeatureFlatbushIndex` / `buildSubfeatureFlatbushIndex` per committed layout | 168 / 169 |

## To build

- **Struct-of-arrays on the wire only, first.** Pack in
  `RenderFeatureData.execute`, declare the packed shape as the registry entry's
  `wire:`, rehydrate in `deserializeReturn`, as `MultiWayGetFeatures` does: 365
  ms becomes ~60 with no consumer touched. Not in `executeRenderFeatureData`,
  which the tables export calls in-process, and not in `setRpcData`, which no
  fetch lands through.
- **Struct-of-arrays in memory** is about 30 source and 25 test files, and
  `FlatbushItem` and `SubfeatureInfo` are exported (`PLUGIN_ABI_STABILITY.md`), so it
  wants a session of its own; a half-landed conversion is worse than either end.
  Numeric feature ids are not the lever (`Set<number>.has` 20.7 ms against
  `Set<string>.has` 31.8).
- **A lazy subfeature index.** `FlatbushRegionIndexes` (an ABI type) is
  `{feature, subfeature}`, both built in `createHitIndexes`; lazy needs the type
  split or a memoised thunk. A plain node run builds one in 20-70 ms, and lazy
  moves that to the first hover, so measure first-hover latency at 60k before.
- **`pileupFadeIds` over a pixel difference array**: 45.9 → 6.1 ms at 60k. Marks
  touching inside one column then count as depth 2, and `PILEUP_FADE_DEPTH` is
  calibrated on `website/scripts/specs/graph-hprc.ts`'s repeat lane, so
  recapture that figure first.
