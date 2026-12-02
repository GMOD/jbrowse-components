---
name: the-feature-details-split-view-link-offers-the-junction-chain
description: A breakend's right-click opens the split-view dialog offering the whole chain of junctions; the same record's feature-details link opens it on two ends only, because `LaunchBreakendPanel.tsx` passes no `findJunctionsNear`. Ruled build, so both doors offer the chain.
---

# The feature-details split-view link offers the junction chain

The right-click item (`breakendSplitViewMenuItem.ts`) passes
`findJunctionsNear: makeFindJunctionsNear(self, assemblyName)` to
`launchBreakpointSplitView`, so its dialog offers the chain of junctions past
the record. `LaunchBreakpointSplitViewPanel` in `LaunchBreakendPanel.tsx`
launches the same record without it, so from feature details the dialog
offers only the record's two ends. Trigger: any breakend VCF, opened from its
feature details.

**Ruling: build it.** Both doors open one dialog on one record, and nothing
records a reason for them to differ.

- Read the widget's `trackConfiguration`
  (`BaseFeatureWidget/stateModelFactory.ts`), which still resolves after the
  track closes. `makeFindJunctionsNear` reads `self.adapterConfig`, so pass the
  widget with that config. A widget with neither `track` nor `trackId`
  launches as today.
- Pin it with a widget test that the link's launch receives a
  `findJunctionsNear`, in the shape of `breakendSplitViewMenuItem.test.ts`'s
  read of the launch arguments.

Split out of
[the-split-view-launch-dialog-offers-the-sessions-evidence-tracks](../waiting-on-a-call/the-split-view-launch-dialog-offers-the-sessions-evidence-tracks.md),
whose track checklist stays a call.
