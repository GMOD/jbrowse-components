---
name: a-junction-the-band-cannot-hang-still-keys-the-legend
description: In a view of several displayed regions, a junction with a foot on no displayed region draws no arc, yet the alignments display's legend keys its strand or class, since the key reads every merged junction and the band's feed alone leaves it out.
---

# A junction the band cannot hang still keys the legend

`buildJunctionsBandFeeds` leaves out a junction with a foot on no displayed
region (`junctionFootRegions`), while `junctionLegendKeys` in
`junctionViews.ts` keys every junction in `junctionSections`. With the spliced
volvox reads over `ctgA:400-700` and `ctgA:1000-1300` the band draws neither
junction and the key still shows "Forward transcript strand". `drawsJunctions`
and `bandChips` read the same list, so the strip and its chip may stand empty
too; that part is read off the code and not shot.

The tables follow the display: `junctions.shown` is false for such a junction,
and `junctionLegend` keys it as the display does, so a fix changes both at once.

Filter `junctionSections` itself through `junctionFootRegions` against the
displayed regions, so the feed, the key, the chips and `drawsJunctions` read one
list and the feed's own test goes. `junctionSections` reads the on-screen region
set and must not reach the layout, which `junctionsStripKeys` comes from; check
that the strip a lane reserves does not start to follow the pan. Pin with the
two-loci spliced case in `alignmentsGeometry.parity.test.ts` and a legend
assertion beside it.
