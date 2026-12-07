---
status: Accepted
summary: "The facet is a display setting, not `marks[].facet`, with a display-level `transform` before it; the worker splits features by facet key and runs each mark's steps per section, and `pileup.groupby` is removed. Spelling superseded by ADR-131"
---

# ADR-130: A facet is the display's, and splits before each layer's steps

## Status

Accepted (2026-09-18).

## Context

The mark display's facet sat on a mark (`marks[].facet: { field, domain }`)
and ran after that mark's steps, offsetting the rows a `pileup` grouped by the
same field. A facet partitions a whole display, and the per-mark spelling
could not say that:

- The first mark declaring a facet set the chips, the order and the Sections
  menu, while every other mark's facet still reached the worker and its
  section table was folded in under the first mark's field.
- A mark with no facet kept rows of 0 and drew in the top row of the first
  section, at `1 / rowCount` of the plot.
- A step that made new features — `coverage`, an `aggregate` not grouped by
  the field — dropped the field, so its output filed under `field: none`.
- The partition had to be written twice. A facet without `pileup.groupby` left
  sparse sections (four features over seven rows); a `pileup.groupby` without a
  facet overlapped its groups on the same rows.
- The worker capped each region on its own, so a value could be its own
  section in one region and merged in another, and the values merged into the
  overflow section drew over each other on the rows their own stacks gave
  them.
- A hidden section's instances were parked on the row after the last band.
  The row height is `floor(plot / rowCount)`, which usually leaves that row
  inside the plot, so the hidden reads still drew; the key and the value axis
  kept them too.
- The domain crossed to the worker, so every Sections move refetched.

## Decision

**The facet is the display's**, one setting the feature and mark displays
share. This record spelled it as two flat slots, `facetField` and
`facetDomain`; [ADR-131](adr-131-a-categorical-channel-is-one-config-object.md)
supersedes that spelling with the `facet` object the same day, and the level
and semantics here stand. **A display-level `transform`** takes the same steps
a mark does and runs before the facet, where a field the facet reads is made.

**The worker splits before each mark's steps** (`facetLayers`): the display's
steps run, the features split on `categoricalField(field).key`, each mark's
steps run over each section alone, a section is as tall as the tallest mark
packed it, and each layer's stacked rows come back beside its features,
which the encoder takes as the row channel's values. The request carries
`facet: { field }` and no domain.

**The main thread owns order, cap and visibility.** `facetLayout` caps over
every loaded region's keys in natural order, keeps each merged value's band
inside the overflow section, orders by the domain and drops the hidden
sections. `facetRegion` moved a region's rows onto that layout and
filtered a hidden section's instances out of every lane, rebuilding the hit
index (`hitIndexOf`); the key and the extents were then read off what is
drawn. Since ADR-165's stage 3 the rows are keys a row table places, and a
hidden section hides through the table.

## Consequences

- A faceted section is the unfaceted mark over that section's features,
  offset; `featureTransforms.test.ts` pins it, and a coverage mark counts each
  section's depth.
- `pileup.groupby` is gone. A facet on a computed field puts the formula in the
  display's `transform`, or names the field as a `jexl:` expression.
- No migration from `marks[].facet`.
- A hide toggle filters each faceted layer and rebuilds its hit index, an
  O(n log n) pass per layer per region on a click.
- A glyph key over a different field than the color's drops a value when its
  glyph is no longer drawn, which is exact only while no two values share a
  glyph; the color key is keyed by the color, as the feature display's is.

## Rejected alternatives

- **Keep the per-mark facet and fix the fold.** Two marks faceting two fields
  still have one chip row between them, and a mark without a facet still has
  no section to draw in.
- **Encode each section separately and join them in the worker.** Exact
  per-section tables, but a `span`'s color ramp resolves in the worker, so
  each section would take its own ramp domain; one encode per mark keeps the
  region's.
- **Park hidden instances on a far row.** The hit index, the key and the axis
  would still see them.
- **Cap in the worker, domain first.** It puts the domain in the fetch key,
  and a region's cap disagrees with its neighbour's.
- **Partition the alignments reads on the main thread, so a regroup refetches
  nothing.** Each section's coverage runs in the worker, so it would move too.
  Measured 2026-12-06 with `groupsOfFetch` over a 10 kb window of
  `1000x.shortread.bam`: grouping by strand, `mapq`, `pairOrientation` or a
  tag costs 1.07–1.13x the ungrouped 75 ms and `svKind` 1.34x; on
  `1000x.longread.bam` every facet is within 1.07x of 314 ms. A regroup costs
  no time a reader feels.
