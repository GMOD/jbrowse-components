---
name: figures-blocked-on-data
description: Figures nobody can shoot until someone builds, hosts or pays for their data or makes a call, among them a dotplot set at one genomic scale, a genome-wide wolf-ancestry sweep, a selection scan over a multi-genome track and cancer SV datasets, plus recorded dead ends.
---

# Figures blocked on data, a cost or a call

Each needs a build, a `scripts/deploy-demo.sh` upload, an agreed cost or a
decision. Graph figures are in
[pangenome-figures-unshot](../ready/pangenome-figures-unshot.md).

- **One genomic scale across a dotplot set.** `squareView()` averages
  `bpPerPx`, so the hexaploid overflows while the diploid leaves whitespace, and
  a spec cannot set `bpPerPx`.
- **The wolf-ancestry sweep across all autosomes**, for genome-wide fractions in
  the local-ancestry tutorial: `build_dog10k_wolfdog_ancestry.sh` over
  chr1..chr38, 4-5 hours. Eight animals is noisy: describe it, do not call it
  selection.
- **A selection statistic over a multi-genome track** (Jiao & Schneeberger 2020
  Fig 3d). No hosted statistic shares an anchor with a multi-genome track.
  Arabidopsis accessions have assemblies and no statistic; Dog10K has one
  reference; DEST has statistics and no assemblies.
- **HCC1395 multi-caller copy number**: SEQC2's six callers plus arrays, HiFi at
  `downloads.pacbcloud.com/public/revio/2023Q2/HCC1395/`, all hg38. "Callers
  disagree, adjudicate them against the reads."
- **COLO320-DM ecDNA** (MYC, CN ~100): raw ONT fastq in `PRJNA1110283`, 33-53 GB
  a run, needs a genome-wide minimap2 run. Blocked by disk.
- **bedMethyl with 5mC and 5hmC side by side**, for the bedMethyl section of
  `quantitative_track.md`, whose figure has one 5mC subtrack. HG002 has no 5hmC
  to show: over the SNRPN HP1 window it averages 1.1% against 73% for 5mC, and no
  20 kb window with coverage averages above 7%. Brain or neuron ONT data with
  `modkit pileup` output is the candidate, cut to a region under
  `jbrowse.org/demos/methylation/`.

Dead ends: **SK-BR-3** (every Schatz-lab file 404s; raw CLR in `PRJNA476239`
only); **C-GIAB / HG008** has no RNA; COLO829 has no RNA and K562 no usable hg38
WGS.

Removed pages, none back as written: `readpair_heatmap`; `introgression` (no
checkable archaic figures, no negative control); `pangenome_chrm` (its caption
claimed lineage clusters the matrix did not show). Clustering chrM haplotypes
against Haplogrep lineages is still a route no page has.
