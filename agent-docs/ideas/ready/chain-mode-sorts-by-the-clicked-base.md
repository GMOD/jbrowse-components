---
name: chain-mode-sorts-by-the-clicked-base
description: Chain mode refuses every read sort, yet it is the mode that shows two reads at a variant are one fragment's mates, which is when sort-by-base is wanted. Ruled build for the position sorts; a tag sort stays refused.
---

# Chain mode sorts by the clicked base

`sortReadsBlockedReason`
(`plugins/alignments/src/LinearAlignmentsDisplay/fitViews.ts`) refuses every
read sort in chain mode. The refusal came from e2b2bd9226, which gated a sort
that was a silent no-op because `buildLaidOutChainMap` takes no `sortedBy`; it
records no decline. Chain mode shows that two reads at a variant are one
fragment's mates, which is when sort-by-base is wanted. Trigger: any paired
volvox BAM with "View as pairs" on, then "Sort by base at position" from a
right-click.

**Ruling: build it for the sorts ranked at a position, and keep the tag sort
refused.**

- A chain ranks by its member under the clicked base, through the same
  `partitionBySort` ranking the pileup uses (`sortLayout.ts`). Ranked chains
  place first in criterion order, the rest in `compareChainsCanonically` order
  after them, as `computeSortedLayout` does for reads. This is a
  `computeChainLayout.ts` change; layout is main-thread (ADR-053), so nothing
  refetches.
- `sortReadsBlockedReason` (`fitViews.ts`) stops refusing chain mode for
  position sorts; the tag item keeps a chain-mode reason.
- A tag sort stays refused in chain mode: ADR-188 sends chain mode no sort
  tag, and reopening that is a fetch change this does not need.
- `LinearAlignmentsDisplay/CLAUDE.md`'s "Chain layout gets no `sort`" line
  changes with it. `placeRect` still cannot assume start order.

Chain stays an opt-in unit (the declined `auto` unit's reasons sit at
`ALIGNMENTS_UNITS`), so this is not a defaults question.
