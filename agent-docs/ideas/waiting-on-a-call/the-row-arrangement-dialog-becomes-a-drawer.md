---
name: the-row-arrangement-dialog-becomes-a-drawer
description: "\"Edit colors/arrangement...\" is a modal over the rows it edits, with a draft, a Submit and three controls that break the draft. A drawer that writes `rows.*` live, with a Revert to what it opened on, a checkbox that means shown, and a show toggle on each attribute value, drops the draft and gives `rows.filter` a UI (#3846); the open call is Colin's OK on the checkbox and on Revert over Cancel."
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

## The drawer

- **One drawer widget, re-targeted by the next display that opens it**, as
  `'scoreAxis'` is ([`scoreMenuItems.ts`](../../../packages/wiggle-core/src/scoreMenuItems.ts)),
  holding the display by `safeReference` and naming the track in its heading.
  A single-source wiggle opens the same drawer with only the plot color
  section, its `read` mode and `parkColor` kept.
- **Every control writes `rows.*` as it changes, and Revert returns `rows.*`
  to what it was when the drawer opened.** Undo cannot stand in for Cancel:
  history keeps 20 steps and merges edits 300 ms apart
  ([`TimeTraveller.ts`](../../../packages/core/src/util/TimeTraveller.ts)),
  and `jbrowse-react-linear-genome-view` mounts the drawer but installs no
  history. Revert is one stored snapshot, not a draft. A Reset to the config's
  arrangement stays in the drawer too, as ADR-208's drawer keeps "Reset to
  defaults". The draft state, `submit()`'s diffing, Submit and Cancel go.
- **A reorder that drops a cluster tree says so in a snackbar with Undo**
  (as `SessionTracks.ts` and `stackMove.ts` do), in place of the confirm, so a
  large tree does not leave a 20-step history unannounced.
- **A row's checkbox means shown, as in the track table.** The selection
  model goes: `SelectionMoveButtons`, `BulkColorControls` and the `ticked`
  state. A row moves through a per-row menu (top, up, down, bottom) a keyboard
  reaches; bulk color comes from the attribute choice; Edit plot... covers the
  rest. The header checkbox is "show all" only. No drag: `SourceGrid` has
  none, and it is poor on a virtualized list of thousands of samples.
- **A header click rewrites the order, once.** That is what the dialog
  already does (`useSourceSort.ts`: no column shows a sort), so hand order and
  header sort are one `rows.sort`, one undo step.
- **Each attribute value in the color panel's value table gets a show
  toggle**, writing `rows.filter` as `{ field, oneOf }`
  ([`rowPredicateConfigSchema.ts`](../../../packages/display-kit/src/rowPredicateConfigSchema.ts)).
  The table already lists each value with its count, so no second list of
  chips. This answers
  [nothing-but-a-config-writes-rows-filter](nothing-but-a-config-writes-rows-filter.md),
  which this note supersedes: the narrowed-rows chip opens the drawer too.
  Only displays whose `rows` has a `filter` slot show it (`writeRowFilter`
  guards with `Reflect.has`); MAF has none, and its rows carry no attributes
  ([a-row-listing-carries-its-rows-attributes](../ready/a-row-listing-carries-its-rows-attributes.md)).
- **One rule joins `kept` and `filter`.** `kept` is a show-set, so a row it
  does not list is hidden, including one discovered later; the filter runs
  first ([`narrowRows.ts`](../../../packages/tree-sidebar/src/rows/narrowRows.ts)).
  Showing a value adds its rows to a non-empty `kept` in the same action. A
  single row's checkbox is offered only where rows are listed up front
  (samples, subtracks), not on MAF or marks, whose rows arrive with data. The
  last shown row is judged with both applied. The chip's "Show all" resetting
  `filter` to the config's (`showAllRows`) stays, and says so.
- **Hides are batched, reorders are not.** A hide is a fetch input on variant
  (`sampleFilter` in `rpcProps`) and MAF (`rowFocusKey`), so checkbox clicks
  go through `useLiveDraft`
  ([`ScoreAxisWidget/useLiveDraft.ts`](../../../packages/wiggle-core/src/ScoreAxisWidget/useLiveDraft.ts))
  and write once. A reorder re-sorts on variant and re-encodes on wiggle
  without a fetch.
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

## Before the drawer, on the dialog

- **"Each row" is offered where the palette deals or while it is the
  choice.** Since
  [ADR-257](../../architecture-decision-records/adr-257-the-row-axis-owns-its-settings.md)
  moved per-row picks to `rows.colors`, Each row with Other on Auto reads back
  as None on stacked rows. With Other set (`{field: 'name', unknown: '#ccc'}`)
  it still paints every unpinned row where `rowColorPaintsMarks`, so it stays
  offered while chosen, as the variant menu already does. Amends
  [ADR-209](../../architecture-decision-records/adr-209-each-row-is-a-choice-like-an-attribute.md).
- **A pin can be unset.** `PopoverPicker` shows an `unset` state but has no
  way to choose it; an Auto entry there serves the dialog now and the drawer
  later, and replaces "Clear row colors" under Each row.
- **A mistyped color in the bulk paste leaves the existing pin**, rather than
  deleting it (`!isCssColor` → `picked.delete(name)` in the bulk editor's
  `onClose`).

## The call

- Colin's OK on a checkbox that means shown, with the selection model and its
  buttons removed.
- Colin's OK on Revert in place of Cancel.
- Variant haplotype rows match `kept` through `rowAlias`: hiding one
  haplotype of a sample `kept` names expands that name first, or the
  haplotype rows get no checkbox of their own.
