---
status: Accepted
summary: "\"Edit colors/arrangement...\" opens a drawer on the wiggle, variant, MAF and mark displays that writes `rows.*` live, with a row checkbox writing `rows.hidden` and a header ▾ writing `rows.filter`; the modal dialog and its draft are deleted. Amends ADR-160, 164, 207, 209, 219, 251"
---

# ADR-298: The row arrangement dialog is a drawer that writes live

## Status

Accepted (2026-12-02). Amends ADR-160, ADR-164, ADR-207, ADR-209, ADR-219 and
ADR-251; amended by [ADR-305](adr-305-a-maf-species-carries-attributes-and-a-hidden-one-leaves-the-numbers.md).
Answers GMOD/jbrowse-components#3846.

## Context

- The shared dialog covered the track whose rows it ordered and colored, and
  held every edit as a draft until Submit. Three of its controls broke the
  draft: Reset row order wrote at once and dropped held edits, the bulk CSV
  editor was a mode, and a "Clear cluster tree?" confirm guarded a tree drop
  the right-click sort made silently.
- Nothing in it hid a row. `rows.kept` was written by subtree and legend
  focus, `rows.filter` only by a config, and #3846 asked to hide "categories"
  on a multi-quantitative track.
- [ADR-208](adr-208-clip-outliers-fences-a-spike-and-one-y-axis-drawer-holds-the-scale.md)
  settled the same question for the Y axis with a drawer that writes each
  change at once, and
  [ADR-269](adr-269-the-track-table-shows-the-fields-that-group-tracks.md)
  showed a table fits the narrow drawer and that a checkbox there means shown.
- Three usability reviews of a spike found the colors confusing in the same
  places: a pin was invisible and cleared only with every other pin, a
  value's color was lost on a switch to another attribute and back, a pick
  moved its value to the top and recolored the ones after it, and the plot
  color silently kept row colors off the marks.

## Decision

### What the drawer holds

The bar is a simple interface that does not overwhelm the reader. On first
open the drawer holds the header, one "Color by" select and
one table, and nothing else: no section labels, chip row, footer buttons or
hint text.

- **Header**: the track's name, then ?, ⋮ and ✕. The widget type's
  `minimalHeader` drops the pop-out and minimize buttons, and its model's
  `drawerMenuItems()` puts "Reset to defaults" (while anything is custom) and
  "Edit plot..." (where the display has `openPlotDialog`) atop the drawer ⋮,
  above Dock left and Dock right.
- **Color by**: None, the attributes, and the row-noun option where the rows
  share one panel. Under an attribute, one line of value swatches with their
  labels follows, no counts and no Other row. Attribute column headers
  capitalize as the options do.
- **The table**: a show checkbox, the swatch of the color each row draws in
  (its file color, the palette's, or the plot color under None), the name,
  the row ⋮ and the attribute columns. It fills the drawer to its bottom edge,
  and a short one fits its rows.
- **A swatch takes the shape of what it colors** (`swatchShape`, reading the
  mixin's `rowColorPaintsMarks`): a filled square where the row's color
  paints its plot, and where it only marks the label, the thin bar
  [ADR-207](adr-207-a-rows-color-resolves-once-and-shows-beside-its-label.md)
  draws there. That is every variant and MAF track, a wiggle density, and a
  wiggle or mark track painting a color of its own. A row with no color shows
  an empty bar, since its label has none, and never the plot color.
- **The swatch column shows only while some row draws a color or has a pin**
  (`showsSwatches`). A variant track under None draws none, and a column of
  empty outlined boxes read as a second column of unticked checkboxes. While
  it is hidden the row ⋮ gains "Set color...", which opens the same picker
  and writes a pin, and the column returns with it.
- **A filter box sits above a table with more rows than fit** (the 1,094
  samples, never the four subtracks). It narrows the rows the table lists by
  name or any attribute text, every word in any order as the track selector
  matches (`searchMatcher`), and hides nothing in the track nor writes any
  `rows` member.
- **"Showing N of M · Show all"** appears only while a header filter or
  `kept` narrows the rows; a checkbox hide alone does not raise it, and the
  select-all checkbox clears those.
- **A single-source BigWig** shows only its Plot color line under the header,
  and its ⋮ offers Reset to defaults while that color differs from the config's.
  On a multi-row wiggle that line leaves the drawer, since Edit plot... holds
  it.

### One click deeper

- **A column header's ▾**: "Sort by <field>" (once, ascending, no sort
  indicator after), then on an attribute a checkbox per value and "(no
  value)", each ticked while its rows show, in the order the value swatches
  list them. Unticking writes a `noneOf` entry to `rows.filter`. The value
  holding every shown row (pending hides counted) is ticked and disabled, as
  the last shown row's checkbox is, so no untick empties the track. A filtered header shows a filter mark beside its ▾. Name's ▾
  holds "Sort by name". A plain header click no longer sorts.
- **The row ⋮**: Show only this row, Move to top, Move to bottom, Rename. The
  name no longer renames on a click, Move up and down go, and "Pick color..."
  goes, since the swatch is the color control.
- **A swatch's picker**: a value's offers Automatic only while it has its own
  color; a row's while the row is hand-picked. A hand-picked row's swatch says
  so in the table's styled tooltip (`data-tooltip`), never a native title, and
  wears the same outline as every other swatch.
- **The drawer ⋮**: Reset to defaults, which clears every pin, hide, filter
  and order and returns Color by to the config's choice with its colors
  (`resetRowDefaults`), offered while any of them differs, the choice
  included; and Edit plot.... On an overlay, None then Reset brings the
  subtrack colors back. The tree menu's "Reset row order" keeps the
  choice (`resetRowArrangement`, `rowColorResetTarget`).

### How it writes

- **One drawer widget, re-targeted by the next display that opens it**, as
  `'scoreAxis'` is ([`scoreMenuItems.ts`](../../packages/wiggle-core/src/scoreMenuItems.ts)),
  holding the display by `safeReference` and naming the track in its heading.
  A single-source wiggle opens the same drawer with only the plot color
  section, its `read` mode and `parkColor` kept.
- **Every control writes `rows.*` as it changes, and records the act, never a
  computed show-list.** The checkbox writes `rows.hidden`, a header ▾ writes
  `rows.filter`, a subtree or key click writes `rows.kept`. No Revert: Reset
  to defaults (shown while anything is custom) and undo cover it, and a
  snapshot retaken on every re-target meant nothing stable. The draft state,
  `submit()`'s diffing, Submit and Cancel go.
- **A reorder that drops a cluster tree says so in a snackbar with Undo**
  (as `SessionTracks.ts` and `stackMove.ts` do), in place of the confirm. Its
  Undo writes back `rows.sort` and `rows.tree` only, and does nothing once the
  display is gone.
- **`rows.hidden` is a hide-list beside `kept` and `filter`**, on every row
  display. It is keyed like `kept`: a field change clears it and Reset returns
  it. A sample's name hides its haplotype rows, a haplotype's name that row.
  Hiding one row of 1,094 writes one name, and a row found later shows. Amends
  [ADR-219](adr-219-a-multi-way-lane-order-and-choice-are-its-rows.md)'s
  rejected `rows.hidden`: that rejection was for menu hides with no editor, and
  the drawer is the editor.
- **One order-free rule** ([`narrowRows.ts`](../../packages/tree-sidebar/src/rows/narrowRows.ts)):
  a row shows iff it passes every `filter` entry, `kept` is empty or keeps it,
  and `hidden` does not name it. Each test reads the row alone, so no write
  rewrites another member to compensate, and showing a value back restores
  exactly what it hid.
- **A row's checkbox means shown (not in `hidden`), as in the track table.**
  The selection model goes. The header checkbox reads checked while `hidden`
  is empty, indeterminate otherwise, and clears `hidden`; never disabled. Rows
  `filter` or `kept` exclude leave the table. No drag.
- **"Sort by" rewrites the order, once**, so hand order and a sort are one
  `rows.sort`, one undo step.
- **A header ▾ filters its attribute**, in place of facet chips
  ([ADR-271](adr-271-the-track-filters-are-chips-the-tree-and-table-share.md)'s
  shape for tracks): unticking a value writes one `{ field, noneOf, valid? }`
  entry, `noneOf` admitting a row with no value and `valid: true` added when
  "(no value)" is unticked. A value the config's own filter drops shows unticked
  and disabled. The filter lives on the column, apart from Color by, so it is
  never stranded under None. This closes the parked question of whether anything
  but a config should write `rows.filter`.
- **One Show all** (`showAllRows`): empties `kept` and returns `filter` and
  `hidden` to the config's, from the track chip, the track menu, the tree
  menu and the drawer heading alike.
- **Hides are batched, reorders are not.** A hide is a fetch input on variant
  (`sampleFilter` in `rpcProps`) and MAF (`rowNarrowing`), so the drawer's
  widget holds the pending hides as volatile state and writes them once the
  clicks pause. Each checkbox reads them itself, so a click redraws the
  checkboxes and not the table; a per-cell memo in `VirtualTableRow` measured
  nothing beside that and went. Ctrl+Z writes the pending hides first (the
  widget listens on the window's capture phase, ahead of the document's undo),
  so the undo takes the hide and nothing lands after it. A Show all or Reset
  from anywhere drops them: the display counts those (`rowNarrowingResets`,
  volatile), and pending hides made under an older count are void. They name
  their display too, and opening the drawer on another track writes them first,
  since the re-target reuses the widget node and never destroys it.
- **The row table lifts `fitColumnWidths.ts`**, which is pure, into
  `@jbrowse/core/ui` beside `VirtualTable`, with a width budget for the
  checkbox, swatch and menu columns before the name takes its two thirds.
  `tableLayout.ts` and `FacetChips` stay in data-management; they read
  `TrackTableModel`.
- **Labels edit in place**, through `useLiveDraft` (Ctrl+Z already ignores a
  focused field). The bulk CSV editor leaves; relabeling thousands of samples
  belongs in the samples file's label column.
- **Opening the drawer narrows the view, and every display refetches.**
  ADR-208 accepted the same.

### Color

The section answers each confusion the reviews found:

- **"Color by" is a Select**: None, the attributes, and, only where the rows
  share one panel (`sharesPanel`, an overlaid wiggle) or while it is the
  choice, one option named by the key's own row noun ("Subtrack") that is the
  old Each row. It is offered while a written plot color keeps the row colors
  off the marks too; choosing it clears that color as any non-None choice
  does. No Each row elsewhere. Amends
  [ADR-209](adr-209-each-row-is-a-choice-like-an-attribute.md).
- **Pins survive every switch**, as
  [ADR-257](adr-257-the-row-axis-owns-its-settings.md)
  has it. The row's swatch shows the pin's color, its tooltip says
  hand-picked, its picker's Automatic unpins it, and Reset clears every pin.
  ADR-257 stands.
- **`PopoverPicker` offers Automatic on a set color**: on a row swatch it
  unpins the row, on a value swatch it drops the value's `rows.color.colors`
  entry, so the value returns to what the scale gives it, a config's own pair
  included. The row ⋮ menu's
  "Automatic color", both Clear buttons and the hint lines go. Amends
  [ADR-164](adr-164-the-arrangement-dialog-shows-the-row-color-object.md)
  for the Clear buttons.
- **No per-choice value-color memory.** A switch to another attribute starts
  from the config's colors for that field. A spike kept each choice's
  `rows.color` in a volatile map; it was invisible, undo left it stale, and two reviewers
  judged switching back and forth rare enough that Ctrl+Z covers it.
- **The Other control leaves the UI.** `scale.unknown` stays in the schema for
  configs. "(no value)" is an ordinary value row whose swatch shows the color
  its rows draw in (the wiggle's `uncoloredRowColor`: the grey beside dealt
  colors in a shared panel, else the plot color), so its picker opens on that
  color. Amends ADR-209 and ADR-164 for Other None.
- **A value's pick is an entry of `rows.color.colors`, beside the scale**, as a
  row's is one of `rows.colors`. It was first written as a `scale.domain` and
  `range` pair, but `domain` also orders the key, so a pick moved its value to
  the front and dropped the config's order. The scale stays as its author wrote
  it, and "Reset to defaults" compares it whole, `domain` order included. Not
  on `rows.annotations`, which no control edits.
- **The value list keeps the order the source first lists them**, the key runs
  by `scale.domain` and then sorted, and the deal cursor counts a named value's
  turn too (`dealValueColors`), so a pick neither moves a value nor recolors
  the others, in the list, the key or a pinned row under the subtrack option.
  Amends
  [ADR-160](adr-160-a-rows-color-is-one-categorical-channel-on-the-row-axis.md).
- **The wiggle plot color is stated, both ways.** Where subtrack colors paint,
  the Plot line still shows, says "row colors paint the plot; a pick here
  replaces them", and stays editable. Where a written plot color keeps the
  row colors off bars, points and lines, choosing anything but None in Color
  by parks that plot color and writes none in the same action
  (`colorRowsBy`), so the colors chosen paint and one Ctrl+Z restores both.
  The Plot line itself lives in Edit plot... on a multi-row wiggle. Amends
  [ADR-251](adr-251-a-wiggle-color-over-source-paints-each-subtrack-whole.md).

## Consequences

- `rowArrangementDialog/`, `applyRowEdits`, `rowOrderWillDropTree`, the label
  diffing and the bulk CSV editor are deleted. Relabeling thousands of samples
  belongs in the samples file's label column.
- A one-row track with no plot color lists its row; a Color by with nothing to
  offer is left out.
- Opening the drawer narrows the view and every display refetches, as ADR-208
  accepted.
- On a wiggle whose written plot color keeps the row colors off the marks, a
  row's swatch is a bar and a pick there colors the label only. Color by
  parks that plot color; a single row's pick does not.

## Rejected

| Alternative | Why |
| --- | --- |
| A row pick that parks a written plot color, as Color by does | An unwritten color paints every subtrack with no row color the default pair, so one pick would recolor every other row |
| A text hint beside the swatches where they color only the label | The drawer opens with no hint text; the bar is the picture of what it edits, and the ? says it |
| The plot color in a square swatch on a row with no color, where the color only marks the label | The label there has no bar, so the swatch would show a color nothing in the row's label draws |
| Facet chips over the table for value filters (ADR-271's shape) | A filter on the column header sits apart from Color by, so it is never stranded under None |
| A Revert button | A snapshot retaken on every re-target meant nothing stable; Reset to defaults and Ctrl+Z cover it |
| A per-choice memory of value colors | Invisible state that undo left stale; switching back and forth is rare enough for Ctrl+Z |
| A value's pick with dealt colors written ahead of it, or `''` holding their places in `range` | Automatic would leave the dealt colors behind, and a color list refuses `''` |
| `rows.color.colors` as the one way to color a value, `scale.range` a palette alone | Every config that pairs would recolor, and `encoding.color.scale` still pairs |
| Keeping the confirm before a reorder drops a cluster tree | The right-click sort drops it silently; a snackbar with Undo says so everywhere |
| Drag to reorder rows | Sort by, Move to top and Move to bottom cover it in a table that also filters |
