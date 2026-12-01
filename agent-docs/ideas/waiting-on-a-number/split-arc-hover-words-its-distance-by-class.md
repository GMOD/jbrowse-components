---
name: split-arc-hover-words-its-distance-by-class
description: A split arc's hover could say how its pieces sit on the reference by class and print the read bases between them, but the read gap lives only on the pending arc. Count how often an arc's reads disagree on their read gap first.
---

# A split arc's hover words its distance by class

An insertion-class arc prints no Distance line (14 bp beside "insertion" read as a
14 bp insertion). The full version words each class: "Reference skipped" for
deletion-type, "Reference the read steps back over" for duplication-type, "The
pieces overlap on the reference by 14 bp" (or "sit 3 bp apart", "meet") for
insertion, "Distance" for inversion, and "Read bases between the two pieces" as a
min-max for all (negative prints 0). No computed size (ADR-258).

Parked because `readGap` lives only on `SplitPendingArc`: `ComputedArc` would carry
its range and a signed `refGap` through `compute.ts`, `arcTypes.ts`, `types.ts`,
`arcRegions.ts`, `bandFeed.ts` and the tooltip. **The number**: how often the read
gaps on one arc differ, on long-read insertion and deletion calls; rarely means a
single number and no range.
