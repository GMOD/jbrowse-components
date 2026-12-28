---
name: reviewer-columns-and-verdicts-in-the-sheet
description: The spreadsheet and SV inspector cannot sort calls by tumor and normal read support, list a breakend pair twice, and record no verdict; variant-review-portal already has rules for all three to reuse.
---

# Reviewer columns, then verdicts, in the sheet

Agreed to follow "Open in spreadsheet view" in a track's menu, in this order:
reviewer columns with one row per junction, then verdicts (real, unsure,
artifact) in the app. Both exist in
[variant-review-portal](https://github.com/cmdcolin/variant-review-portal), so
take its rules rather than new ones:

- **Reviewer columns are the caller's support counts.** The sheet shows a sample
  column as the file spells it (`0/1:12:30`), so no count in it sorts. The
  portal's `--support TUMOR:AD,NORMAL:AD` names a FORMAT key per sample, and
  `supportOf` (`lib/cards.mjs`) groups on it: none, in a control too, control not
  counted, sample alone.
- **One row per junction** is `junctionKeys` (`packages/sv-core`), which the
  circle already draws one chord per.
- **Verdicts read and write the portal's TSV** (`toTsv` and its import in
  `lib/review.mjs`), which finds a record by position, ID and alleles, so a
  review moves between the two.

Grouping junctions ourselves stays out
([ADR-140](../../architecture-decision-records/adr-140-sv-analysis-is-not-ours-to-ship.md)).
Related:
[the split-view dialog's evidence tracks](../waiting-on-a-call/the-split-view-launch-dialog-offers-the-sessions-evidence-tracks.md).

The track menu item downloads the whole file and refuses one over 100 MB once
unzipped (`IMPORT_SIZE_LIMIT`), so on an indexed genome-wide VCF it can end in
that error after the download.
