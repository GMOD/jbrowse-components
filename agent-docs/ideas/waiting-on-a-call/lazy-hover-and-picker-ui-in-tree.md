---
name: lazy-hover-and-picker-ui-in-tree
description: "ColorPicker.tsx loads react-colorful (about 3 KB gzipped) with every track. A lazy version costs a chunk load on the first picker open."
---

# Lazy picker UI in tree

`ColorPicker.tsx` imports `react-colorful` (2.9 of 3.1 KB gzipped unused,
2026-11-19), so it loads with every track. The call: a first picker a chunk
late. `fallback={null}` claims the component takes no space, which an inline
picker may not satisfy. The hover tooltip was the larger half of this idea until
`@floating-ui/react` was removed (ADR-028).
