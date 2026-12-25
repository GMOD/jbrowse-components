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
- **A link draws over the whole canvas** (`spansView`), once per place its feet
  are shown: copies of one curve share their unordered feet and their row, and
  of those whose feet stand in the same two displayed regions the lowest
  region's draws. See
  [A stretch shown twice](#a-stretch-shown-twice-draws-its-links-in-both).
- **`size` is a channel**, a raw lane through a uniform scale whose open ends the
  display unions. `encoding.size` is its one spelling.
- **A `mate` transform** makes one feature per other end a record states.
- **`linkMark`** measures the distance to the analytic curve (`coverage:
  analytic`).
- v4's two arc display types load as links (`LinearMarkDisplay/retired.ts`); their
  callbacks into deleted jexl functions drop.

## Consequences

A curve draws only from a region that fetched its record, so a pair on two
contigs neither of which has been on screen draws nothing. A link paints after
every per-block mark.

### A stretch shown twice draws its links in both

Copies were first deduplicated by their feet alone, so a region repeated, one
overlapping another, or a circular genome shown for more than one turn drew
rects in every copy and links in the first (`linkOwners.ts`). Each foot now
joins the nearest place its mate is shown, its own region before any other:

- **A region that holds a record by its far foot alone turns the record** to
  stand on that foot (`withMateRegions`). A deletion fetched into the region its
  end is in then answers as the second record of a breakend pair does, whether
  or not a region shows its start.
- **A copy whose region holds neither foot** draws once, from the lowest region,
  and only where no other copy of the curve draws.
- **A pair written as one record at one foot** draws from the places that foot is
  shown. The mate's contig fetches no record to draw a second curve from.

Regions sharing no base draw as many curves as before, and a turned record
changes two things there. A foot no region shows runs off the edge of the region
holding the other foot, where it ran off the lowest region the record was fetched
into. And a link with a `y` counts in the domain wherever any of it lies between
its two feet on screen, both feet off it included (`linkSpans`), where only the
foot the record starts at did.
Owning 100,000 links on ada went from 105 to 114 ms on one contig and from 116 to
145 ms on one cut into 24 regions, once per fetch.

## Rejected alternatives

- **The arc displays as presets.** Two display types kept to say one `marks`
  entry.
- **A view-space DOM overlay for cross-region links.** A second drawing path with
  its own hover and export.
- **Resolving the far foot in the worker.** Every region change would refetch.
- **A bezier on the GPU.** A cubic has no exact distance.
- **`size` resolved to px in the worker.** One value at different widths in two
  blocks.
