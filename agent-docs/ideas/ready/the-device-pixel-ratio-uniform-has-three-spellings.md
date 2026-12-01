---
name: the-device-pixel-ratio-uniform-has-three-spellings
description: A shader's `devicePixelRatio` uniform is `getDpr()` in some displays and `clip.scaleY` in others; they differ only on a capped canvas, where no single scalar is one output pixel on both axes. Marks take a scale per axis.
---

# The `devicePixelRatio` uniform has three spellings

**Ruling**: a mark that ramps in both axes takes a scale per axis (`clip.scaleX`,
`clip.scaleY`); `barMark`, which ramps in y only, takes `scaleY`. It amends
ADR-098, which names `getDpr()`. Before landing, whole-view before/after captures
of a capped canvas: a track dragged past ~4096 CSS px at dpr 2.

Today wiggle, synteny, features, dotplot, alignments and render-core's marks
write `getDpr()`; chords, rings and the variant cell pass write `clip.scaleY`;
`min(scaleX, scaleY)` was proposed and declined. They differ only on a canvas
held under `MAX_CANVAS_DIM_PX`, where no scalar is right: at dpr 2 and 20000 CSS
px tall, `getDpr()` ramps one device px across x and a fifth down y, and `scaleY`
or the `min` takes near-vertical arc legs from 1.5 to about 7 device px wide.
