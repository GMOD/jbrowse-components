---
name: a-link-places-a-foot-in-its-own-region-at-any-index
description: In a view of more than 256 displayed regions, a link arc in region 256 or later draws a stem and a read connector there is hidden, since both shaders place even an own-region far foot through a 256-entry table.
---

# A link places a foot in its own region at any index

`linkMark.slang` places the far foot through `regionTable[x2Region]`, which holds
`LINK_MAX_REGIONS` (256) entries, so in a view of more regions a pair whose far
foot is in its OWN region 256 or later draws a stem. `linkMark.ts` repeats the
test in `placeCurve` and `reachesX`; `connectorMark.slang` hides the connector,
while its twin `placeConnector` has no test, so Canvas2D and hits disagree with
the GPU. Reached by a draft assembly shown whole and a search for a late
scaffold (ADR-170, ADR-222).

Window the table on the drawing block: `viewRegionUniforms` gains a base near the
block's own index less half the table, and both shaders test
`x2Region - base < regionCount`, where unsigned wrap rejects an index below and
both sentinels. Neighbours stay placed, which `x2Region == own` would lose. One
predicate serves the three twins. Pin with a `placeCurve` case in region 300 and
a real-GPU capture; the vertex stage has no parity test.
