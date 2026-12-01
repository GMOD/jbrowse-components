---
status: Accepted
summary: "A row display's arrangement (order, labels, cluster tree, clade focus) is its `rows` config object, written as a session delta so undo, reset and share links reach it, with `rowColor` holding row tints. Supersedes ADR-143's `facet` layout"
---

# ADR-157: A row display's arrangement is the `rows` config object, written as session deltas

## Status

Accepted (2026-09-23). Supersedes ADR-143's "`facet` is the layout". The members
are spelled, and written, as
[ADR-257](adr-257-the-row-axis-owns-its-settings.md) has them (`domain` is
`sort`, `rowColor` is `rows.colors` and `rows.color`); `rows.field` names any
source attribute on the quantitative display
([ADR-270](adr-270-a-wiggle-row-per-source-attribute-overlays-its-sources.md)),
and a field change drops the arrangement.

## Context

The tree-sidebar displays kept a reader's arrangement in display state (order,
labels, colors, cluster tree, focus) beside a declared order in config, so one
row order had two stores. Display state died with the display instance, could
not be written by an author, and was invisible to undo, the changes table, share
links and "Save track settings".

## Decision

**`rows` is one config object**, written as session deltas through one mixin
(`TreeSidebarMixin`), on the quantitative, variant, multi-row, MAF and mark
displays.

- **Every arrangement writer flushes to the session at once**
  (`persistConfigurationNow`). The debounced saver waits 400 ms, and an undo in
  that window undid the previous change. A run's order, tree and provenance are
  one write and one undo step.
- **A reorder keeps the names it did not show**, behind the rows on screen.
- **Reset row order returns to the base config** (`baseTrackConfig`), so it
  never writes a `null` delta over an admin's declared order.
- **An arrangement write is by row name.** Discovered values sort, digits by
  magnitude.
- **MAF's guide tree is data** and never enters `rows.tree`. It draws while some
  rotation of it lists the declared order, whoever wrote that order, and a
  reorder no rotation produces hides it. The fetch key is the sorted `rows.kept`
  off config alone.
- **The mark display lays out one row per value of `rows.field`**, beside
  `facet`, which keeps sections with their chips. Under `rows: 'source'` a file
  with nothing in the window keeps its row.
- A clustering run or reorder turns its tree towards the declared order;
  provenance marks a tree as a run's, already rotated.
- `rows.kept` is a show-set and `facet.hidden` a hide-set: a newly discovered
  key is hidden by the first and shown by the second.

## Consequences

- Two views of one track share order, tree and focus.
- A clustered 2,500-sample track carries about 90 KB of newick and order, and a
  phased one about 230 KB, in autosave and share links. The session's `current`
  copy has a 5 MB cap.
- A track the session owns has its `sessionTracks` entry as base (ADR-158).
- A quantitative track's `displayDefaults.rows` reaches its wiggle display
  alone.

## Rejected alternatives

- **Arrangement in display state.** Lost on untick, and an order held apart from
  its field outlives it.
- **The order in config and the tree in display state.** One run is two undo
  steps, and a second view clustering the track leaves a stale dendrogram.
- **A `layout` slot of whole row records.** Order, labels and colors each have a
  home.
- **`facet` for the quantitative display's rows.** It names labelled bands
  everywhere else.
- **One hide mechanism for sections and rows.** The two treat a new key
  oppositely.
