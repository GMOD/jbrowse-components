---
name: a-graph-source-opens-on-a-lane-set
description: A multiway track over a graph source whose header declares hundreds of haplotypes opens on every lane the window places. The fix is a lane-count refusal that opens the picker.
---

# A graph source opens on a lane set

One guard in `MultiWaySyntenyDisplay/model.ts` for HPRC scale:

- **A lane set past a count.** With no `rows.kept` the display draws every lane. A
  source whose header declares its lanes (`adapterDeclaresLanes`) and names more
  than about 32 should refuse with `LaneSelectionDialog` open, as the byte banner
  does. A track's own `assemblyNames` passes. The flat dialog is fine to ~500.

A frame already draws only the lanes on screen (`renderLayers`). Building only
their cells was measured and left: a restamp of 300 lanes of 30 genes costs
about 21 ms warm, 9 ms of it the stack, 9 the lane cells and 7 the ribbons, and
it runs once per 1.25x of zoom, not per frame.

Their order is
[ordering-synteny-lanes-by-similarity](ordering-synteny-lanes-by-similarity.md).
