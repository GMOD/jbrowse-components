---
title: Spreadsheet view
description: Import tabular data as a searchable feature table
guide_category: Views
---

The spreadsheet view loads a tabular file as an interactive table (one row per
feature) that you can sort, filter, and jump from into a genome view. It backs
the [SV inspector](/docs/user_guides/sv_inspector_view) and also works alone.

## Opening a spreadsheet view

- Launch **Spreadsheet view** from the **Add** menu in the main menu bar
- In the import form, pick an assembly and supply a file (URL or local), or pick
  **Open from track** to read a track already in the session
- Or choose **Open in spreadsheet view** from a VCF, BED, BEDPE or STAR-Fusion
  track's own menu, under **Track actions** where the track is already open. The
  alignments tracks open beside it then open with every row you click

The form reads VCF, BCF, BED, BEDPE and STAR-Fusion files, gzipped or not, up to
100 MB unzipped. It detects the type from the extension, and a STAR-Fusion
`.tsv` from its file name or its `#FusionName` header.

## Working with the table

- Click a column header to sort by it; a second click reverses the order and a
  third returns to the file's order
- Type in **Search rows** to keep the rows where every word appears in some
  shown column, in any case; `"quoted words"` must appear together and `-word`
  drops the rows holding it. The count in the box says how many rows are left
- **Filter by SV type**, on a file with structural variants, keeps the classes
  you pick
- The columns button above the table shows and hides columns, and the search
  reads only the shown ones
- The export button saves the rows on view, in their order and with their shown
  columns, as a CSV file
- Click a row to see it in a linear genome view, or press the up and down arrow
  keys to step through the table. The first row opens the view and later rows
  move it, keeping its tracks; undo (Ctrl+Z) goes back

A row that names two ends, such as a breakend or a deletion, opens a 500 bp
window either side of each, side by side; zoom out to see more. The link in its
**Location** column opens the record's whole span, and the one in **Mate** opens
the other end alone.

What you need for your own calls: a file of structural variants the form reads,
such as a VCF, and the BAM or CRAM of the reads, with its index.

<Tour name="user_guides/step_through_calls" caption="Step through a cancer cell line's translocation calls yourself, with the reads beside the table." />

<Figure src="/img/spreadsheet/feature_menu.png" caption="An SV callset in the spreadsheet view, with the feature menu open from the triangle beside the first row's location." />

**Show both breakends** opens the row's two breakpoints, side by side or
stacked, for a row whose record names another end.

For long-range structural variants, the
[SV inspector](/docs/user_guides/sv_inspector_view) pairs this table with a
whole-genome circle that shows only the rows the table keeps.

## See also

- [](/docs/user_guides/sv_inspector_view)
- [](/docs/user_guides/circular_view)
- [Structural variant visualization](/docs/user_guides/sv_visualization)
