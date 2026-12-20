---
name: the-split-view-overlay-reads-its-panels-and-draws-a-link-mark
description: The breakpoint split view refetches variant records through its own RPC (`BreakpointGetFeatures`) and draws curves as hand-built SVG, the last connector outside render-core's mark (ADR-225); converging retires an RPC and a fetch skeleton.
---

# The split view overlay reads its panels and draws a link mark

**Ruling**: build the data half now. Measure the payload on
`breast_cancer_sniffles_hg19` first. Move the drawing onto the link mark only if
it reproduces today's glyph exactly; a restyle was rejected.

**Data.** Reads come off each panel's display (`readSourceOf`), but variant
records come from `BreakpointGetFeatures`, a second RPC with its own debounce,
chip, retry and hand-threaded filters (`overlayFilters`). The canvas variant
display's worker has the feature and `junctionEnds` answers every record kind, so
emit each junction-bearing record's two ends as `{ refName, pos, keeps }` and let
`getVariantJunctions` pair them. The RPC, its fetch skeleton,
`matchedTrackFeatures`, `fetchStatus`, `overlayFilters` and the mark display's
overlay-only `filters` getter go, and a curve can no longer disagree
with the glyph under it. Check whether core's `mate` transform (`matedBy`) can
run there before writing a second derivation.

Whatever replaces the RPC keeps honouring the display's field predicates, not
just its `jexl:` entries: a FILTER=PASS predicate once hid a LowQual breakend
in the track while the overlay still drew its curve
(`overlayFilters.integration.test.ts`). It must not test the site fields
(`minorAlleleFrequency`, `missingness`) on a fetch that reads no genotype,
where they read as missing and hide every breakend.

**Drawing.** The last SVG connector (ADR-225). The variant curve is a foot per
breakend, a straight line across rows, a bezier only within one, 5 px in
`palette.variantCall`. One canvas through render-core needs a row index on the
region table, which the synteny ribbons would take too; hover through the mark's
hit test and the mark's own export.
