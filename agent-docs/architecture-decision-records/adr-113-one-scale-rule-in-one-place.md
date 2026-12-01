---
status: Accepted
summary: "A scale is declared on the channel it scales; a quantitative color ramp resolves on the main thread against a domain unioned over loaded regions, so an unpinned ramp agrees across regions. The `encoding.y` half is superseded by ADR-141"
---

# ADR-113: One scale rule, in one place

## Status

Accepted (2026-09-10). The `encoding.y` half is
[ADR-141](adr-141-one-y-scale-the-displays.md)'s; the color members are spelled
as [ADR-151](adr-151-a-channels-scale-is-spelt-as-scales-y-spells-one.md) has
them. [GRAMMAR_OF_GRAPHICS.md](../reference/GRAMMAR_OF_GRAPHICS.md) is the operational doc.

## Context

A quantitative color resolved in the worker, per region, and its domain is not a
property of the region: it is the extremes of every region loaded. So one value
painted two colors in two blocks of one view, and the legend could show only one.
The y axis had already solved this with a domain uniform.

## Decision

**A scale is declared on the channel it scales, and resolved wherever that
channel's cost says.**

- A categorical color resolves in the worker. A quantitative one ships raw values
  and the region's extent; the display unions the extents and hands the shapes a
  ramp as uniforms plus a LUT texture (`markColor.slang`), on every mark
  including `span` and `text`.
- **The ramp rides the color lane reinterpreted**: one 4-byte slot holds packed
  ABGR or the value's float32 bits, `rampMode` saying which.
- **Canvas2D bakes** (`paintColors`), memoized by domain, scale type and LUT.
- The declared scale does not cross the wire.
- A pinned domain is every region's.

## Consequences

- Shipping raw is cheaper than resolving in the worker (305 to 259 ns a
  feature). The Canvas2D repaint is 1.01x at an unchanged domain and 1.08x at a
  moving one.
- A value outside every loaded region has never been seen, so an unpinned domain
  grows on a pan.

## Rejected alternatives

- **A second instance attribute for the value.** 4 bytes on every mark, ramp or
  not.
- **The ramp stops as a uniform array.** Viridis is 256 stops, and eight is a
  different gradient from the one Canvas2D and the legend index.
- **Resolving per instance in the painter.** Refused because the domain is what
  changes, not on cost.
- **Shipping the declared y scale to the worker.** A linear/log toggle would
  refetch every region.
- **A per-mark y scale.** `resolve: { y: 'independent' }`, which needs a second
  axis in the chrome.
