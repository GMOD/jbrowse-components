---
name: hic-cohesin-loss-comparison-demo
description: The Hi-C comparison is shown on two cell lines (K562 over GM12878); the canonical treatment-against-control picture is cohesin loss, Rao 2017's HCT116 RAD21-mAC with and without auxin, and it needs a hosted copy that answers range requests.
---

# A cohesin-loss demo for the Hi-C comparison

`hic/observed_control` shows K562 over GM12878 at BCR-ABL1, two genomes. The
treatment-against-control case is cohesin loss: RAD21 degraded in HCT116 erases
loop domains while compartments strengthen.

- **Data**: Rao 2017 (GEO GSE104334) `.hic` files, untreated and auxin-treated;
  4DN's bucket may host copies that answer range requests, else copy the pair to
  jbrowse.org ([HOSTING](../../reference/HOSTING.md)).
- **Shape**: both maps and their comparison in `config_demo.json`, a figure at a
  locus with strong loops, a sentence in "Comparing two conditions".
- **Compartments**, computed outside JBrowse: `juicer_tools eigenvector KR <hic>
  <chr> BP 250000` (empty below 250 kb), then write intervals from chrom.sizes,
  clip the last bin, drop `NaN`, flip sign against gene density,
  `bedGraphToBigWig`; both on one pinned scale. Run the recipe before citing it.
