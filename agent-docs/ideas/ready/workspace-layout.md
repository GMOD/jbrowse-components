---
name: workspace-layout
description: The tab strip scrolls with no sign of more tabs, and a tab holding a stack has no keyboard move. Ruled: a ⌄ menu shown by a ResizeObserver on each strip, and tab-menu items for the move.
---

# Workspace layout (tabs and panels)

Left after the strip's drag, keyboard and overflow work
(`app-core/src/WorkspaceLayout/`, ADR-068):

- **A tab overflow menu.** The strip (`TabStrip.tsx`, `overflowX: 'auto'`)
  scrolls with no sign of more tabs. A `⌄` listing them appears on measurement
  (`scrollWidth > clientWidth`); a count threshold is wrong at any value.
  Ruled: one ResizeObserver per strip. `useViewVisibility` dropped its
  per-view ResizeObserver because a view's height moves with every track and
  each fire re-rendered the view chrome; a strip's width moves only on a panel
  resize or a tab added or closed, and there is one strip per panel.
- **A tab drag has no keyboard equivalent.** "Move to new tab" / "split view" are
  per view, so a tab holding a stack has none. Ruled: items on a tab's menu. A
  modifier on the strip's arrows collides with the roving tabindex
  (`TabStrip.tsx`'s `onKeyDown`).
