---
name: the-gbz-reader-owes-identity-and-an-align-comparison
description: A GBZ multiway lane's records carry no `identity`, so the identity color mode is dead on it, and nothing has compared the reader's `align()` CIGARs with `gfa_to_pairwise_paf.py`'s though the lane's gap split reads them. Both are work in `@gmod/gbz-base` and jbrowse-plugin-graphgenomeviewer.
---

# The GBZ reader owes identity and an align() comparison

`GbzBaseSyntenyAdapter` (jbrowse-plugin-graphgenomeviewer, over `@gmod/gbz-base`)
still owes `MultiWaySyntenyDisplay`:

- `identity` on its records, so that color mode is not dead on a GBZ lane.
- `align()` compared with
  [`gfa_to_pairwise_paf.py`](https://github.com/cmdcolin/gfa-to-pairwise-paf) on
  E. coli: the two emit different CIGARs by design (`50I50D` against `50X`) and the
  gap split reads the interior.
- Opening a multiway display from a graph node (its `samples` to
  `setSelectedLanes`).
