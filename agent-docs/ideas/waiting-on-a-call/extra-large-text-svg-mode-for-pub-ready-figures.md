---
name: extra-large-text-svg-mode-for-pub-ready-figures
description: The export's `fontSize` option reaches the assembly name, scalebar and track names but not the refName, ruler, axis ticks or legend, so a larger px size mixes two size systems; page width already scales all of them
---

# Extra large text SVG mode for pub-ready figures

The page-width export scales the whole document for the linear genome, linear
synteny and split views (`pageLayout.ts`, `figureSize.ts`). Open:

- **The px `fontSize` option** (jb2export and `exportSvg` callers) reaches the
  assembly name, scalebar, track names and tree-sidebar labels but not refName,
  ruler, axis ticks or legend, so 18px mixes two systems
  ([captures](https://claude.ai/artifact/BUhy7WhKEAFoTp37sc4vPN), call 3).
  Proposal: one base size with a dialog control, every chrome text a fixed ratio
  of it, feature labels left alone. Every explicit `fontSize` becomes relative, or
  labels overflow their boxes. Colin deferred it 2026-10-02 as a whole-export
  change.
- **Dotplot and circular still export at screen size**; stating a physical width
  without relaying out prints labels near 3 pt. A dotplot page anchors on
  `AXIS_LABEL_FONT` and its borders, height set so the plot stays square; today
  `jb2export dotplot --width` lets the rasterizer shrink text. A circle runs
  `fitLayout` against a page box under the export queue with a restore, waits on
  rings again, and threads a text scale through `rulerLabels.ts`,
  `ringCallouts.ts` and `RingAxes.tsx`, which also stops a zoomed view exporting
  the whole circle at that zoom (~10,000 px).
