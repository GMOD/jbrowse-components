---
name: the-row-arrangement-dialog-becomes-a-drawer
description: "\"Edit colors/arrangement...\" is a modal over the rows it edits, with a draft, a Submit and three controls that break the draft. A drawer holding one Color by select and one table writes `rows.*` live: a checkbox writes a new `rows.hidden`, a column header's ▾ menu sorts and writes `rows.filter` with a `noneOf` test, one order-free visibility rule and one Show all; the rest sits one click deeper. It drops the draft and gives `rows.filter` a UI (#3846); it amends ADR-219's rejected `rows.hidden`, and the open call is Colin's OK on that."
---

# The row arrangement dialog becomes a drawer

The shared "Edit colors/arrangement..." dialog
([`RowArrangementDialog.tsx`](../../../packages/tree-sidebar/src/rowArrangementDialog/RowArrangementDialog.tsx),
opened by
[`rowArrangementMenuItem.ts`](../../../packages/tree-sidebar/src/menus/rowArrangementMenuItem.ts)
and the wiggle wrapper) covers the track whose rows it orders and colors, and
holds every edit as a draft until Submit. It serves the wiggle, MAF, variant
and mark displays, and on a single-source wiggle it is the whole color UI.

[ADR-208](../../architecture-decision-records/adr-208-clip-outliers-fences-a-spike-and-one-y-axis-drawer-holds-the-scale.md)
settled the same question for the Y axis: a drawer beside the view that writes
each change at once, with "a modal dialog with OK, Cancel and Apply" rejected
because it covers the track it edits.
[ADR-269](../../architecture-decision-records/adr-269-the-track-table-shows-the-fields-that-group-tracks.md)
showed that a table fits the narrow drawer, and that a checkbox there means
shown. No ADR Rejected row or idea declines a drawer for row settings, live
row writes, or a show toggle over row attributes.

## What the dialog does today

- A plot color line (wiggle), a "Color rows by" choice (None, Each row, each
  attribute) with an Other swatch, an attribute value table, a row table with
  selection checkboxes, move and selection-color buttons, a bulk CSV editor
  that replaces the dialog body, Edit plot..., Reset row order, Cancel and
  Submit, and a "Clear cluster tree?" confirm over the dialog.
- Three of these break the draft. Reset row order writes at once, drops held
  edits, and resets labels, pins, `kept`, `rows.filter` and value colors, not
  only order. The bulk editor is a mode. The confirm guards a tree drop that
  the right-click "Sort rows by ... here" makes silently (`writeOrder` in
  [`TreeSidebarMixin.ts`](../../../packages/tree-sidebar/src/TreeSidebarMixin.ts)).
- Nothing in it hides a row. `rows.kept` is written by subtree and legend
  focus, `rows.filter` only by a config, and the dialog lists hidden rows
  unmarked. GMOD/jbrowse-components#3846 asks to hide "categories" on a
  multi-quantitative track, which may mean subtracks or attribute values; the
  drawer does both.

## The minimum drawer

The maintainer's bar: simplicity of the interface, without overwhelming the
reader. On first open the drawer holds the header, one "Color by" select and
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
- **A single-source BigWig** shows only its Plot color line under the header.
  On a multi-row wiggle that line leaves the drawer, since Edit plot... holds
  it.

## One click deeper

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
  subtrack colors back. The tree menu's and the old dialog's "Reset row
  order" keep the choice (`resetRowArrangement`, `rowColorResetTarget`).

## The drawer

- **One drawer widget, re-targeted by the next display that opens it**, as
  `'scoreAxis'` is ([`scoreMenuItems.ts`](../../../packages/wiggle-core/src/scoreMenuItems.ts)),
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
- **`rows.hidden` is a hide-list beside `kept` and `filter`**, on `Rows`
  (wiggle, variant, marks) and not on MAF's `RowArrangement`, which gets no
  row checkbox. It is keyed like `kept`: a field change clears it and Reset
  returns it. A sample's name hides its haplotype rows, a haplotype's name
  that row. Hiding one row of 1,094 writes one name, and a row found later
  shows. Amends
  [ADR-219](../../architecture-decision-records/adr-219-a-multi-way-lane-order-and-choice-are-its-rows.md)'s
  rejected `rows.hidden`: that rejection was for menu hides with no editor,
  and the drawer is the editor.
- **One order-free rule** ([`narrowRows.ts`](../../../packages/tree-sidebar/src/rows/narrowRows.ts)):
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
- **A header ▾ filters its attribute**, in place of v2's facet chips
  ([ADR-271](../../architecture-decision-records/adr-271-the-track-filters-are-chips-the-tree-and-table-share.md)'s
  shape for tracks): unticking a value writes one `{ field, noneOf, valid? }`
  entry, `noneOf` admitting a row with no value and `valid: true` added when
  "(no value)" is unticked. A value the config's own filter drops shows
  unticked and disabled. The filter lives on the column, apart from Color by,
  so it is never stranded under None. Only displays whose `rows` has a
  `filter` slot list values. This answers
  [nothing-but-a-config-writes-rows-filter](nothing-but-a-config-writes-rows-filter.md),
  which this note supersedes.
- **One Show all** (`showAllRows`): empties `kept` and returns `filter` and
  `hidden` to the config's, from the track chip, the track menu, the tree
  menu and the drawer heading alike.
- **Hides are batched, reorders are not.** A hide is a fetch input on variant
  (`sampleFilter` in `rpcProps`), so the drawer's widget holds the pending
  hides as volatile state and writes them once the clicks pause. Each
  checkbox reads them itself, so a click redraws the checkboxes and not the
  table; a per-cell memo in `VirtualTableRow` measured nothing beside that and
  went. Ctrl+Z writes the pending hides first (the widget listens on the
  window's capture phase, ahead of the document's undo), so the undo takes
  the hide and nothing lands after it. A Show all or Reset from anywhere drops
  them: the display counts those (`rowNarrowingResets`, volatile), and pending
  hides made under an older count are void. They name their display too, and
  opening the drawer on another track writes them first, since the re-target
  reuses the widget node and never destroys it.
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

## The Color section

Three usability reviews of the v2 spike found the colors confusing in the
same places: a pin was invisible and could only be cleared with every other
pin, a value's color was lost on a switch to another attribute and back, a
pick moved the value to the top of the list and recolored the values after
it, and the plot color silently kept row colors off the marks. The section
answers each:

- **"Color by" is a Select**: None, the attributes, and, only where the rows
  share one panel (`sharesPanel`, an overlaid wiggle) or while it is the
  choice, one option named by the key's own row noun ("Subtrack") that is the
  old Each row. It is offered while a written plot color keeps the row colors
  off the marks too; choosing it clears that color as any non-None choice
  does. No Each row elsewhere. Amends
  [ADR-209](../../architecture-decision-records/adr-209-each-row-is-a-choice-like-an-attribute.md).
- **Pins survive every switch**, as
  [ADR-257](../../architecture-decision-records/adr-257-the-row-axis-owns-its-settings.md)
  has it. The row's swatch shows the pin's color, its tooltip says
  hand-picked, its picker's Automatic unpins it, and Reset clears every pin.
  ADR-257 stands.
- **`PopoverPicker` offers Automatic on a set color**: on a row swatch it
  unpins the row, on a value swatch it drops the pair. The row ⋮ menu's
  "Automatic color", both Clear buttons and the hint lines go. Amends
  [ADR-164](../../architecture-decision-records/adr-164-the-arrangement-dialog-shows-the-row-color-object.md)
  for the Clear buttons.
- **No per-choice value-color memory.** A switch to another attribute starts
  from the config's colors for that field. v3 kept each choice's `rows.color`
  in a volatile map; it was invisible, undo left it stale, and two reviewers
  judged switching back and forth rare enough that Ctrl+Z covers it.
- **The Other control leaves the UI.** `scale.unknown` stays in the schema for
  configs. "(no value)" is an ordinary value row whose swatch shows the color
  its rows draw in (the wiggle's `uncoloredRowColor`: the grey beside dealt
  colors in a shared panel, else the plot color), so its picker opens on that
  color. Amends ADR-209 and ADR-164 for Other None.
- **Values keep the order the source first lists them**, and the deal cursor
  counts a paired value's turn too (`dealRowColors`), so a pick neither moves
  a value nor recolors the others, in the list, the key or a pinned row under
  the subtrack option. Amends
  [ADR-160](../../architecture-decision-records/adr-160-a-rows-color-is-one-categorical-channel-on-the-row-axis.md).
- **The wiggle plot color is stated, both ways.** Where subtrack colors paint,
  the Plot line still shows, says "row colors paint the plot; a pick here
  replaces them", and stays editable. Where a written plot color keeps the
  row colors off bars, points and lines, choosing anything but None in Color
  by parks that plot color and writes none in the same action
  (`colorRowsBy`), so the colors chosen paint and one Ctrl+Z restores both.
  The Plot line itself lives in Edit plot... on a multi-row wiggle. Amends
  [ADR-251](../../architecture-decision-records/adr-251-a-wiggle-color-over-source-paints-each-subtrack-whole.md).
- The old dialog keeps its own panel (toggles, Other, Clear) until it goes;
  only the deal order reaches it.

## Before the drawer, on the dialog

- **A mistyped color in the bulk paste leaves the existing pin**, rather than
  deleting it (`!isCssColor` → `picked.delete(name)` in the bulk editor's
  `onClose`).

## The call

- Colin's OK on `rows.hidden`, amending ADR-219, with `noneOf` on the field
  predicate and the order-free rule.
- Colin's OK on header ▾ value filters over chips and per-value toggles, and
  on no Revert.
- At landing, the Color section amends ADR-209 (the choices and Other),
  ADR-164 (the Clear buttons and Other None), ADR-251 (the plot color line
  never hides) and ADR-160 (the deal cursor counts paired values); ADR-257
  stands.
