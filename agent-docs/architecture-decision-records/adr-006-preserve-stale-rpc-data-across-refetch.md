---
status: Accepted
summary: "A refetch keeps the stale per-region data drawn; only a payload whose shape the change decides is dropped"
---

# ADR-006: Preserve stale region data across a refetch

## Status

Accepted. The data is the `loadedRegions` store, bounded by `evictRegionStore`.

## Context

Clearing a display's region data on every settings change, pan and reload
blanked labels and glyphs for about 300 ms plus the RPC. It was defended as
"honest feedback" and read as a bug; the spinner already says loading.

## Decision

- **A settings change clears nothing.** `invalidateSettings` supersedes the
  fetch; every held region then fails `isCacheValid` on its `fetchInputs` and is
  refetched while it draws under the `staleSettingsDrawn` scrim.
- **A display drops what is wrong rather than stale** through
  `clearSettingsBakedData`: the variant matrix's cell payload is one matrix over
  every visible region.
- **A displayed-regions change and `reload()`** empty the store
  (`clearAllRpcData`).
- One keyed invalidation covers a display's settings (`rpcProps()`), with no
  guard on whether data is loaded: a guard on `loadedRegions.size` dropped every
  setting changed during a fetch.

## Rejected

- **One autorun per setting.** Two settings in one action fire twice.
- **`reaction` over an object with a custom `equals`.** It needs the comparator
  only because the object is always fresh.
- **Keeping the clear so that "Show only genes" never shows a stale feature.**
  Most settings restyle rather than refilter, and their stale frame is right.
- **Preserving alignments arcs alone while the pileup clears.** They would float
  over an empty track.

## Revisit if

Stale features visible after a filter change draw a complaint: split settings
into data-shape (clear) and rendering (preserve).
