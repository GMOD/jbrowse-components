---
name: workspace-layout
description: A tab overflow menu and what has to measure for it, and the drag gesture having no keyboard equivalent.
---

# Workspace layout (tabs and panels)

Left after the strip's drag, keyboard and overflow work
(`app-core/src/WorkspaceLayout/`, ADR-068):

- **A tab overflow menu.** The strip scrolls with no sign of more tabs. A `⌄`
  listing them should appear on measurement (`scrollWidth > clientWidth`), a
  ResizeObserver per panel, a shape `useViewVisibility` declined for views; a
  count threshold is wrong at any value. Accept the observer or find a CSS tell.
- **A tab drag has no keyboard equivalent.** "Move to new tab" / "split view" are
  per view, so a tab holding a stack has none. Tab-menu items, or a modifier on
  the strip's arrows, which collides with the roving tabindex.
