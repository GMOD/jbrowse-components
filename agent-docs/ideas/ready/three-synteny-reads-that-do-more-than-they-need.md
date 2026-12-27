---
name: three-synteny-reads-that-do-more-than-they-need
description: PAFAdapter reorients every fetched CIGAR on the query axis whether or not one is drawn, a by-id alignment lookup queries the block's whole span, and PIF contig lengths read fine rows where coarse ones state the same length. Small, independent, no format change, low priority.
---

# Three synteny reads that do more than they need

None changes a file format, and none is a wait anyone has reported.

- **`PAFAdapter` reorients CIGARs nobody draws.** `makeSyntenyFeature` calls
  `orientAlignment` on every fetched row when the query genome is the one
  fetched, at whole-genome zoom too, where every indel is sub-pixel. One pass
  over the 28 MB of CIGAR in hg38ToPanTro6 took 308 ms, and each refetch pays it
  again. Orient on the first `get('CIGAR')` or `get('cs')`, and in `toJSON`.
- **`findAlignmentById` queries the block's whole span to find one row.** The
  follow and "move other panel" send `feat.start` to `feat.end`. For a 50.7 Mb
  mm39 chain on chr17 that parsed 1,291 rows (3.4 MB of text) where the block's
  first base returns 1 row (1.9 MB, its own CIGAR). Other blocks tried saved
  little, since the row's own CIGAR is most of the read. A one-base read was
  tried and dropped: a graph plugin's adapter clips records to the window asked
  for, so it answers a stub and the row moves to that.
- **`PIFAdapter.getContigLengths` reads a fine row per contig.** The coarse row
  has the same length column without the CIGAR: 0.07 MB of text against 2.41 MB
  over hg38ToMm39's 349 target contigs. Only the table exports call it. A file
  with no coarse tier still needs the fine row.
