# Features plugin

- **Keep a layout region's key and bounds on `LayoutRegionData`**, stapled at
  fetch time. Derived from `loadedRegions`, they vanish during the refetch
  window the display paints through. `layoutRegionFields` staples them, where
  the view draws the region included.
- **The packer works on runs** (`drawnAxis.ts`): regions side by side on one
  ref, in order. Map anything new it reads through the run's `toDrawnBp`, since
  raw genomic bp packs two features meeting at a collapsed-intron seam into one
  row. Only a label draws past its run's end, and runs one reaches share their
  rows (ADR-304), as do runs of one ref, so a feature drawn twice gets one Y.
- **`renderedLabelSet` (`LinearBasicDisplay/components/labelPositioning.ts`) is
  the only predicate for which labels draw**: the walker and the positioner read
  it. The packer does not: it reserves names and descriptions by
  `renderedLabelWidths` (`labelReservation.ts`), and the isoform badge and
  subfeature labels in `packRef.ts`, so a change to which labels draw goes in
  both. Disagreement fails silently, as reserved whitespace or overhanging text.
  `placeFeatureLabels` then drops a label that would start left of the view,
  after the packer reserved its room, and `forEachDisplayLabel` drops a part's
  label that meets a sibling's, so a consumer walking `forEachRenderedLabel` or
  `placeFeatureLabels` instead draws labels the screen hides. One asking about a
  few features narrows the data map it hands `forEachDisplayLabel`
  (`featureHighlightInk.ts`), keeping their `sharedLabelRowParent` siblings.
- **Measure label width at `renderedLabels.fontSize`, not `labelFontSize`**;
  they differ on the `bare` rung. What a rung reserved is `FitRung.reserved`;
  nothing re-derives it from the rung's name.
- **The fit ladder** (`fitLadderOrder.ts`) solves gene names over bodies at
  `fitMinScale` and other names at the labelled floor. Probe both ends of the
  decimation bisection, measure the features on screen rather than in the fetch
  buffer, and build the squeeze floor on the shortest drawn box. A sibling part
  label is dropped by bp spans, not by the x it slides to, so a pan never drops
  a pinned one.
- **The clearance before a name never reaches past a collapsed-intron seam**, or
  it collides with what runs into it and costs a fitted track every non-gene
  name.
- An unset color slot lets the file speak, a set `value` beats the file and a
  written `field` beats both; a UTR falls through to `encoding.color`.
