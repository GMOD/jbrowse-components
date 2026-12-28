---
name: two-retired-displays-on-one-track-open-blank
description: "A v4 session showing one track as LinearPileupDisplay in one view and LinearSNPCoverageDisplay in another opens both blank, since both migrations land in one display config that hides every band."
metadata:
  area: sessions
  category: ready
  order: 1
  first_move: "in `applyExtractedSettings` (`packages/product-core/src/sessionMigrations/index.ts`), decide what two retired types lifted into one display config become, starting from a session with `LinearPileupDisplay` and `LinearSNPCoverageDisplay` on `volvox_alignments`"
---

# Two retired displays on one track open blank

`LinearPileupDisplay` migrates to coverage and junctions hidden, and
`LinearSNPCoverageDisplay` to the pileup hidden. Both load as
`LinearAlignmentsDisplay`, and a track holds one config per display type, so a
v4 session with one of each on the same track merges them and draws nothing in
either view. Keeping any band that either type drew would show both.

## Done when

That session opens with the coverage and the pileup drawn.
