---
name: gene-glyphs-straight-from-parsed-columns
description: Parsing GFF3 bytes into columns and emitting gene glyphs from them, with no Feature or layout tree, could save at most about 2.4-2.8x on a whole chromosome and 1.7x at 1 Mb. Probably not worthwhile in general; it waits on a real track where whole-chromosome worker time is the complaint.
---

# Gene glyphs straight from parsed columns

**Probably not worth building.** Ordinary browsing would barely change, and the
gain is an upper bound nobody has reached. Reading less paid better on the same
tracks: the density probe's early exit (`132e51e043`) and dropping
`Gff3TabixAdapter`'s read of base 0 (`8aeb4a54d8`).

The worker turns each tabix line into a string, a `LazyGffFeature`, a
`Gff3Feature`, a layout tree and an object per primitive before
`packRenderArrays`. The redesign would scan the decompressed bytes into typed
columns (start, end, type, strand, parent row, attribute offsets) and emit rects,
lines and arrows from those.

Measured 2026-12-24 in node on local files, with every stage from parse through
pack counted as free:

| View | Ceiling | Share spent in `parseRecordsLazy` |
| --- | --- | --- |
| cattle RefSeq chr1, whole | 2.8x | 23% |
| TAIR10 Chr1, whole | 2.4x | 10% |
| TAIR10, 1 Mb | 1.7x | 5% |

- **The parser alone is not the lever.** Made free, it gains at most about 1.3x.
- A prototype scan and link of cattle chr1 took 7 ms, against 58 ms for the warm
  read and parse, but it is a lower bound: it skips the region filter, score,
  phase, escapes, file offsets (feature ids need them) and features split over
  lines.
- The nearest precedent gained less than its ceiling:
  [ADR-195](../../architecture-decision-records/adr-195-a-maf-adapter-parses-its-blocks-into-the-packer.md)'s
  parse into the packer took 0.80x the time on narrow blocks and about the same
  on wide ones.
- The timings are noisy: identical arms differed by up to 30%.

## What it would cost

A second path beside `findGlyph` and the glyph emitters, which has to agree with
them on isoform choice, implied UTRs, labels, tooltips, colors and jexl filters.
Operons, polyproteins, trans-splicing and origin-crossing features would stay on
the `Feature` path. Half of TAIR10's top-level features are `protein` rows, so a
gene/mRNA/CDS version covers half of that file.

## The number it waits on

A track someone finds slow at whole-chromosome zoom, where a profile puts most of
the wait in the worker's parse, layout and emit rather than in the download or
the main thread. Then try gene/mRNA/CDS alone, and stop if that view is under
1.5x faster.
