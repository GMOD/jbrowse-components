---
status: Accepted
summary: "The drawer's track table shows, beside the name, as many columns as fit: `hierarchical.table.columns` first, then category, then the other fields that group tracks. Rows list in tree order; a name keeps two thirds of the width and is cut at its end"
---

# ADR-269: The track table shows the fields that group tracks

## Status

Accepted (2026-11-16). The facet panel is filter chips the tree shares
([ADR-271](adr-271-the-track-filters-are-chips-the-tree-and-table-share.md)).
Colin asked for "a subset of the total metadata columns" in the narrow drawer
and facets that stay "very thin".

## Context

The drawer's track table showed every non-sparse field, so on hg38 the name read
"Basewise Co…" and the table scrolled sideways. The facet panel listed every
value as a checkbox, about 16,700 at 20,000 tracks, and took 2.5 s to open. The
filter box matched its whole contents as one substring.

## Decision

- **Columns are the fields that group tracks**: at least two values each shared
  by two or more tracks, and no more values than half the tracks that have one.
  Links, descriptions, constant or near-constant flags and a field one-to-one
  with a chosen column are never default columns. The rule runs over every
  track, so Favorites and Recent keep the same columns.
- **Category leads, then kind, then the most widely set.** Until a header is
  clicked the rows list in tree order, so category reads in runs.
- **Category and kind fill in** where they group nothing but at least two tracks
  differ from the commonest value, with no chip.
- **The width decides how many show.** The name keeps up to two thirds, other
  columns at least 100 px, with no sideways scroll, and opening the table does
  not widen the drawer (Colin).
- **Slid out wide** over the views, the table adds each field at least half the
  tracks have. A sort on such a column pins it when it narrows.
- **`configuration.hierarchical.table.columns` ranks field paths first**, and
  the grouping fields fill the rest. `jbrowse validate` warns about an entry no
  track carries.
- **Manage columns wins either way**, stored per config and assembly. The sorted
  column always shows.
- **Description is hover text**, in the tree's styled tooltip.
- **A name is cut once, at its end.**
- **A chip of its own goes to at most three default columns** that group tracks,
  and only to one the config names or at least half the tracks have.
- **The filter box needs every word, in any order and field**, with quotes,
  `-word`, and `-`/`_` stripped from the track text alone
  (`@jbrowse/core/util/searchText`). A minus before a number is part of it.
- **The UCSC hub connection lifts a composite's subgroups into metadata.**
  Grouping stays in metadata; a composite is no tree folder (Colin).

## Rejected alternatives

| Alternative | Why |
| --- | --- |
| uFuzzy or another typo-tolerant search | Hub names differ by one character on purpose (H3K27ac/H3K27me3) |
| A hint or popover for the query syntax | The common path needs none |
| A name shrinking from the middle | "incredibly distracting to see" (Colin) |
| Kind ranked by how many tracks have one | Every track has one, so it pushed category out |
| Kind after every metadata key | The second column became a subgroup most tracks leave blank |
| Category headings between rows | A second way to draw the tree, and a sort breaks the groups |
| Sorting by category on open | Marks a sort the user never made, and leaves tree order |
| The name keeping half the table | It cut 13 of hg38's first 23 names twice |
| Description as a default column | It duplicates the name on UCSC hubs |
| A pinned name column | The default no longer scrolls sideways |
| "Show sparse metadata columns" | The grouping rule replaces it |
| A hide-list of user choices | Cannot say "show a column the default left out" |
| Every grouping field's facet open | Fifteen facets nobody asked for on an ENCODE-style hub |
| Every field in the wide table | On hg38 most columns stood empty (Colin) |
| A wide modal, or a drawer that widens | Built and dropped for the overlay |
| A hidden whole-name text node for `getByText` | Doubles every label's `textContent` |
| Splitting only long names | Couples layout to a guessed width |
| Stripping `-`, `_` and `.` from the typed term | `1.5` matched "dbSNP(155)" |
| A second config list for open filters | Columns and filters would disagree |
| Object entries in `table.columns` | A label belongs to the field, a width to the layout |
| Bare metadata keys in `table.columns` | Collide with a key named `category` |
| A configured list that is the whole column set | A short list left width empty and dropped category |
| Three chips whatever share each field covers | A sparse subgroup key took a chip on every UCSC genome |
| A minimum share before a field groups | Any floor that drops a 4-of-799 subgroup drops a useful one of the same shape |
| Kind and category whenever they have two values | The reference sequence gives every list a second kind |
| Measuring the name over every track | Short-named favorites lost a column |
| Per-row precomputed facet strings | Counts cost about 30 ms a keystroke at 20,000 tracks |
