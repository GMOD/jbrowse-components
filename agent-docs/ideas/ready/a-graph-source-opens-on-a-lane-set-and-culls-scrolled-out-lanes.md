---
name: a-graph-source-opens-on-a-lane-set-and-culls-scrolled-out-lanes
description: A multiway track over a graph source whose header declares hundreds of haplotypes opens on every lane the window places, and `renderLayers` draws every lane's layers whether scrolled into view or not. The fix is a lane-count refusal that opens the picker, and culling.
---

# A graph source opens on a lane set and culls scrolled-out lanes

Two guards in `MultiWaySyntenyDisplay/model.ts` for HPRC scale:

- **A lane set past a count.** With no `rows.kept` the display draws every lane. A
  source whose header declares its lanes (`adapterDeclaresLanes`) and names more
  than about 32 should refuse with `LaneSelectionDialog` open, as the byte banner
  does. A track's own `assemblyNames` passes. The flat dialog is fine to ~500.
- **Cull scrolled-out layers**: `renderLayers` builds every `namedLayers` entry;
  skip one whose frame is outside the visible rows.

Their order is
[ordering-synteny-lanes-by-similarity](ordering-synteny-lanes-by-similarity.md).
