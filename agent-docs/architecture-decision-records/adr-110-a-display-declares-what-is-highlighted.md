---
status: Accepted
summary: "A shape declares its ink and render-core derives its hit test; a display declares which instances are lit (`hoverInk`, `selectionInk`, `pinnedInk`, `soloInk`) and `DisplayChrome` draws the highlight as positioned divs"
---

# ADR-110: A display declares what is highlighted

## Status

Accepted (2026-09-09). Amends
[ADR-106](adr-106-a-display-declares-its-marks.md).

## Context

Every shape's `hitNearest` computed the rect it painted and kept only the nearest
point, so five displays recomputed it to light a hovered instance, each a
separate spelling of one mark's geometry.

## Decision

- **A shape declares its ink** (`MarkShape.ink`), the rect the painter fills for
  instance `i`. The hit test derives from it where a shape declares none
  (`shapeHitNearest`), and `Mark.ink` clips to the band.
- **`sweepMarkAgainstHit` holds the ink to the painting**, within a pixel.
- **A display declares which instances are lit** (`highlightHost.ts`:
  `hoverInk`, `selectionInk`, `pinnedInk`, `soloInk`), and `ChromeHighlight`
  draws a positioned div per rect. A hover in the canvas's render state repaints
  the whole pileup per mousemove on the Canvas2D fallback.
- **`pinnedInk` alone reaches the export**: a hover says where the pointer was, a
  pin what the figure is about.
- **`point` keeps its own hit test.** In a dense cluster every overlapping box
  holds the cursor, where the nearest centre is the glyph under it.
- The hit types stay per display. A label's rect is derived by the display, until
  a label is a mark; the mark display's `text` declares no ink
  ([ADR-162](adr-162-a-text-mark-is-a-dom-layer-placed-by-one-rule.md)).
- Not per-instance boxes, so unchanged: the dotplot's and arcs' restroke, LD's
  crosshairs, the LGV position highlight.

## Rejected alternatives

- **Hover as render state, a `condition` on a channel.** The Canvas2D
  measurement above.
- **A per-shape `highlight` painter.** A second spelling of the geometry.
- **The chrome walking the marks.** It cannot know a display's instance set.
- **One instance-set field on `StoredHoverMixin`.** A field that fits both the
  alignments and variant hovers says nothing a tooltip can use.

A second display wanting a box kind of its own is the signal to make the host
take named lists with styles.
