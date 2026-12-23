---
status: Accepted
summary: "The circular view's chords and ribbons are `defineMark` marks on the GPU ladder under the circle's polar stage, with scale and rotation as uniforms and a geometric hit test, replacing per-ribbon SVG paths"
---

# ADR-177: A chord is a mark under the circle's polar stage

## Status

Accepted (2026-09-26). Amends
[ADR-116](adr-116-a-synteny-alignment-is-a-ribbon-on-the-circle.md); beside
[ADR-119](adr-119-the-circular-view-is-a-coordinate-stage-over-the-linear-displays.md).

## Context

Every chord and ribbon was a `<path>` component: the oat circle's 66,994 ribbons
took 227 s to recolor inside a 348 s mount. A Canvas2D layer cut that to 1.8-5.9
s a fill, all of it the rasteriser's. WebGL2 instanced strips draw them in 26 ms.

## Decision

- **Chords and ribbons are plugin-local marks** (`chordMarks.ts`) through
  `createMarkBackend`, in data space: a chord is `x` → `x2`, a ribbon its span and
  its mate's, with a `strand` lane saying which ends pair.
- **The polar stage is uniforms.** A foot is a position on the unrolled axis and
  a count of slice gaps, so scale and rotation are three uniforms and a zoom or
  rotation writes no buffer.
- **The geometry is a strip and the coverage is measured** (`coverage:
  analytic`). A twisted ribbon narrows to a neck where its curves cross, its
  search starting where the chords cross: bisecting every ribbon cost 13 ms a
  frame, the chord start 3 ms. The neck (`neckHalfRadians`) is 2 px wide where
  both ends draw at the 2 px floor and narrows as the wider end grows: without
  it a small inversion's middle half drew at next to no ink, and untwisting only
  the ribbons under the floor made each one's middle vanish as a zoom took it
  past 2 px. The painter, the export and the hit test trace the same neck, alone
  where both ends are at the floor, since it covers the band there.
- **A ribbon whose ends overlap is filled by rule.** Every self-alignment has
  them: a contig on itself, a tandem repeat, a palindrome. Caps and a band would
  cover the shared rim twice, so the strip is one fan over that rim and each
  fragment works out the outline's nonzero winding (`outlineCoverage`): a
  constant, plus or minus one for each curve whose lens against the rim holds the
  point. The GPU fills what `traceRibbon` does, each pixel once. Ends up to 12
  device px apart go the same way, since their curves bow into each other's caps.
  The fan grows to the whole disc only where a curve can turn the long way round,
  and the neck is skipped under 1/64 px: a hundred tandems of 1.6 radians took
  349 ms with a disc and a neck each, and take 46 on an Intel UHD 630. An exact
  identity row's outline encloses nothing, so it inks nothing on any renderer, but
  for the speck under a px its neck leaves where the row is a few px wide or less.
- **The hit test is geometry**, a winding number for a ribbon and 3 px for a
  chord. No pick canvas.
- **`ChordPass`** owns the canvas; on screen SVG draws only the hovered and
  selected shape, and the export every shape.
- **The circle takes the linear view's fades** (`SyntenyFadeMixin`). A launch of
  two genomes colors by the first one's chromosomes and reorders unless told
  otherwise; the launch writes both, since the config cannot tell "never chosen"
  from "chose the one color".
- **A chord fetch is byte-gated over the whole request.** 1000 Genomes' chr22
  sites froze the tab 15 s and ClinVar ran the worker out of heap. A zoom
  shrinks no chord fetch, so the banner's advice differs.

On an Intel UHD 630 the oat circle recolors in 104-146 ms and rotates at 43-46
ms a frame.

## Alternatives rejected

- **A Canvas2D layer with a pick canvas.** The numbers above, and it needed a CSS
  turn and a debounce to rotate.
- **Angles in the instance buffer.** Gaps are pixels over a changing radius, so a
  zoom would rebuild the lanes.
- **A uniform table of regions.** It caps them at 256.
- **`linkMark` with a polar mode.** Its curve is a half-ellipse, and a mode flag
  on a shape is refused.
- **4x MSAA.** 146 ms a rotation frame on WebGL2.
- **A ribbon mark in render-core.** One consumer, against ADR-040's two.
- **Re-derived angles in the hit cache.** Nothing measurable.
- **Hit tests through `hitNearest`.** The models would fabricate a frame.

## Consequences

Every held row crosses to the main thread before the length filter; a worker-side
filter is the next lever. The Canvas2D rung repaints per frame, seconds at tens
of thousands of ribbons.

**A wide end can blend twice on the GPU.** A cap and its band share the chord
across the end, and past about 160° of end a curve can bow under that chord into
the cap. A 270° end with a 6° mate 8° past it doubles 1,718 px on a 150 px
circle, and two one-contig genomes aligned whole, unmirrored, 2,043. Canvas2D and
the export fill one path, so neither darkens. `outlineCoverage` would draw these
right too, at the cost of a fragment's work over the whole disc.
