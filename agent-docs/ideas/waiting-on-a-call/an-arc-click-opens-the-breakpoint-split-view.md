---
name: an-arc-click-opens-the-breakpoint-split-view
description: The read-connection band is the first SV evidence a reader sees and no gesture on an arc leads anywhere; a left click could open the split view at the junction, a right-click could offer the mate, and the hover could name the VCF record.
---

# An arc click opens the breakpoint split view

An aggregate arc has this: a right-click offers its details and the split view at
its breakends (`junctionLaunch`), whose orientation its feet carry. What follows
is the per-read band.

`useAlignmentsBase.ts` drops a click on an arc and `contextMenuTargetForHit`
returns no target, so a reader who spots a junction must find a read under it.
The call is whether an arc is clickable at all.

- **Left click.** `ArcHit` carries `x1`, `x2` and support, `TickHit` its `bp` and
  partner refNames; either becomes `buildPairedEndMateFeature`'s feature and
  `launchBreakpointSplitView` takes it. Missing from the hit: breakend
  orientation (no arc carries `p1Dir`/`p2Dir`, which stop at
  `PendingArcEndpoints`, and a tick coalesces junctions), the junction for a mate link (its ends are fragment edges, an
  insert off), and read ids.
- **Right click.** Centre on the mate, open the far side, copy the junction:
  decide the item set first. `ArcMarkHit` drops the `ArcBandHit`, and
  `ContextMenuHit` requires a `block`, an invariant the split-state sort bugs
  earned, so do not relax it casually.
- **The hover names the record that calls it.** Join by coordinate over what is
  loaded: an arc's hover adds the VCF record within a few bases, printing the
  distance; a breakend record's hover says whether the band draws an arc there.
  **Not its support count**: a mate-pair arc merges on exact coordinates, so
  `support` is 1 for nearly every pair. Print raw FORMAT values, never a
  normalized ref/alt: `DR/DV` counts reads in Sniffles2, cuteSV and Severus and
  pairs in DELLY. The SV inspector keeps samples as raw strings
  (`importAdapters/VcfImport.ts`), so `DV` cannot be sorted.
