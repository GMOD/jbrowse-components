---
name: per-side-clip-counts-as-a-side-field
description: The clip indicator pools left and right clips, so its hover cannot say whether a breakpoint's pile is one-sided or two. A `side` field on the interbase event would let the hover split rows; count how often the sides disagree first.
---

# Per-side clip counts as a `side` field

The clip indicator counts left and right clips under one `softclip` key
(`positionStats.ts`), so the hover cannot say whether a breakpoint is one-sided. A
`side` set per clip in the worker would split the rows; it cannot be derived on the
main thread under SV channels, where the hover reads `sampleEvents` whose indices
are the sample's. A per-side consensus stays out (ADR-140); the BLAT plugin has a
clip's sequence.

**The number**: at called breakpoints, how often pooling misreads a one-sided pile
as two-sided.
