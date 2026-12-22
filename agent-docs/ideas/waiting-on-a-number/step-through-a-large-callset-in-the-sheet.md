---
name: step-through-a-large-callset-in-the-sheet
description: Stepping spreadsheet rows with the arrow keys costs about 4 to 9 ms of row searches at 50,000 rows; what the table's redraw and the SV inspector's circle add in a browser is unmeasured. Read before optimizing the sheet's selection or claiming it scales.
---

# Step through a large callset in the sheet

Arrow-key stepping (e1121dc8ae) was tried on COLO829's 168 records. The table
draws only the rows on screen, but each step searches the whole list three
times: `selectedRowId` for the selected feature, `stepRow` for that row in
`sortedRows` (`SpreadsheetModel.tsx`), and `useVirtualRows` for the row to
scroll to. The SV inspector adds a fourth on a file with event labels:
`highlightedChordIds` calls `svEventFor`, which scans the record ids of each
event with more than one junction.

The first two of these, timed in jest on a loaded laptop near the end of 50,000
rows, median ms over two runs:

| Search                                     | Unsorted | Sorted   |
| ------------------------------------------ | -------- | -------- |
| `selectedRowId`                            | 3 to 4   | 2        |
| `stepRow`, reading `selectedRowId` per row | 7 to 13  | 13 to 18 |
| `stepRow`, reading it once, as it does now | 1 to 2   | 4 to 7   |

Owed: the main-thread time of one whole step in a browser near the end of a
25,000 to 50,000 row VCF, unsorted and sorted, in the spreadsheet view and in
the SV inspector, whose circle also highlights the row's chord. Time the step
apart from the linear view's own fetch.

If a step costs a visible fraction of a frame, fix what the profile names. For
the searches that is an index by feature id and one by row id into `sortedRows`,
since either alone leaves a search behind, and in the SV inspector one from
record id to event. If not, delete this doc.
