---
name: a-fine-pif-row-fetches-its-whole-cigar-for-any-window
description: A 10 kb window inside a chain-scale PIF alignment downloads and parses the whole multi-MB CIGAR row. Splitting fine rows into 2,000-op pieces reads a quarter of the bytes, but needs PIF version 3. A good idea, not a priority.
---

# A fine PIF row fetches its whole CIGAR for any window

tabix returns whole lines, so a 10 kb window inside a chain-scale block downloads
and parses a multi-MB CIGAR, clipped only after
(`executeSyntenyFeaturesAndPositions.ts`). At chr1:100 Mb of the hosted
hg38ToMm39 PIF, one row of 2.93 MB answers it.

**The number**, simulated on that file's chr7 and chr17 target rows, 24 random
windows each, `@gmod/tabix` over a local file. A piece is a row at its own
coordinates carrying the whole row's tags and extents:

| median window | compressed bytes, now | in 2,000-op pieces |
| --- | ---: | ---: |
| 10 kb | 0.91 MB | 0.24 MB |
| 1 Mb | 0.82 MB | 0.24 MB |
| 10 Mb | 1.30 MB | 0.45 MB |

Read and CIGAR parse went from 38 to 7 ms at 10 kb, on a loaded machine. Both
tiers of those rows grew 2.3% (5.6% at 500 ops, 1.5% at 8,000). On panTro6 (simulated without the tags), whose
CIGARs are shorter, a 10 kb window fell only from 0.38 to 0.31 MB. Time to
settled in a browser is not taken.

**Ruled: a good idea, not a priority.** Under 1 MB and tens of milliseconds a
window does not justify a format change alone. Take it up when something else
needs PIF version 3, or when a file shows a wait a reader notices, such as a
star of many chain-scale lanes, which pays the cost once per lane.

**The cost** is PIF version 3 and a rebuild of the hosted files. A version-2 reader draws a version-3 file's pieces as separate alignments in the
right places (a jest probe on a hand-split file, 2026-12-28), and ignores its
`cr:Z:`, so large indels lose their wedges zoomed out. The version has to move:
under version 2 the pieces share a `pi`, and the workers keep one of them.
Another change wants the same rebuild:
[cigar-indel-pairing-follows-the-cigar-not-pixels](../ready/cigar-indel-pairing-follows-the-cigar-not-pixels.md)
changes `cr:Z:`.

**The reader** joins the pieces a window returns by `pi` and fills the row outside
them with the coarse grammar's run op, so a feature keeps its id and extents and
every walk still closes on its corners.

- The workers dedupe features by id, so an alignment reached from two displayed
  regions keeps the first region's pieces and draws the second as a run. Merge
  the pieces across regions first.
- A run reads `=`/`X` as `M`, so the filled ops need a form that keeps them.
- `findAlignmentById` queries the block's whole span to find one row. With pieces
  it should ask for the window it walks.

[synteny-snps-from-sequence-at-base-zoom](../ready/synteny-snps-from-sequence-at-base-zoom.md)
sits on top.
