---
status: Accepted
summary: "`BigWigAdapter` serves up to two synthetic power-of-two zoom tiers between a file's raw section and its first zoom level, kept only where they halve the rows of a sample of it, so a raw-section zoom draws at most two bins a pixel"
---

# ADR-129: A BigWig's raw section answers in synthetic tiers

## Status

Accepted (2026-09-17), its sample amended 2026-12-25. Narrows the raw-section
range [ADR-125](adr-125-the-adapter-declares-the-zoom-range-its-answer-serves.md)
declares.

## Context

bbi picks the highest level whose reduction fits twice into a span, so a summary
tier holds 0.5-2 rows a pixel. Below half the first level it reads the raw
section, which has no cap: 9.31 rows a pixel on an FST scan at 319 bp/px. At
1000 sources that scan needs 266 MiB of fill records, past the 256 MiB
`maxBufferSize` floor, so that zoom could not draw.

## Decision

- **The ladder.** `syntheticCandidateLevels` returns up to two bins: `b0`, the
  smallest power of two at or above a quarter of the first level, then
  `b0 / 4`. `sampledReductionLevels` keeps those that at least halve the rows of
  a sample of the raw section. The adapter puts them in front of the file's
  levels. Bins sit on absolute multiples, so a bin is the same in every fetch.
- **Why two.** Writers size the first level by bytes, so it keeps no fixed ratio
  to the data; what files share is that under the second tier's floor the raw
  section holds about a row a pixel.
- **Why half the rows.** A binned row is wider (20 bytes against 12). The test is
  a property of the file and the bin, so a pan or refetch cannot flip a locus.
- **The sample is one run of blocks**, since the header has no record count: up
  to 64 KiB around the middle of the blocks the raw index's first 32 KiB lists,
  or of one leaf where that holds none. The range cache grows every
  short read to 64 KiB, so one place costs one or two requests past the index
  read a fetch makes anyway. Only a zoom a synthetic bin could serve reads it.
  Under 64 records it keeps no bin.
- **The rows** (`binRawRegion`): the score is the mean over covered bases, min
  and max come from the covering records, and the extent is the bases covered.
  Adjacent equal rows merge, so a merged row's bounds follow the fetch while the
  value at every base does not. Rows wholly outside the region drop.
- **Records that overlap or run out of order are binned as given.** The format
  forbids both.
- **The fetch hands bbi a span from the middle of the picked tier**, never the
  view's, which rounds and can land one ulp under a level's boundary.
- **A file with no zoom levels gets none.**

## Consequences

- Callers that send no `bpPerPx` (Save track data, `jb.getFeatures`) read raw
  records.
- In `avg` mode a single-base outlier is diluted by its bin; whiskers keep it,
  and now pack a band where raw rows had none.
- At 1000 sources the FST scan's fill goes from 266.4 to 34.0 MiB and its pack
  from 245 to 37 ms. The worker pays up to about 12% more a source where bins
  answer.
- A MultiBigWig asks its sources for zoom ranges ten at a time: a thousand
  remote files had fired every sample at once.
- A sample can keep or drop a bin the whole file would not. The rows stay exact
  either way. On 15 local files, checked against every record, and 8 public ones
  of 0.1-9.9 GB, checked against 24 runs spread over each, it kept the bins that
  halve the rows on all 23. Each of those 192 runs alone gave its file's answer.
- The first view of 40 copies of a 67 MB BigWig in a synthetic zoom, at 60 ms a
  round trip and 50 Mbit/s, takes 1.1 s where four windows took 3.5 s, and
  5.2 MB where they took 22.0 MB.

## Rejected alternatives

- **Per-pixel decimation at the fetch zoom.** A payload serves a 4x band, so
  pixel-exact bins go coarse on the first zoom-in.
- **Bins spanning the whole bin.** They widen sparse data and make a one-record
  bin disagree with its record.
- **The halving test per region.** Shipped first: a pan or refetch could flip a
  locus between bins and raw.
- **Binning whenever it saves any rows.** scRNA's 32 bp bins take 846 rows to
  640 but ship 12.2 MiB against 9.7, and blend 10-40 bp records.
- **A ladder down to 2 bp.** Refetches at zooms already at a row a pixel.
- **The span from the header alone.** `dataCount` counts sections: 1,023 bp on
  1 bp records.
- **The span remembered from whichever fetch ran first.** The declared range
  would depend on fetch order.
- **Binning in `processFeaturesFromArrays`.** The executor does not know the
  tiers.
- **The mean record span, over windows at four of the root's children.** Used
  until the amendment. Each window's leaf and blocks cost a 64 KiB request, 472 KB a file. One
  record spanning a gap decided the mean: ENCFF826FLP.bw read 10,775 bp where
  its records average 115, and drew 19,188 rows where a bin draws 602.
