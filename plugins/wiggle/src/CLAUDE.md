# plugins/wiggle

Scale, axis and score machinery is `packages/wiggle-core`, shared with other
plugins. Decisions: ADRs 129, 144, 227, 251 and 270.

- **Land a rendering change in two places**: the Slang shader and its Canvas2D
  painter in `WIGGLE_MARKS`, which the SVG export paints through too.
- **Keep the plots on their own shaders** rather than render-core's marks
  (ADR-227 says when to reconsider), sharing a render-core kernel where both
  compute the same thing.
- Read the mark, `renderingType` and painter off the encoded layers, never
  `renderState`. Encode and render are separate autoruns, so the state can name
  a new plot over the old buffer, and the pass reads past its instances. A pass
  packs an empty buffer for a rendering not its own.
- The line's min-max band draws after the lines with `blend: behind` on the GPU,
  since the line's max blend needs an empty target. Canvas2D paints bands first.
- `viewportWidth` is CSS px (`clip.scissorW`, never `clip.pxW`).
  `CANVAS_SEAM_PX` is Canvas2D-only; the shader must not grow a matching fudge.
- Everything that counts or names rows reads `wiggleRows`, while the mixin's
  stages stay on sources. `rowIndex` is never the payload's, and
  `effectiveRowHeight` must equal `getRowHeight(...)`.
- The source list keeps a stable identity; a new one re-encodes every region.
- The step line falls to `origin` at a gap (`gapScore`). `linecenter` connects
  every pair: breaking at a multiple of mean spacing was removed, since a
  reduced BigWig does not tile.
- `extent` and color are not fetch keys; `y` is, as written. Read
  `effectiveExtent`, which density resolves to `none`.
- Bars grow from `origin` and the color parts at the cuts.
- A band splits into solid layers only when the bars nest, largest magnitude
  first on each side of the origin.
- A line's color comes from its center-line y. Per-bin colors blended every
  joint to magenta.
- The dialog leaves an undeclared cut undeclared; writing `scale.domain` pins
  every config that followed `origin`.
- The shipped arrays are aliased: `processFeaturesFromArrays` puts min and max
  on `featureScores` when they do not vary. Read, never write.
  `collectWiggleTransferables` takes every region's result at once. Aliasing the
  adapter's arrays across regions was declined: it retains more than copying.
