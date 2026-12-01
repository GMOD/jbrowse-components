---
name: coverage-summarization-by-read-attribute
description: The coverage band could partition depth by MAPQ-0, discordancy or HP tag, or add a continuous lane (mean base quality, insert size, fraction clipped), reusing the compute-pack-draw steps it already runs for bases and modifications.
---

# Coverage summarization by read attribute

The coverage band already partitions depth (`snpCoverage`, `modCoverage`) as
compute → pack → draw steps in `runCoveragePipeline.ts`; a new mode is a new
step. Two idioms, kept apart: a **stacked partition** (MAPQ bucket, discordancy,
HP, strand) and a **continuous lane** (mean quality, insert size, fraction
clipped), which is not a partition of depth.

- Ranked: the MAPQ-0 fraction (a segmental duplication's depth step reads grey),
  discordancy, HP proportion. The first two are the cheapest copy-number
  evidence without a caller; nothing infers a copy number.
- MAPQ is free, one value a read. Mean base quality needs the CIGAR walk; a
  sum-and-count accumulator is O(span) where per-base entries measured 30.5M and
  2.0 GB on a 1 Mb pacbio pileup.
- **Do not bound a lane with `subPixelBinBp`**: a mean needs its whole sample.
- The mode defaults to following color-by where a mapping exists. The axis and
  legend change with it. Worker-side per ADR-144.
