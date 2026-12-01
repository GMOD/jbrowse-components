---
name: the-hprc-summary-tier-swaps-on-span-or-on-cost
description: The hosted HPRC summary tier is built but stays off for `hprc_maf.json` because it swaps on span; swapping on cost, the byte gate's verdict, lets it on. An overlap-collapse report to `maf2bed` is also owed.
---

# The HPRC summary tier swaps on span or on cost

**Ruling**: swap on cost, the byte gate's verdict. It swaps at 20 kb today, and
the tutorial figure is drawn at 83 kb, so wiring the hosted summary into
`hprc_maf.json` would replace the per-haplotype rows the figure exists to show
for a 3.50 MB read against a 5 MB budget
([MAF_LARGE_BLOCKS](../../reference/MAF_LARGE_BLOCKS.md)). The tier is hosted
(`demos/hprc/hprc-v2.1-mc-grch38.summary.bed.gz`, built by
`build_hprc_maf_summary.sh`) and turns 3.19 GB refused on chr6 into 150 kB.

Also owed: report to `maf2bed` that `--summary` emits a haplotype's overlapping
runs separately and `--merge-gap` cannot reach them (500 to 50,000 removes 0.04%);
collapsing them into their union is 28x genome-wide. The build script carries the
workaround.
