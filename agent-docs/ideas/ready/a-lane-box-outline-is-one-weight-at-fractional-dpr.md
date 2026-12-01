---
name: a-lane-box-outline-is-one-weight-at-fractional-dpr
description: At dpr 1.5 or 1.25 a multiway synteny lane box's outline draws 1 or 2 device px depending on where the box sits, because rect.slang picks outline or fill per fragment with a hard `min(d) < 1.0` step.
---

# A lane box outline is one weight at fractional dpr

`rect.slang` picks outline or fill per fragment with a hard `min(d) < 1.0`, so at
dpr 1.5 a box edge on an even CSS px interpolates to 1.0 or just under and the
outline draws 1 or 2 device px by position. Lane boxes are the only outlined rects
(`multiwayGeometry.ts`).

In `fs_main` and its vertex stage: decide `rectDrawsOutline` once per box as
`nointerpolation`; ramp the inner edge with `edgeCoverage` on `min(d) - 1.0`;
composite the outline over the fill, as Canvas2D does. Pin with
`multiwayBackendParity.test.ts`. The speckle and fill-replacement variants are
sub-visible.
