# tree-sidebar

- Build a `ClusterMatrix` in row order and keep it a `Map` through the RPC. A
  plain object hoists integer-like keys, so the returned indices name the wrong
  rows; `Object.keys` on a `Map` compiles and returns nothing.
- hclust rejects non-finite input, so the app imputes and the R script imputes
  the same way. Change both. A wiggle column with no coverage is NaN, not 0,
  which put a bedMethyl sample with no coverage beside the unmethylated ones.
- A truncated WebGPU dispatch raises no error and leaves zeros, so
  `distanceSpotCheck.ts` stays. Check the kernel on fractional input
  (`probe-gpu-distance-matrix.ts --fractional`): integer dosages match f64
  whatever it does, without the Kahan sum imputed means drift 3.6e-5 at 20,000
  columns.
- Leaf _i_ draws on row _i_. Every action that moves rows goes through
  `setRowOrder`, and `computeClusterHierarchy` takes `drawnRows` and
  `rowsContentHeight`, never the viewport, or a plausible dendrogram labels the
  wrong rows.
- No provenance means the tree arrived as data, and only such a tree rotates at
  parse. A computed one was rotated by its run. Write tree and provenance in one
  action; names alone do not change on a pan.
- Shared code reads the mixin's API (`rowSort`, `resolvedRowColors`), never the
  config behind it. A reset returns to the config.json, since empty writes a
  delta over an admin's order. Every writer flushes through
  `persistTrackConfigNow`.
- `color` is a row's own and `rowColor` the resolved one. `LabelledRow` is
  structural, so a color under another name type-checks and paints nothing. A
  third color is derived (wiggle's `markSources`).
- Colors deal over `rowColorDealRows`, the source order. Find the key by
  `ROW_COLOR_SCALE_ID`, never at index 0, and ask `rowAnnotationColumns` which
  annotation columns draw.
- A display overrides `rowsHeaderHeight`, never `rowsTopOffset`: MST shadows a
  redefined getter silently. It sizes its plot from `rowsLeadHeight`, and an
  export places each y through `exportedY`.
- Gate the gutter on `treeIsShowing`, not `rowTree`; a stale tree is not drawn.
- hclust's `toNewick` quotes names, so do not escape here too. `quoteRName` is
  the R side's own.
- Mark rows in runs (`rowRuns`); a rect per row blends twice at each boundary.
- Paint over rows through `TrackOverlayPortal`. A display sits in
  `contain: strict`, so no `z-index` escapes the view's masks. The picking box
  and resize handle stay inline, where `RowsPanel` binds its wheel listener.
- Don't `import()` this barrel: it is also imported statically, so the rest of
  it lands in an async chunk (608KB against 539KB).
