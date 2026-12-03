---
status: Accepted
summary: "The alignments read-connections band's private shapes become grammar marks: `link` with `linkShape: 'dome'` or `'line'`, a `point` endpoint, and a stem tick. A view-scope region table places feet across regions, retiring `CrossRegionArcsOverlay`"
---

# ADR-170: The read-connections band is a marks list

## Status

Accepted (2026-09-25), Colin's calls of 2026-09-25 on the second of the three
decisions the arc band geometry round left, and his answers on the
connector's color and the breakend feet. Amended by
[ADR-286](adr-286-a-junction-arc-draws-its-breakend-feet.md), which replaces
"Breakend feet stay on interchromosomal arcs": since 2026-12-02 no arc in this
band draws feet, and only the interchromosomal tick keeps its foot. The rest
stands.
[GRAMMAR_OF_GRAPHICS.md](../reference/GRAMMAR_OF_GRAPHICS.md) carries the operational
description. Continues
[ADR-163](adr-163-a-link-is-a-mark-and-the-arc-plugin-is-gone.md), which named
the band as the link mark's next consumer.

## Context

`arcMarks.ts` already defines the band through `defineMark`, so the band is a
marks list whose four shapes are private: `arc`, `arcFlat`, `arcLine` and
`arcMarker`, with `hitTestArcBand`, `drawCanvas.ts` and `mark.ts` mirroring each
one for the painter, the export and the hover. `linkMark.slang` is a copy of
`arc.slang`'s geometry, written that way in ADR-163 so the band could adopt it.

Two things were missing rather than different. GenomeSpy's link mark is
`linkShape: "arc" | "diagonal" | "line" | "dome"`, and ADR-163 took two of the
four — so the read cloud's flat connector reads as a second geometry when it is
the same mark's fourth shape. And the view's displayed-region table, which is
what lets a curve cross a region holding neither foot, sits on the mark
display's model as a getter, private to `link`. Keeping it there is what forces
every other shape in the band to reach the DOM overlay to cross a seam.

## Decision

- **Each private shape is a mark the grammar already spells.** The dome is
  `link` under `linkShape: 'dome'`; the read cloud's flat connector is
  `linkShape: 'line'`; the endpoint square is a `point` glyph; and the
  interchromosomal tick, drawn where the mate lies on no displayed region, is
  the link's own stem, whose length becomes a param since the band's spans its
  whole height.
- **`linkShape: 'line'` is GenomeSpy's fourth value**, not a flat case bolted
  onto the dome. Both feet place through the region table, so a cloud bar
  crosses a seam the way a dome does.
- **The region table lifts into `display-kit`**, and any mark drawing at view
  scope places a foot through it. `CrossRegionArcsOverlay`,
  `CrossRegionArcsSvg` and `crossRegionOverlay.ts` go with it, and so does
  `hitTestArcBand`, whose answer is `nearestMarkHit`.
- **`cloud` stops being a boolean.** Arc mode and the read cloud differ in three
  declarations: the mark's shape, the y scale (a genomic radius on a linear
  axis, or `|TLEN|` on a log one) and a filter to discordant pairs. The setting
  picks which marks the band derives.
- **The read cloud's connector takes its category color.** The neutral line
  under colored endpoint squares was samplot's picture; one color encoding
  covers the link and the points, and the bar reads at the zooms where the
  squares are all that is drawn.
- **Breakend feet stay on interchromosomal arcs.** They draw there today
  because the DOM overlay is what draws them and an interchromosomal junction
  is always cross-region; after the port that boundary is gone, so the same
  picture becomes a channel the band feeds interchromosomal arcs and no others.
  Colin's call, over giving every deletion, duplication and inversion its own.
- **`readConnectionsDown` becomes the y scale's direction.** `arcYScale.ts`
  records that the anchor flip was written five times; a direction on the scale
  is the one place that rule lives, and the insert-size ruler reads the same
  scale the marks do.
- **What stays is policy.** `compute.ts`, `arcChains.ts`, `arcClustering.ts`,
  `arcColors.ts` and `arcRegions.ts` decide which arcs exist, what supports
  each one and which category it falls in. Those feed `x`, `x2`, `y`, `size`
  and `color`; rule 4 of the grammar
  (GRAMMAR_OF_GRAPHICS.md §"Four rules for how far to take it") keeps them the display's.

## Consequences

- A junction's support count reaches the stroke through `encoding.size` on a
  log scale, and the band's nine-slot palette through `encoding.color`, so the
  legend, the hover, the SVG export and the hit test read one object each.
- A cloud bar and an endpoint square cross a region seam, which neither does
  today except through the overlay.
- The band draws through `markPaint`, so a zoom writes the region table and
  touches no DOM, the way ADR-163's links do.
- `arc.slang`, `arcFlat.slang`, `arcLine.slang`, `arcMarker.slang`,
  `arcBandUniforms.slang`, `drawCanvas.ts`, `mark.ts`, `arcPath.ts`,
  `shapes.ts` and `hitTest.ts` go, along with the two cross-region components
  and `crossRegionOverlay.ts`.
- The review round's open item 3 — `linkRegions` summing bp while a circular
  ring lays slices out with `spacingPx` between them — becomes one place to fix
  rather than two.

## As built

Settled while building, each against the picture the band drew before:

- **Arc mode is valued**: its y is the genomic radius on a linear axis at the
  view's px per bp. The axis stops half the widest stroke short of the band's
  far edge, or the band's clip halves a clamped apex.
- **An interchromosomal arc is its own unvalued link mark** (`arcCrossLink`),
  a dome half as tall as its feet are apart. It first rose to the band's far edge,
  on the argument that a dome as wide as the screen gap reads as a short
  event; on a fusion framed with both breakpoints at the seam
  (`cancer_sv/k562_fusion_inspector_reads`) that drew every junction as a
  band-deep trough, which review called a silly depth. The color already says
  the arc crosses chromosomes.
- **The split-read connector is a second link mark** under `strokeDash`, not a
  per-instance lane, so it paints after the solid bars.
- **Every arc is filed under one loaded region.** The links draw unclipped, so
  a copy per region its span touched would paint twice.
- **A far foot on no displayed region runs off its own block.** The arc is
  placed along its region's own axis and drawn block by block under the
  block's clip (`ARC_CLIPPED_MARKS`), as the per-block pass drew it, and so is
  one with neither foot in its region. A multi-locus view makes one at every
  window edge a pair straddles; drawn as the link's stem, the band's height,
  each read as a translocation tick. Only a tick is a stem.
- **The read cloud's bars keep 0.7 alpha** under their category color, so a
  dense cloud still reads as density.
- **The arc debug overlay is retired** with the private geometry it traced; the
  link's painter, ink and hit are held to each other by render-core's sweeps.

## Amendment: a tick's stem is capped (2026-12-03)

A tick's stem is 30 px (`ARC_TICK_STEM_PX`), or the band's height where that is
less. At the band's height, the ticks at a K562 fusion stood as a fence across
its arcs in a 90 px band. A third of the band's height was declined: in a 35 px
band, der(3)'s only translocation mark shrank to 12 px.

## Rejected alternatives

- **A `rule` mark for the flat connector.** Vega-Lite's rule is the right shape
  for a segment at a constant y, but GenomeSpy puts this picture on the link
  mark, and a connector between two loci that places each foot through the
  region table is the link's job. A second mark would spell it twice.
- **Porting the curved arcs only, leaving the cloud on its own pass.** The
  overlay survives to draw cross-region bars, so two drawing paths, two hovers
  and two exports survive with it — and retiring the overlay is what the port
  is for.
- **Giving every arc its breakend feet.** Colin's call went the other way; a
  deletion and a duplication inside one region read their type from the arc's
  color, and the fan over a well-supported junction is already dense.
- **`clampApex` and `arcHeightFactor` as link properties**, which is how
  GenomeSpy spells the apex rule our `dome` and `arc` fuse. The band's own
  dome peaked at 0.75 of the height its y rule gave; the link's dome is a
  true half-ellipse to the band's reach, and the band took it as is rather
  than adding a factor with one consumer. Arcs are taller for it.
