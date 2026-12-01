---
name: lifting-max-groups-needs-a-binned-depth-sweep
description: The group-by cap exists because each lane's depth sweep is sized to the region; coalescing the per-lane buffers saves nothing, and a binned sweep is what would turn the cap into a policy number.
---

# Lifting `MAX_GROUPS` needs a binned depth sweep

The cap (`groupKeys.ts`, GroupByDialog's refusal) exists because each group's
coverage pipeline allocates per-bp depth arrays sized to the region. Nobody has
asked for more.

- **Coalescing buys nothing**: `sweepDepths` is a Float32Array of `end - start` per
  lane, times three with `trackStrands`; one buffer of 40 lanes is the same 48 MB
  over 100 kb.
- **The GPU half is solved**: `coverageGpuBinCount` tracks pixels.
- **The prerequisite** is that downsampling applied to the sweep the hit test and
  stats read. Then the cap is policy, kept as a cardinality check on `tag`.
- It also removes a split-lane case: the cap runs per region, so one region's lane
  is another's overflow (`splitOverflowKeys`); every cheaper fix fails.
