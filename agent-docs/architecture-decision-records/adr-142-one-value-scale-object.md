---
status: Accepted
summary: "Every quantitative display writes its y scale as one object built by `valueScaleSchema` (now `encoding.y`, ADR-238), holding the type, domain ends, quantile and axis guides; `ScoreScaleMixin` reads and writes it"
---

# ADR-142: One value-scale object, on every quantitative display

## Status

Accepted (2026-09-19). Generalises
[ADR-141](adr-141-one-y-scale-the-displays.md). The object is `encoding.y`
([ADR-238](adr-238-every-display-speaks-vega-lite.md)), and the autoscale mode is
one quantile
([ADR-179](adr-179-an-open-scale-end-follows-one-quantile.md)).

## Context

Five displays drew a value axis and spelled its scale four ways. Wiggle had seven
flat slots, two of which widened a shared table; `minScore` and `maxScore`
defaulted to `Number.MIN_VALUE` and `MAX_VALUE` as "unset" sentinels every
reader resolved and the docs published; and three displays published slots that
did nothing.

## Decision

**One factory, one object.** `valueScaleSchema`
in wiggle-core returns a closed schema,
one scale per aesthetic, owned by the plot.

- An unset `domainMin` or `domainMax` autoscales that end (`maybeNumber`).
- The menu derives from the scale's own enum, so a radio cannot offer a value
  the display rejects.
- The mark display scans its `y` lanes over the visible window, as the wiggle
  family does, so a pan can move its axis.
- **A partial write merges** unless the schema declares `writes: 'whole'`
  (ADR-232).
- **The scale owns its guides**: `rules`, `title`, `grid`, on every display,
  drawn per axis. A host-level list ruled two scales with the same lines, and a
  faceted track drew none. Rules widen the domain. A rule naming no color draws
  in the chrome's grey, so a red threshold is its author's claim.
- **A caption draws once per scale**, beside the bands, and only where a config
  writes `title`. Deriving it from the field printed raw names over the data.
- While the density tier stands in, the coverage band draws a scale of its own
  over bin counts, without the depth title, rules or pinned ends.
- No scale member crosses the wire.

## Rejected alternatives

- **One fixed object, no factory.** It re-adds slots a display does not read.
- **Flat slots documented as a group.** `minScore` and `domainMin` stay two
  names, and the sentinels stay.
- **The autoscale mode beside the scale.** It is how the domain's open ends are
  chosen.
- **GenomeSpy's `domain: { source: 'viewport' }`.** Nowhere to put a
  parameterised mode.
- **A migration lifting the flat keys.** v5 takes no config migrations. (Later
  lifts are declared as `retired` spellings.)
