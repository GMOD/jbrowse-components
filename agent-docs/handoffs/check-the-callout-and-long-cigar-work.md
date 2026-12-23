---
name: check-the-callout-and-long-cigar-work
description: A second read of 23 December's callout anchors (`score`, `genotype`), the long CIGAR op fix and 15 republished figures. All landed and live; waiting on the checks its author did not make, listed first.
---

# Double-check the callout anchors and the long CIGAR fix

Landed on main on 2026-12-23 and live on the site at `2becebe1fd`: `ab550b210b`
(CIGAR), `5e76c8233f` and `c5c40dc07a` (captures and 13 figures), `811052a617`
(`genotype`), `6172f7caaa` (`score`, soybean, `hbb_e6v_msa`). `pnpm verify
--full` and CI passed at that commit, except the macOS Electron job, which had
no runner.

## Not verified

1. **The CIGAR fix was never seen drawing.** `packCigarOp.ts` splits an op of
   2^28 bp or more, and only the parsers are tested. Open a PAF with one
   `830829764M` record in a dotplot and a linear synteny view, zoom far in, and
   look for a seam or a wrong hover where two words meet.
2. **Most stated scores were read off the display.** I put in an impossible
   score and copied the value the capture reported, so they hold a callout in
   place but do not confirm its claim. Independently sourced: soybean (the bigWig
   and the VCF) and TCGA (percentages already in the spec). Not: TP53's 0.87 and
   -0.66 (is the 0.87 point Y220C, and the -0.66 one Y220F?), chr17 depth,
   Tajima's D, BoLA, gnomAD coverage, NA12878 depth.
3. **`sv_cgiab/cnv_chr17_loh` was not reshot after its last edit** (the "two
   copies" label's `dy`, 65 to 48).
4. **Seven figures' specs moved to `score` with no new picture published**:
   `protein/tp53_y220c`, `sv_cgiab/cnv_chr17_loh`, `popgen/tajimad_cyp6g1`,
   `pangenome/bovine_whole_chromosome`, `qc/smn_problematic_regions`,
   `read_marks/depth`, `tcga/cohort_cnv_genome`. The next reshoot moves their
   arrows a little.
5. **`protein/tp53_y220c` also draws its surface differently now**: the magenta
   patch has a ragged edge where the published one fades. I did not look for the
   cause, which may be the protein3d plugin. Settle it before republishing.
6. **`protein/hbb_e6v_pocket` draws chain H's cartoon twice over residues 1 to
   84**, the structure's and a whole-chain mark's, both grey. It looked clean in
   one capture; look for flicker in the live view.

## Read critically

- `scoreMarksAt` in `LinearMarkDisplay/model.ts` scans every instance and calls
  `inkOfInstances` once per match: slow over a wide `loc`. Faceted rows, a line
  mark and a reversed region have no test.
- The 5% tolerance in `scoreAnchor.ts` is linear, so it is wrong on a log axis.
- A sequence displayed in two regions answers from both, while the x comes from
  `getHighlightCoords`, which picks one.
- `rowGenotypesAt` takes records starting at the base, else all covering it, and
  every one must match. Is that right for overlapping structural variants?
- A figure with several bad callouts reports only the first.

## Left as they were

- Arrows at a step edge (`driver_smad4_loh`, `k562_amplicon_dna`) and labels
  parked beside data (`hic/compartment_switch`, `gene_density_chr1`) keep
  `fracY`: a score moved the label onto the data.
- `grant/hbb_e6v_pocket` and `grant/protein_row` capture again but have no
  `figures.lock` line, so they were not published. In the row figure the "SICKLE
  HEMOGLOBINS STICK" label touches the molecules.
- `protein/hbb_e6v_msa` is published, and no docs page shows it.
- What still has no anchor is in
  [screenshot-anchors-for-reads-arcs-blocks-and-cells](../ideas/ready/screenshot-anchors-for-reads-arcs-blocks-and-cells.md).

Delete this file once the first list is settled.
