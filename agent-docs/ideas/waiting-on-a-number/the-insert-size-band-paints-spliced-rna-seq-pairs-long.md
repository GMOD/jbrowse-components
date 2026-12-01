---
name: the-insert-size-band-paints-spliced-rna-seq-pairs-long
description: On paired RNA-seq the insert-size color paints 38% of proper pairs long and flips between overlapping windows, because the sample has no splice exception; dropping pairs that span a seen junction is the candidate, to be measured on volvox first.
---

# The insert-size band paints spliced RNA-seq pairs long

`computePairedInsertSizeStats` samples every proper pair per region and
`classifyInsertSize` has no splice exception, so on
`paired_end_stranded_rnaseq.bam` 185 of 485 proper pairs paint long and one pair
flips color between overlapping windows; read connections and hover follow.

- 49 of 185 carry an N, so a per-read skip filter misses most.
- Dropping the band on a spliced sample is per-region detection, which
  [a-mate-pair-library-flips-which-orientation-is-normal](../waiting-on-a-call/a-mate-pair-library-flips-which-orientation-is-normal.md)
  rejects.
- **Candidate**: a proper pair spanning a junction seen in the fetch leaves the
  sample and paints normal. It depends on which junctions the fetch saw, so measure
  on volvox first.

Making this color the default also needs a softer `colorUnmappedMate`, the strand
tint under modification calls (`bodyColorKind`), a "Normal" menu row that ticks for
plain grey, and `showChevron` hiding arrows on normal-insert reads.
