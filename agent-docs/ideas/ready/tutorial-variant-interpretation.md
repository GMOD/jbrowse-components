---
name: tutorial-variant-interpretation
description: A variant-interpretation tutorial off the hosted hg38 hub (ClinVar, ClinGen, MANE, cCREs, dbVar, gnomAD v4.1), where every track already resolves and the hard part is one uncontroversial variant with a negative control.
---

# Tutorial: variant interpretation

The gnomAD constraint view beside ClinVar on the hosted hg38 hub
(`jbrowse.org/ucsc/hg38/config.json`), which no page does;
`config_demo.json`'s gnomAD tracks are hg19. Pick one variant whose
interpretation is uncontroversial and readable off the tracks, with a negative
control: a benign neighbour, or the same class in a constrained versus an
unconstrained gene. `hg38-unipDomain` and its siblings let a variant land in a
named domain with an unannotated loop as control.

`mappability_qc.md` and `specs/ld.ts`, `popgen.ts`, `qc.ts` show the hub form.
The protein-variants series and `genomes_basics.md` cover ClinVar at a locus and
gnomAD loss of function. Support demand is zero, so judge it on the figure.
