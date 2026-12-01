---
name: name-the-reference-base-in-the-coverage-tooltips-ref-row
description: the row cannot say `Ref (G)` because the reference base is not on the main thread; cost a one-base fetch on hover, and check whether GetConsensusSequence is already the seam
---

# Name the reference base in the coverage tooltip's `Ref` row

The row reports a count and cannot say `Ref (G)`: `extractFeatureArrays` reads
`regionSequence` only under bisulfite coloring, so the base is not on the main
thread, and shipping it per fetch for one row is the wrong trade. Cost a one-base
fetch on hover; `GetConsensusSequence` already fetches `regionSequence` on its own
RPC, so read whether it answers one base cheaply first.
