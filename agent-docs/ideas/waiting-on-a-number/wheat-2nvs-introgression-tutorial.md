---
name: wheat-2nvs-introgression-tutorial
description: A tutorial reproducing Walkowiak 2020's percent-identity track for the Ae. ventricosa 2NvS segment on wheat 2A; the build script is on main, and it waits on a minimap2-versus-nucmer identity comparison that justifies the aligner.
---

# Wheat 2NvS introgression tutorial

Reproduce Walkowiak et al. 2020 Fig. 2 track iii, percent identity to Chinese
Spring: the ~33 Mb Ae. ventricosa segment at the start of 2A in Jagger, Mace, SY
Mattis and CDC Stanley, others as controls. `scripts/build_wheat_introgressions.sh`
(minimap2 asm20) is on main; no page or upload.

**The number**: minimap2 against nucmer identity on the same 10 Mb pieces, to
justify the aligner (nucmer's case is that the paper used it, and unique-match
anchoring in an 85%-repeat genome). No sampled route. minimap2 `-c` on whole 800 Mb
chromosomes ran out of ~100 GB; unsplit nucmer is one thread per query.

Data: GrainGenes' JBrowse 2 serves ranges without CORS, so the demo needs hosting
(its spelt GFF is `T_spelta.sorted.gff3.gz`); 2A needs CSI. ada's
`/mnt/sdb/cdiesh/wheat_introgressions/build/` holds chr2A of all 11 and
`chunktest/Mace.delta`; tools under `$HOME/.local/bin`.

A neighbour: shared haplotype blocks across wheat cultivars
([Brinton et al. 2020, Commun Biol](https://doi.org/10.1038/s42003-020-01413-2)).
