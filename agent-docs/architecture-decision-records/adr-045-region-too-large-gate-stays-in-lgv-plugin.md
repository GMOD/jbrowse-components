---
status: Rejected
summary: "The region-too-large gate does not move to `@jbrowse/render-core`; ADR-030 bars the dependency and the gate's only composers are plugin-side, so the export surface was cut in place instead"
---

# ADR-045: The region-too-large gate stays in the LGV plugin

## Status

Rejected (2026-07) for render-core. The gate has since moved to
`packages/display-kit`, which may depend on `@jbrowse/core`
([REGION_TOO_LARGE.md](../reference/REGION_TOO_LARGE.md)).

## Context

`RegionTooLargeMixin` reads as display-foundation code and lived in the LGV
plugin, with five other plugins gating on its verdict. Moving it to render-core
was argued as layering and as an ABI reduction.

## Why not

- **render-core cannot host it.**
  [ADR-030](adr-030-render-core-package-static-import-only.md) makes it a leaf
  that never depends on `@jbrowse/core`, and the mixin needs `getConf`,
  `readConfObject`, `getSession`, `getContainingTrack`, `getContainingView` and
  `getRpcSessionId`.
- **Moving the leaf decouples nothing.** Consumers reach it through
  `MultiRegionDisplayMixin` or `GlobalFetchMixin`, which bring it.
- **The ABI win needs no move**: the verdict internals left the export surface
  in place.

`aboveForceLoadFloor` excludes the opt-in and force-load terms that `gateActive`
adds: MAF's `showSummary` reads it, and gate getters read `showSummary`, so a
floor that read the opt-in would close the loop.

## General rules

- Where the argument for moving code is "it belongs in the foundation layer",
  check what the consumers import first. If they reach it through something that
  stays put, the move buys the diagram and nothing else.
- Where a shared home for a helper needs a new dependency the helper alone
  justifies, count the dependency as part of the extraction's cost.
