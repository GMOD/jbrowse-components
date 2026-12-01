---
name: center-the-multiway-view-on-a-gene
description: A reader of the multiway synteny display asked to set a gene as the focus. A "Center on <gene>" right-click item is cheap for an anchor gene, needs a mate-to-anchor inverse for a mate gene, and cannot work for a gene the anchor lacks.
---

# Center the multiway view on a gene

A reader asked to set one gene as the focus. A gene right-click offers "Zoom to
<gene>" on the anchor lane, and "Open" / "Re-anchor on <lane> at <gene>" on a mate
lane. Moving the anchor already re-centres every lane. Missing: a zoom that keeps
bp/px, and centring from a lane's own gene. "Center on <gene>" would be:

- **An anchor gene**: one `navToLocString`. Build this first.
- **A mate gene in a gene-table group**: the hit carries a `groupKey` and
  `group.anchor`.
- **A mate gene from an alignment**: needs the mate-to-anchor inverse of
  `cutAlignment` / `findPosInCigar` (`mateBpAt.ts`), reversed records included.
- **A gene the anchor lacks**: nothing to centre on; hide it or offer Re-anchor.

A paralog block can still hold the lane after centring; `lanePins`' `at` would
fix it, unchecked. Calls: the flank, the anchorless gene, and whether Re-anchor
already answers and needs finding. From reading, not run.
