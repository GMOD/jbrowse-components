---
name: small-fixes-in-the-mark-display
description: "Mark display faults left by the 2026-12-24 review: bins of two widths cut at the fetch edge, links drawn once for a stretch shown twice, a link's hover searching every link, a smoothed line breaking in narrow frames, a Save filter at a bigWig cut."
---

# Small fixes in the mark display

Each was reproduced with a probe on 2026-12-24 and left for the reason given.

## Save track data drops a bigWig record on a filter's cut

`score >= 0.7` drew 9,786 records and saved 9,771, since the plot tests a float32
lane with the cut rounded alike and the export tests the feature's float64
(`getTest`, `fieldPredicate.ts`). A cut with a finite float32 spelling agrees.
