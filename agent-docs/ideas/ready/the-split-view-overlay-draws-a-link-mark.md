---
name: the-split-view-overlay-draws-a-link-mark
description: The breakpoint split view draws its variant curves as hand-built SVG, the last connector outside render-core's mark (ADR-225); a link mark on one canvas would take them, but only if it reproduces today's glyph exactly.
---

# The split view overlay draws a link mark

**Ruling**: move the drawing onto the link mark only if it reproduces today's
glyph exactly; a restyle was rejected.

The data half is done: the overlay pairs the `junctionRecords` each panel's
display shows (`JunctionSource`, `@jbrowse/core/util/svAlt`), so a curve
follows whatever hides its record in the track.

**Drawing.** The last SVG connector (ADR-225). The variant curve is a foot per
breakend, a straight line across rows, a bezier only within one, 5 px in
`palette.variantCall`. One canvas through render-core needs a row index on the
region table, which the synteny ribbons would take too; hover through the mark's
hit test and the mark's own export.
