---
name: multiway-synteny-lgv-track
description: Small unbuilt follow-ups to `MultiWaySyntenyDisplay`: telling a purposeful self-comparison from a repeat hit for copy lanes, a Match anchor scale mode, collapsing lanes that place nothing, and a strip's off-page bins in the SVG export.
---

# Multi-way synteny LGV track follow-ups

Background:
[MULTIWAY_SYNTENY_DISPLAY](../../reference/MULTIWAY_SYNTENY_DISPLAY.md).

- **A self-comparison's copy lanes.** `rows.field: 'refName'` (ADR-278) draws a
  copy on another contig of the anchor's genome and drops the self-diagonal. A
  repeat hit clears the floor as a homoeolog does, and `oat_homoeologs` names one
  assembly twice; telling "compares wheat to itself on purpose" from "this record
  is a repeat" is unbuilt. The floor weighs a contig against its own genome's
  heaviest, so beside another genome one stray paralog on the anchor's draws a
  lane (20 wheat-barley pairs with one 2A hit draw `{wheat}2A`). `columnsFor` in MCScanBlocksAdapter carries the
  purposeful case once a grouped mate says its column.
- **Match anchor scale.** `fitLane` (`laneDecision.ts`) fits each lane its own
  span; this mode gives every lane the anchor's, and content runs off the edge.
- **Collapse lanes that place nothing.** `collapseEmptyRows` has no lane
  counterpart; a stability walk showed 33 of 259 steps empty per lane. A lane
  `rows.kept` names stays through any collapse.
- **A strip's off-page bins in the SVG export.** A strip reads up to four screens
  and the export writes every bin of them: one GC strip over four lanes was 26,000
  rects and 2.3 MB, half of them off the page. Painting only the instances in the
  block would help the mark display's export too.
