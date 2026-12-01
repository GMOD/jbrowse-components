---
name: fetch-reads-whose-soft-clip-reaches-the-window
description: With soft clips shown, a read aligned outside the loaded window never arrives, so a long read's kilobase tail vanishes as you pan off a breakpoint. A worker-side fetch of region ± a constant reach would bring it back; time that fetch first.
---

# Fetch reads whose soft clip reaches the window

With **Show soft clipping** on, a read whose aligned part is past the loaded edge
but whose clip reaches back is never fetched, so panning 1 kb off a breakpoint
drops every kilobase tail. On HG002 ONT UL, 20:10-11 Mb, clips are p90 102 bp, p95
353 bp, p99 8.7 kb, max 270 kb; a reach of 2, 10, 30 kb covers 26%, 70%, 89% of
clips ≥ 1 kb.

The shape that survived review: fetch and gate-measure `region ± 10 kb` (a
constant; "the longest clip in the first fetch" fails inside a deletion) in one
adapter call and keep reads whose clipped span overlaps. `@gmod/bam` emits a clip
only when its junction is inside the window, so a flank read needs a softclip-only
walk; the clamp in `softclipBases/buildArrays.ts` and the reach test share one
helper. The new reads reach split-junction counts, `tables.ts` and chain
judgement, each needing a decision. Widening the display's own region (67x at base
zoom) was rejected.

**The number**: fetch time and bytes for both at 150 bp, 1.5 and 15 kb on
`1000x.shortread` and `200x.longread`, BAM and CRAM.
