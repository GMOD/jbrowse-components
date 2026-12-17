---
name: pag-workshop-trait-modules
description: The PAG JBrowse 2 workshop (January 2027) built around trait loci; soybean Rhg1, cattle POLLED, rice GW5 and tomato fw3.2 have tutorial pages and slide figures. Waiting on the rice 12 kb deletion checks, a Desktop wifi fallback and the old cattle markers' build script.
---

# PAG workshop: trait modules for breeders and animal geneticists

The workshop reaches breeders and animal geneticists through their own tasks:
each module starts at a trait (a GWAS peak or a known gene), goes through the
panel's genotypes, and ends at the structural allele in lanes and reads. Each
figure reproduces a named paper's result and says where it does not.

Order (Colin's call, kept): rice hands-on, soybean shared session, tomato
demo, POLLED demo, own files to a shareable URL, questions; old markers as a
link only. Each module's results and papers are on its tutorial page:
`soybean_rhg1.md`, `pangenome_rice.md`, `pangenome_tomato.md`,
`pangenome_cattle.md` under `website/docs/tutorials/`. Slide figures are on ada
under `~/work/pag-spikes/round3-figures/`. The own-files close passed a dry run
over a throttled link; its slide links straight to GW5, since a GenArk search
for `GW5` finds nothing (`LOC4338011` does).

## Next

- Rice DEL13k, a 12,166 bp deletion at IRGSP chr05:5,352,308-5,364,473 (7.8 kb
  before DEL1 to 298 bp before IN1) in 73 3K accessions, mostly tropical
  japonica, 72 with IN1. No paper reports it. Before Colin decides on a slide:
  a tropical japonica long-read assembly that carries or lacks it, and whether
  RDP1 accessions also in the 3K differ in seed width by it
- JBrowse Desktop with local copies of every module, the wifi fallback
- Old cattle markers (UMD3.1 chip markers beside ARS-UCD1.2 over UCSC's
  chain): its build script, build_cattle_old_markers.sh, is not on main; it sits on
  the commit "The cattle marker config opens a second view on the whole of
  chr1…". Open: grey ribbons bury the moved chr6 block, the panels differ in
  scale, `chr1b` shows "No tracks active". Compare its counts with Hermisdorff
  et al. 2020 only on its two classes (2,874 BovineHD markers on another
  chromosome; 1,507 of 1,735 unmapped newly placed on autosomes)
- HF963's POLLED track shows no band chips without an arc (`bandChipRows` in
  `plugins/alignments/src/LinearAlignmentsDisplay/bandChips.ts`)
- Optional, for the livestock half: `ideas/ready/tutorial-holstein-lethal-haplotypes.md`
