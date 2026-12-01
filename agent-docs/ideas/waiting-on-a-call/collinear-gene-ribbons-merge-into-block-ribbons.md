---
name: collinear-gene-ribbons-merge-into-block-ribbons
description: A multiway lane pair over a gene-pair source draws one thin ribbon per ortholog group even where they run collinear; chaining each run into one block ribbon cuts the clutter and the SVG node count but changes what a ribbon is for hover.
---

# Collinear gene ribbons merge into block ribbons

Most multiway ribbons are thin and collinear; chaining each run (DAGchainer's
walk over the shared groups) into one block ribbon per lane pair cuts clutter and
SVG nodes, for sources that state no blocks (ADR-281 covers those that do). Lane
ordering could seed on the runs too.

The call: hover reads one ortholog group today; a run becomes the unit or carries
its members. Drawing blocks only past a zoom was declined 2026-09-21 as flicker,
now that lane moves animate.
