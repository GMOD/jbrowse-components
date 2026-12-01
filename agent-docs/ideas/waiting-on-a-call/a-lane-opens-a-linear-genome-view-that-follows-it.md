---
name: a-lane-opens-a-linear-genome-view-that-follows-it
description: A multiway lane hosts one annotation, so a reader wanting a real track on its genome opens a separate view that does not follow the anchor. An "Open ⟨assembly⟩ at the matching region" that follows the lane's frame gives a full LGV drill-down.
---

# A lane opens a linear genome view that follows it

A multiway lane hosts one annotation plus layers (ADR-180); its open and re-anchor
items (`mateLaneGoItems`) open a view that then stands still. "Open ⟨assembly⟩ at
the matching region" would FOLLOW the lane's frame: a lane decision is already
`{pivotAnchor, pivotLaneBp, rung, flipped}` and `SyntenyFollow` navigates an LGV
from pairwise data. Per-lane pan and zoom stay absent by design. Out of scope: a
hub layout in `LinearSyntenyView`.

The call: a second follow target, and what it does when the lane flips contig.
