---
name: ggjbrowse-draws-grouped-wiggle-rows
description:
  ggjbrowse counts a wiggle's rows by its sources, so a track grouped by
  `rows.field` (ADR-270, hg38's Fiber-seq haplotype tracks) draws a row per
  source instead of a row per group. Read before touching `R/wiggle.R`'s row
  layout.
---

# ggjbrowse draws grouped wiggle rows

`rows: { field: 'group' }` (ADR-270) overlays the sources sharing a value on one
row; `~/src/ggjbrowse/R/wiggle.R` still draws a row per source. The tables export
says which rows are drawn (`rows`, `rowsField`). Count with `nrow(x$rows)` in
`in_rows`, `in_each_row`, `clip_strips` and the plot's `n`; label from
`x$rows$label`; treat `marks$row` as an index into `x$rows`; draw the tree only
when `rowsField == "source"`. Check on `hg38-fiberSeqCompendium-hap` (41 rows of
two haplotypes).
