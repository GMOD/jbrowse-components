---
name: a-lane-not-drawn-hides-the-multiway-tree
description: "A valid drag on a multi-way synteny display with a `rows.tree` can hide the tree over a lane that is hidden or absent from the window, because `mergeDomain` puts its name back at its old index in `rows.sort`."
---

# A lane not drawn hides the multi-way tree

With `rows.tree` `((a,b),(c,d))` and `rows.sort` `a,b,c,d`, hide `b` and drag `a`
below `d`. The lanes draw `c d a`, which the tree lists, but `sortAfterDrop`
(`MultiWaySyntenyDisplay/laneDrag.ts`) writes `c,b,d,a`: `mergeDomain` splices a
name it cannot see back at the index it held. The tree hides with "the lane order
splits its clades". The same happens where the window places nothing of `b`.

Two rules that look right and are not:

- **Put `b` back beside the name before or after it.** Hiding `a` and dragging
  `b` below `d` gives `a,c,d,b` by the name before; hiding `b` and dragging `a`
  gives `b,c,d,a` by the name after. Both split the clade.
- **Test the sort on drawn lanes alone.** The tree would then hide as a pan
  brings `b` in, with no move by the reader.

What is left is placing unseen names by the tree: where a rotation lists the
lanes as dropped, write that rotation's leaves. `mergeDomain` is shared with the
section menus, so the change belongs in `sortAfterDrop`. Copy and piece lanes,
which a sort names one by one, are the case to settle first.
