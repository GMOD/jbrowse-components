---
name: tutorial-holstein-lethal-haplotypes
description: A livestock trait module taking Holstein lethal haplotypes (never homozygous on the chip) down to their structural alleles, HH5's 138 kb deletion and the APOB ERV insertion, by reusing the POLLED read pipeline on the Swiss Holsteins.
---

# Holstein lethal haplotypes down to their structural alleles

For the livestock half of a breeder audience. The classical result is
[VanRaden et al. 2011, J Dairy Sci](https://doi.org/10.3168/jds.2011-4624):
haplotypes never seen homozygous. The modern ones are HH5, a 138 kb deletion
removing _TFB1M_
([Schütz et al. 2016, PLoS ONE](https://doi.org/10.1371/journal.pone.0154602)),
and cholesterol deficiency, a 1.3 kb ERV insertion in _APOB_ (Schütz 2016;
[Menzi et al. 2016, Anim Genet](https://doi.org/10.1111/age.12410)).

Reuse `scripts/build_bovine_polled_reads.sh` on the ~480 Swiss Holsteins
(PRJEB18113, PRJEB83441): a depth heatmap for HH5, split and clipped reads for
the insertion, and phased rows showing no homozygote. Each locus has 20-60
carriers. Coordinates are on UMD3.1, so it ties to the chip markers.
