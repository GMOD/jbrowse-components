---
name: deep-coverage
description: Measured on HG002 300x: the insert-size ±3 MAD cut flags ~1% of any sample, and a support floor must count over a window or it deletes real translocations. Read before adding a threshold to the alignments plugin.
kind: measurement
---

# Deep-coverage short reads: thresholds

**A cut calibrated as a fraction of the sample flags a fixed fraction of it,
however deep the pileup gets.** Ask what a new threshold does when the sample is
10x larger. Measured on GIAB HG002 300x over windows with no structural variant.

- **Insert size:** median ± 3·1.4826·MAD paints about 1% long with no deletion
  present. `widenBandToEventScale` floors the band to 2x / 0.5x the typical
  fragment, as a `max`, so a shallow pileup keeps the tighter band.
- **Interchromosomal support counts over a window.** A real translocation's mates
  straddle the breakpoint, so under an exact key every one is a singleton and a
  `support >= 2` floor deletes it with the noise. `clusteredInterchromSupport`
  counts over one fragment length, from `stats.upper`, on both sides.
- **Declined: windowed support on same-chromosome discordant pairs.** Their TLENs
  are a smooth tail cut by the band, so support is a density filter that grows
  harshest where coverage is deepest.
- **Three rules answer "is this event real":** `featureFrequencyThreshold`
  (depth-ramped, in the worker), `coverage.alleles.filter` (flat, at draw time, 0
  by default because a floor hides low-frequency variants) and
  `coverage.interbase.filter` (`depth` 8, `count` 4, `fraction` 0.3).
- **The interbase count pools insertions and clips.** A share per type was
  reverted: a read ending inside an insertion is clipped, so its clips spell the
  insertion. Declined: skipping piles of only 1-2 bp clips (2009 to 1618
  triangles on one RNA-seq set, none on DNA), and letting a short clip count only
  beside an insertion (lost the UHR IGL V–J joins at chr22:22,906,588).
- **On a log axis the colored fraction is the allele proportion**, not a count
  off the y-axis (`coverageSnp.slang`); baking the axis in would repack on every
  autoscale.
- **Paint order is an interest ranking** (`arcPaintRank`): baseline arcs outnumber
  categorized ones by over 100:1. `ordinaryPairs.show` off hides a pair only when
  it is proper and paints the baseline slot.
