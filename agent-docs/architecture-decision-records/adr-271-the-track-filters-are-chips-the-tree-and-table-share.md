---
status: Accepted
summary: "Facet filters are a chip row under the track selector's filter box in both modes, replacing the panel; one table state per selector holds facets, sort and columns, and the tree shows only the tracks they keep"
---

# ADR-271: The track filters are chips the tree and the table share

## Status

Accepted (2026-11-17). Colin picked the chip row over a Filters button and side
panel, and asked that the table read as a mode of the track selector.

## Context

The facet panel was off by default and hard to find, cost the table a column
when open, and when closed left a filter showing only as "13 of 294". The table
built its own model on each toggle, losing facets and sort, and the tree could
not filter by metadata.

## Decision

- **The facet filters are chips** under the filter box
  ([ADR-269](adr-269-the-track-table-shows-the-fields-that-group-tracks.md) says
  which), the rest behind "More filters". An active chip names its selection and
  clears with its ×. The tree has no category chip unless one is set.
- **The tree and the table share one table state** (`trackTable`), and facets and
  sort survive the toggle.
- **The tree's box matches metadata values too**, and a row kept for text it does
  not draw names that text after its name in grey.
- **One header.** The filter box is the drawer's first row; All, Favorites and
  Recently used are icon toggles at the end of the chip row, Tree and Table
  beside the box. The ☰ holds the panel's actions and, in table mode, Manage
  columns and "Add matching tracks to selection". Actions on part of the tree sit
  where they act.
- **The tree's order is the config's alone.** Its Sort toggles stored a choice
  that won over every config on the origin, a hub's included.
- **A table row answers a click as a tree row does.** A checkbox shows or hides
  its track, Ctrl/Cmd-click selects, and the header checkbox shows only while the
  list is narrowed. A bulk show records nothing in Recent.
- The config's own tracks draw their "Tracks" group row even alone, and an empty
  list or a filter that empties it says so.
- **A folder dialog keeps a table of its own** (`useTrackTable`), since
  `TrackSelector-folderDialog` is an extension point.

## Rejected alternatives

| Alternative | Why |
| --- | --- |
| A Filters button with a side panel | It cost a column, and closed it hid an active filter behind a count |
| The side panel for the wide folder dialog alone | Two filter mechanisms for one table |
| Column-header filter popovers | Found only by hovering, and the tree has no headers |
| Metadata matches with nothing on the row saying why | Reads as a wrong match |
| A hint guaranteed 90 or 120 px, the name cut to make room | Every hinted row already showed its term, and the floor cut names that fit |
| Folding the folder dialog into table mode | Breaks the extension point |
| An add-to-selection mode for checkboxes | One control meant two things |
| A show-all checkbox on an unfiltered list | One stray click turned on every track of a hub |
| A track's ⋯ only on hover | A new user should see that a row has a menu (Colin) |
| "1 shown" on a closed category | Declined from captures (Colin) |
| No "Tracks" row when it is the only group | An uncategorized track read as orphaned (Colin) |
| The drawer's table without outline and row rules | Declined from captures; narrower checkbox columns instead |
| A + button for the add and clear rows | Beside "Filter tracks" it read as "add a filter" |
| A menu column or columns button in the table | A blank cell on every row, or a second icon for one mode |
| Radio rows with a "Favorites ×" chip, or two list icons | The toggles show the list without a menu; two icons left no visible way back (Colin) |
