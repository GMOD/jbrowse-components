---
status: Accepted
summary: "`LinearGCContentDisplay` retires onto `LinearWiggleDisplay` drawing a `GCContentTrack`; window, step and mode live on `GCContentAdapter`, which declares its value domain via `getValueDomain`. GC is its own track, no longer a reference sequence display"
---

# ADR-176: GC content is a track the wiggle display draws

## Status

Accepted (2026-09-26). The same shape as
[ADR-143](adr-143-one-quantitative-display-and-facet-is-the-layout.md)'s
multi-wiggle retirement.

## Context

The GC display was the wiggle display's model, schema and component plus
three settings, `windowSize`, `windowDelta` and `gcMode`, which
`GCContentAdapter` declared too. The display always wrote its own over the
adapter's, defaults included, so an adapter config spelling `gcMode: 'skew'`,
as the user guide said to, drew content. It also pinned a content axis to
[0, 1] through an override only it had.

## Decision

- **The adapter holds the three settings**, since it computes from them. The
  `GCContentTrack` model reads them off it, and its `trackMenuItems` add a GC
  parameters submenu (content or skew, Window size, Step size) beside the
  wiggle display's own items, so the window is one menu away. Writing the
  adapter refetches through `settingsFetchInputs`, which holds the adapter
  config.
- **The data says its bounds.** `BaseFeatureDataAdapter.getValueDomain` is the
  interval an adapter's values lie in by definition, `undefined` by default;
  the wiggle executor carries it on each region's result and
  `defaultScoreDomain` reads it, so config bounds still win. The GC adapter
  answers [0, 1] for content.
- **`GCContentTrack` holds a scoped wiggle schema** defaulting
  `summaryScoreMode` to `avg`, as ADR-172's multi track does.
- **v4 configs load**: the wiggle display retires both GC display names, and
  the GC plugin's `Core-preProcessTrackConfig` handler (`liftGCSettings`) moves
  the settings off the display entry and `displayDefaults` onto the adapter.

## Consequences

- GC is no longer a display of the reference sequence track; its "Add GC
  content track" makes the track. The eight test configs that hosted one drop
  the entry, and a session that showed the reference track in GC mode opens
  it as the sequence display.
- With a fixed `step`, zoom inside a loaded region refetches nothing; an
  `auto` step refetches across a rung (below, and ADR-125).
- The browser suite's two GC captures read `test_data/volvox/config_gc.json`,
  whose tracks carry the 500 bp window on their adapters.

### The adapter speaks `op`, `window` and `step`

The GC adapter's three settings are `op` (`content`, `skew` or
`cumulativeSkew`), `window` and `step`, the words the mark display's `aggregate`
and `bin` steps use; the schema's `retired` map lifts `windowSize` and
`windowDelta` (`gcMode` was only ever config in v5 betas). `step`
defaults to `'auto'`: the largest 1/2/5 rung at or under one point per pixel at
the wiggle display's `resolution`. The adapter declares that rung as its zoom
range, so a zoom across a rung refetches, and the sequence comes back from the
range cache. A window narrower than the step widens to it, which keeps the
output at one or two bins per pixel when zoomed out. `op: 'content'` matches the
menu's "GC content".

### Cumulative skew counts bases, not windows

`cumulativeSkew` is the count of G minus C from base 0 to each bin's end. Summing
windowed skew instead would make the curve depend on the window and, with an
`auto` step, on the zoom. The cost is reading from the start of the sequence, so
`getRegionByteSize` answers the region's end and the gate asks past 10 Mb.
