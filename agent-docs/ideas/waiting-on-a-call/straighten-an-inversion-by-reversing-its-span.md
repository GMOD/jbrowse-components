---
name: straighten-an-inversion-by-reversing-its-span
description: Right-clicking an inverted synteny band could reverse just that span of the mate panel rather than flip the whole panel, which only moves the crossing to the flanks as an X; splitting the row at the breakpoints keeps every ribbon straight.
---

# Straighten an inversion by reversing its span

A right-clicked strand −1 band could offer "Reverse the matching region in the
bottom panel" beside `bandMoveTargets.ts`'s move items. Flipping the whole panel
only moves the crossing to the flanks as an X; reversing the span keeps every
ribbon straight. MultiWaySyntenyDisplay drew its lanes this way (9b652a0199) and
Colin reverted it on 2026-10-19: a straightened span shows an order the assembly
does not have. The case for the row version is that the reader asks for it, the
reversed piece's scalebar says so, and "Reverse region" undoes it.

- The mechanism is a region list: the mate row's region becomes three, the middle
  `reversed: true`. The one new helper splits a region at two coordinates.
- Where the block covers the mate's whole window, the item reverses the region
  whole.
- The follow's fallback navigation replaces the list with one forward contig and
  drops the split. Nested or off-screen inversions need the record's full mate
  extent. Share links get longer.
- Open: bottom panel only or both; whether the LGV synteny track's feature menu
  (`LGVSyntenyDisplay/contextMenuItems.ts`) gets it.

De-emphasising crossing ribbons instead hides the X and adds a rule to learn.
