---
status: Accepted
summary: "`BigWigAdapter` serves up to two synthetic power-of-two zoom tiers between a file's raw section and its first zoom level, kept only where coarser than the raw records, so a raw-section zoom draws at most two bins a pixel"
---

# ADR-129: A BigWig's raw section answers in synthetic tiers

## Status

Accepted (2026-09-17). Narrows the raw-section range
[ADR-125](adr-125-the-adapter-declares-the-zoom-range-its-answer-serves.md)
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
  `b0 / 4`. `syntheticReductionLevels` keeps those at or above twice the raw
  section's mean record span. The adapter puts them in front of the file's
  levels. Bins sit on absolute multiples, so a bin is the same in every fetch.
- **Why two.** Writers size the first level by bytes, so it keeps no fixed ratio
  to the data; what files share is that under the second tier's floor the raw
  section holds about a row a pixel.
- **Why twice the span.** Binning halves the rows only where a bin holds two
  records, and a binned row is wider (20 bytes against 12). The test is a
  property of the file and the bin, so a pan or refetch cannot flip a locus.
- **The span comes from records**, since the header has no record count.
  `sampleMeanRecordSpan` opens windows where four children of the raw index's
  root start. Under 64 records it answers NaN, which keeps every bin off. Only a
  zoom a synthetic bin could serve reads the sample (35-72 KB).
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
- The mean span is a sample. CD4_T's is 16.4 against 19.3, so a sample can keep
  or drop a bin the whole file would not. The rows stay exact either way.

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
