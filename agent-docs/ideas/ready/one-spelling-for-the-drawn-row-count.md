---
name: one-spelling-for-the-drawn-row-count
description: The drawn-row count is spelled `nrow`, `numRows` and `rowCount` across the row displays, and alignments' `rowHeight` is a pitch where every other `rowHeight` is a row's height. `rowCount` wins and alignments' pitch becomes `rowPitch`.
---

# One spelling for the drawn-row count

**Ruling**: `rowCount` wins. The mark display's `nrow` alias goes, every other
`numRows` and `nrow` becomes `rowCount`, and alignments' pitch becomes `rowPitch`.
None is user-facing or read by a published plugin.

`numRows` is wiggle's and the sequence display's; `nrow` the MAF and variant
displays' and what `applyRowResizeWheel` and `useRowVirtualScroll` divide by. In
alignments `rowHeight` is `featureHeight + featureSpacing`, where every other
`rowHeight` and `rows.step` is a row's own height, so a reader adds spacing
twice; `tablesGeometry.ts` already says `rowPitchPx`.
