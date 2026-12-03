C. elegans chrII: DL238 sequence that MY2693's assembly skips
=============================================================

DL238 contig JAFETN010000011.1:1,664,865-1,748,588 (83.7 kb) meets a 135 bp
junction in MY2693 contig JAFETW010000005.1. Open config.json in JBrowse 2.

Sources
-------

  Assemblies: GCA_016989505.1 (DL238) and GCA_016989105.1 (MY2693), Lee et al.
  2021, Nat Ecol Evol 5:794-807.
  Reads, all MY2693: PacBio HiFi SRR41812301 (PRJNA1558913); Illumina
  SRR9322393, SRR9322470 and SRR9322471 (PRJNA549503).

Rebuild
-------

  scripts/build_celegans_chrII_bubble.sh        contigs and the PAF
  scripts/build_celegans_chrII_bubble_reads.sh  reads, depth and annotations
