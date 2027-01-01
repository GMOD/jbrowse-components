# LinearAlignmentsDisplay

- **Put a getter that computes in a sibling module** (`groupLayout.ts`,
  `lanes.ts`, …), leaving the model getter as the memoized adapter.
- **Put a getter reading only `configuration` in `configSlotViews.ts`, and a
  setter writing only a slot in `configSlotActions`.** One that touches any
  other member stays in the chain (`setCollapseSections` clears height
  overrides).
- Invalidation tiers: `rpcProps()` refetches, `groupLayoutContext` relayouts,
  `readColorContext` rebakes, `arcsByGroup` rebuilds arcs, `renderState`
  repaints. No fetch-result derivative in `rpcProps()` (it loops), no color in
  `groupLayoutContext`, no hover or selection in `renderState`.
- Read the painted color through `colorSetting`, `colorEncoding` or
  `colorField`, never `configuration.encoding.color` (ADR-292). Keep the order
  of `CHAIN_LEVELS`: a `range` with no `domain` indexes it.
- A lane's answers are fields (`buildLanes`), not a by-key collection. Never
  gate first paint on a laid-out map: an empty grouped fetch has zero lanes.
- The collapsed path must not merge spans; its overlap tint carries depth.
- `renderBlocks` reports paint off the synced region, never off a band with
  pixels, or an empty window stays at "Loading".
- `hiddenGroups` filters coverage stats, legend, junctions and arcs (before
  `poolArcScale`) too.
- Read `configuredHeight`, not `height`: unset is 250 px (less where
  `openingHeight` sizes it from the reads), 100 with the pileup hidden, and a
  `number` default would lose a written 250 to `stripDefault`. A size editor
  reads `markHeight`; `featureHeight` is fit-squeezed.
- **Two stacks.** `laneBandsInput` (stated) feeds the row budget and setters and
  keeps the pileup's floor, so hiding the pileup relays nothing. `bandHeights`
  paints. Which strips reserve reads `drawnLaneBandsInput`, never fitted
  heights, and the fit budget reads fetch-tier inputs only, or it cycles.
- A mark's `enabled` is its hit gate. `performHitTest` also drops per-base steps
  above `SNP_HIT_MAX_BP_PER_PX`, and soft-clip ink needs `hitTestSoftclipBase`,
  or a miss opens the browser's menu. Never take `hits[0]` of a
  `Flatbush.search`.
- Build context-menu items from `contextMenuFeatureId`; items needing the
  feature go after, through `withContextMenuFeature`.
- Chain layout gets no `sort`. `placeRect` cannot assume start order. Ask
  `drawsJunctions` and `drawsConnectors`, not the `show` settings.
- In shaders, `bpToClipX`, never `hpClipX(hpSplitUint(…))`; screen x is not
  start/end ordered. Junction count labels alone stay an SVG overlay.
