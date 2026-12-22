---
status: Accepted
summary: "A link's `interpolate: nested` rises as the square root of its width, so a pair inside another never crosses it; `mark.bandPosition` stands its feet on a fraction of a base"
---

# ADR-303: A nested link rises as the square root of its width

## Status

Accepted (2026-12-21). Extends
[ADR-163](adr-163-a-link-is-a-mark-and-the-arc-plugin-is-gone.md).

## Context

A base-pair plot reads a crossing as a pseudoknot. `dome` clamps every wide
pair to one apex, so a pair could cross one it lies inside, and `arc` runs off
the band. A foot's bp is a whole number, so a `formula` adding 0.5 to stand it
on the centre of its base was truncated. The author of an RNA arc plugin for
JBrowse 4 wrote a display of their own over these two.

## Decision

- **`nested` is an ellipse whose apex is its half-width up to a knee and the
  square root past it.** `linkNestedApexPx` (linkMark.slang) states why two
  nested pairs then never cross. It is an apex rule alone, so the painter, the
  ink, the hit test and the shader's distance are the ones `dome` uses.
- **The knee brings a pair three views wide, the widest before a far circle, to
  the band's top**, less half the mark's widest stroke.
- **`mark.bandPosition`, Vega-Lite's name, moves the region table's anchors**,
  so every reader of a foot's px moves with it and the bp stay integers.
- **Both are opt-in.** A breakpoint lies between two bases, and `dome` fills
  the band.

## Rejected alternatives

- **A knee bringing a pair one view wide to the top.** Arcs in view stand 1.7
  times taller, but a pair one to three views wide leaves the band, and under
  `rows` it draws across the row above. A taller track is the reader's control.
- **The plugin's own curve**, a square root taken of the semicircle's height at
  each x. It nests too, but is no ellipse, so the shader would need a second
  distance function.
- **Subtracting each pair's own stroke from the reach.** Two pairs would have
  two knees, and the ordering fails.
