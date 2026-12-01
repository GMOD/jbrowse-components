---
name: group-reads-by-sample-or-library-from-the-rg-header
description: needs an RG-to-SM/LB map from the adapter — the values are in the header's `@RG` lines, not in the record the generic tag dimension reads
---

# Group reads by sample or library, not just by read group

`RG` groups through the generic tag dimension; `SM` and `LB` live in the header's
`@RG` lines. The adapter hands over an RG→SM/LB map and the grouping is the
dimension that exists; nothing in `plugins/alignments` reads the header for it.
