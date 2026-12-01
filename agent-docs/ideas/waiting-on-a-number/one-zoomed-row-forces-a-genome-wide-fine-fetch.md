---
name: one-zoomed-row-forces-a-genome-wide-fine-fetch
description: A synteny view's tier resolves off the min `bpPerPx` of both rows, so a whole-genome row against a zoomed-in one fetches the fine PIF tier across the genome; measure how often real views straddle the threshold first.
---

# One zoomed-in row forces a genome-wide fine fetch

`lodTier` resolves off `min(bpPerPx)` of both rows, so a whole-genome row against a
zoomed-in one fetches the fine tier across the genome (cost per tier in
[SYNTENY_LOD](../../reference/SYNTENY_LOD.md)). A per-axis tier needs a fetch from
the target axis too, joined on `syntenyId`. Measure how often real hub views
straddle the threshold.
