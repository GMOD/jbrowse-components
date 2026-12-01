---
name: multi-region-pileup-layout-packs-through-the-one-region-packer
description: `computeMultiRegionLayout` packs deduplicated reads through Maps and a row scan; deduplicating into typed arrays and calling the one-region packer gives collapsed-intron views the heap path and one soft-clip tiebreak.
---

# Multi-region pileup layout packs through the one-region packer

`computeMultiRegionLayout` (`sortLayout.ts`) packs through Maps and a row scan
(ADR-053), where `computeLayout` uses typed arrays and a heap path. On one region
it measured 4x to 22x slower from 20,000 reads up, and a collapsed-intron view
takes it on every layout.

- Deduplicate into index-space arrays (unioned extents after `refNameAxisShift`,
  keys, lift tiers, each region's read-to-index map) and call one packer, with
  the heap path where the order is start-monotone. Chain packing keeps its own
  axis (`mergeChains`), so it takes two extent builders.
- Soft-clip ties move: the one-region orders break them on the raw span, the
  multi-region path on the expanded extent. Take the expanded one, which the
  packer places.
- The one-region branch applies a sort whose position its region does not hold
  (`appliedPileupSort`); keep that as the caller's rule.

Before landing: a fuzz test of one entry against `computeLayout`, every
`LayoutOrder` and soft clips included; a deep multi-region bench;
`layoutVsPileupStep.bench.ts` unmoved.
