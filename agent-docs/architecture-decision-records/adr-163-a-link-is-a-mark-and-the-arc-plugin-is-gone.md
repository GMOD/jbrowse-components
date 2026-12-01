---
status: Accepted
summary: "The mark display gains a `link` mark, a stroked curve from `x` to `x2` (possibly on another sequence) with a `mate` transform, drawn once over the whole canvas; `@jbrowse/plugin-arc` and its two displays are deleted"
---

# ADR-163: A link is a mark, and the arc plugin is gone

## Status

Accepted (2026-09-25), Colin's call to delete `plugins/arc` outright.
[GRAMMAR_OF_GRAPHICS.md](../reference/GRAMMAR_OF_GRAPHICS.md) carries the operational
description.

## Context

The tree drew a curve between two genomic positions in four hand-written places.
The arc plugin was 4.4k lines of main-thread Canvas2D with its own RPC, layout,
hit test and fetch, every channel a `jexl:` callback. The worker's positions have
no refName lane, so a mate elsewhere could not be an `x2`, and every mark drew
per block, so no GPU pass could join two regions.

## Decision

- **The mark is `link`**, GenomeSpy's word, from `x` to `x2`, `dome` or `arc`.
  Past three view widths the ellipse becomes a circle whose legs rise from each
  foot, by the view's width so two blocks draw one curve.
- **`x2` takes `{ refName, pos }`**, filed in a dictionary lane and resolved once
  per fetch, through aliases, to a displayed region or none.
- **Both feet place through a uniform table of displayed regions**, anchored
  under the view's left edge so an offset stays inside float32. A pan writes the
  table and no buffer. 256 entries; past that a stem.
- **A link draws over the whole canvas** (`spansView`), and copies of one curve
  are deduplicated by unordered feet to the lowest region holding a foot.
- **`size` is a channel**, a raw lane through a uniform scale whose open ends the
  display unions. `encoding.size` is its one spelling.
- **A `mate` transform** makes one feature per other end a record states.
- **`linkMark`** measures the distance to the analytic curve (`coverage:
  analytic`).
- v4's two arc display types load as links (`LinearMarkDisplay/retired.ts`); their
  callbacks into deleted jexl functions drop.

## Consequences

A curve with both feet off screen draws nothing, and a link paints after every
per-block mark.

## Rejected alternatives

- **The arc displays as presets.** Two display types kept to say one `marks`
  entry.
- **A view-space DOM overlay for cross-region links.** A second drawing path with
  its own hover and export.
- **Resolving the far foot in the worker.** Every region change would refetch.
- **A bezier on the GPU.** A cubic has no exact distance.
- **`size` resolved to px in the worker.** One value at different widths in two
  blocks.
