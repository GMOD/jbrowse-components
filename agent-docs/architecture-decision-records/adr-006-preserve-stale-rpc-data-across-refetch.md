---
status: Accepted
summary: "Preserve stale `rpcDataMap` through a refetch"
---

# ADR-006: Preserve stale `rpcDataMap` through a refetch

## Status

Accepted. A settings change preserves data on every per-region display: the
settings and adapter axes are in `regionFetchKey`, so a held region reads stale
and is refetched under the `staleSettingsDrawn` scrim. The test below governs
`clearDisplaySpecificData`, which runs on a displayed-regions change and on
`reload()`.

## Context

Clearing `rpcDataMap` on every settings change, pan and reload blanked labels
and glyphs for about 300 ms plus the RPC. It was defended as "honest feedback"
and read as a bug; the spinner already says loading.

## Decision

**Preserve** a display's per-region data where it can be drawn at another
`bpPerPx` than it was fetched at and still be trusted (canvas features: bp-space
coordinates, layout re-derived on the main thread). **Clear** it where it is
baked at the fetch zoom (alignments' compact-zoom glyph pixels).

The test is per display, not per plugin: `LinearBasicDisplay` preserves and
`LinearMultiRowFeatureDisplay` clears. A display that preserves caps growth by
pruning out-of-viewport regions before it fetches
(`pruneRpcDataMapToVisible`). What a settings change may still drop is a payload
whose shape the setting decides, through `clearSettingsBakedData`.

One keyed invalidation covers a display's settings (`rpcProps()`), with no guard
on whether data is loaded: a guard on `loadedRegions.size` dropped every setting
changed during a fetch.

## Rejected

- **One autorun per setting.** Two settings in one action fire twice.
- **`reaction` over an object with a custom `equals`.** It needs the comparator
  only because the object is always fresh.
- **Keeping the clear so that "Show only genes" never shows a stale feature.**
  Most settings restyle rather than refilter, and their stale frame is right.
- **Preserving alignments arcs.** They are computed from the pileup, which must
  clear, so they would float over an empty track.

## Revisit if

Stale features visible after a filter change draw a complaint: split settings
into data-shape (clear) and rendering (preserve).
