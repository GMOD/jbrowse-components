---
name: the-split-view-launch-dialog-offers-the-sessions-evidence-tracks
description: A breakpoint split view opens holding whatever its launcher carried, often nothing; the launch dialog could list the session's alignment, variant and quantitative tracks pre-ticked, and every launch path could pass the callset it came from.
---

# The split-view launch dialog offers the session's evidence tracks

A split view opens holding whatever its launcher carried: nothing from the SV
inspector without `drilldownTracks`, a copy of its own view from a read
(`openOrReuseSplitView`, `openSplitView.ts`).

- The choice dialog gains a checklist of the session's alignment, variant and
  quantitative tracks for the assembly plus `drilldownTracks`, pre-ticked, the
  originating callset first, remembered beside the window size. With a `view` it
  adds to the copy.
- Every launch path passes its callset. `LaunchBreakendPanel.tsx` passes neither
  it nor `findJunctionsNear`, so the dialog from feature details never offers the
  chain the right-click does; `makeFindJunctionsNear` wants a node with the
  track's `adapterConfig`, which the widget resolves from `trackId`.

The call is the dialog growing a list.
