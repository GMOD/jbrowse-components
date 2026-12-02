---
status: Accepted
summary: "The quantitative display's `color`, `posColor`, `negColor`, `useBicolor`, `bicolorPivot` and `densityColorRamp` are one `color` object, a CSS string or a field through a scale; `bicolorPivot` is `origin` and the layout default is `effectiveColor`"
---

# ADR-144: One color object on the quantitative display

## Status

Accepted (2026-09-19). Follows [ADR-142](adr-142-one-value-scale-object.md) and
[ADR-143](adr-143-one-quantitative-display-and-facet-is-the-layout.md). Members
are spelled as
[ADR-151](adr-151-a-channels-scale-is-spelt-as-scales-y-spells-one.md) has them,
and [ADR-153](adr-153-every-display-resolves-its-color-through-one-function.md)
resolves them.

## Context

Every other display spelled color as one object. The quantitative display
spelled it six ways: two colors of a cut, where the cut sat (which was also
where bars grew from), a boolean switching to a third color that density
ignored, a wiggle-only ramp enum beside a shared `ramp` slot, and a
`preProcessSnapshot` inferring the boolean from a bare color.

## Decision

**`color` is the one color setting.**

| the picture | the object |
| --- | --- |
| bicolor xyplot, line, scatter | `{ field: 'score', scale: 'threshold', domain: [], range: [neg, pos] }` |
| one solid color | `'#…'` |
| density, the white-centred fade | the same threshold pair |
| density, a ramp | `{ field: 'score', scale: 'linear', scheme: 'viridis' }` |
| a color per source | `{ field: 'source', scale: 'categorical' }` |

- An empty threshold `domain` cuts at `origin`. A ramp with no `domainMid` runs
  straight across the y domain; with no `range` or `scheme` it is viridis, and a
  one-color `range` runs from white to it.
- **`bicolorPivot` is `origin`**, the value bars grow from and what a color
  scale reads where its own domain says nothing.
- **`domainMid`** is the value a ramp's middle stop sits at. Both sides of it
  keep one scale, the farther end of the domain reaching its end stop.
- **`effectiveColor` is where the layout decides**: several sources in one plot
  box default to `{ field: 'source' }`, anything else to the threshold pair. A
  resolved getter, since a slot default cannot move with the layout.
- **Color is no fetch key.** The worker does not split by sign: that split cost
  it 57–85 ms per region at 1000 signed sources and doubled what a region
  shipped and retained, and `origin` is a uniform.
- A key follows the scale: a ramp, a row per source, a row per declared cut,
  none for a string or for a cut at the origin.
- **The arrangement dialog edits the plot's two colors** (`plotColorLine`), and
  its "Edit as JSON..." opens the shared box for what two swatches cannot say.

## General rule: worker or `gpuProps`

Where a setting feeds an expensive per-feature loop and rarely changes, a
refetch through `rpcProps()` is acceptable. Move the work to `gpuProps` only
where the setting changes often **and** the per-feature work is cheap or
expressible as a uniform: a `gpuProps` identity change re-encodes every cached
region on the main thread.

## Rejected alternatives

- **`posColor`/`negColor` as named slots beside the object.** Two spellings for
  a two-entry range under a threshold scale.
- **A `bicolor` boolean.** It cannot also say `categorical`.
- **`origin` inside the color object.** Bars grow from it, which no color
  setting decides.
- **A wiggle-only `densityColorRamp` enum.** Two members, one meaning "no ramp".
- **The sign split moved to the main thread.** O(cached regions x features) on
  every region arrival.
- **Wiggle's instance packers moved to the worker.** The packers cost 9-515 ms a
  region at 1000 sources, but color, plot type, summary mode and re-sort re-pack
  without a refetch, so the main thread keeps the packers and the score arrays
  they read, and a worker-packed buffer would stay resident beside them for the
  region's life, packed under whatever color and row order held at the fetch.
  Cutting the 1000-source cost is
  [wiggle-instance-records-carry-per-row-constants](../ideas/ready/wiggle-instance-records-carry-per-row-constants.md)'s:
  its row table makes a recolor one upload, and literal word offsets are its
  encode lever.
