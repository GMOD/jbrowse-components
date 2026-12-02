---
name: canvas-interaction-state-mixin
description: Each canvas display hand-wires its hover, clicked and selection channels, so an author wires only the ones they remember; one mixin would own the ids, the render-state fields and the keys-not-indices lifecycle.
---

# A canvas interaction-state mixin

Each canvas display hand-wires hover, click and selection, so an author wires the
ones they remember (`MultiWaySyntenyDisplay` shipped with `clickedFeatureId`
pinned to 0). One mixin would own:

- hovered and clicked target volatiles on the
  keys-not-indices lifecycle (`packages/display-kit/CLAUDE.md`), and the resolved id getters the render state reads;
- the `selectHovered` shape, hit-testing at the click's own point: hover is
  coalesced to a frame, so a tap or scripted click that reads it selects nothing.

Picking stays per display (the mixin takes `hitTest`). Session selection is the
chrome's `selectionInk`. Extract from `LinearSyntenyDisplay`,
`MultiWaySyntenyDisplay` and `DotplotDisplay` (hover only).

**Ruling: build it.** The pinned `clickedFeatureId` is a bug each new canvas
display can ship again, and a display composing the mixin gets every channel
wired. Start with the two synteny displays, which already expose
`hoveredFeatureId` and `clickedFeatureId` to their render state; the dotplot
joins for hover, keyed by its segment index.
