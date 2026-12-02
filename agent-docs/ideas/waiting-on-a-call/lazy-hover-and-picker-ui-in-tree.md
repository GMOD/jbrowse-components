---
name: lazy-hover-and-picker-ui-in-tree
description: "In-tree files deep-import the eager BaseTooltip, so @floating-ui (about 7 KB gzipped, 3% run) loads with every track, and react-colorful rides along the same way. Lazy versions cost a chunk load on the first hover or picker open."
---

# Lazy hover and picker UI in tree

In-tree code deep-imports the eager `@jbrowse/core/ui/BaseTooltip`, so
`@floating-ui` (7.3 of 7.5 KB gzipped unused, 2026-11-19) loads with every track;
`ColorPicker.tsx` imports `react-colorful` (2.9 of 3.1 KB) the same way. The lazy
barrel export exists. The call: a first tooltip a chunk late. `fallback={null}`
claims the component takes no space, which an inline picker may not satisfy.
