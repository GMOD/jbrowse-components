---
name: protein-figures
description: "The protein-browser hero figures, a genome view linked to Mol* structures: what each must show, the choices its spec does not explain, and the traps that produce a plausible wrong one. Read before reshooting or adding one."
audience: internal
kind: spec
---

# Protein figures

Each figure tells one story: a variant whose structural consequence the reader
can see, the JBrowse app UI in frame, short callouts. Colin picked them for an
NIH R01. Unbuilt candidates are in
[ideas/collections/protein-figures-unbuilt.md](../ideas/collections/protein-figures-unbuilt.md).

## What a figure must show

- **What the variant does**, not an agreement between two per-residue maps.
  The scan-vs-AlphaMissense pair "just says 'crispr matches prediction'"
  (Colin, 2026-10-21), so it is gallery, not hero.
- **A painted fold reads as damage spreading from the variant.** Each
  residue's color is the effect of changing that residue, on the wild-type
  fold; the mutant never appears. A painted fold needs a key saying "effect of
  changing each residue", not just a pill naming its source.
- **The linear view stays critical**: genome evidence drives the structure.
- WILD TYPE / MUTANT pills are "turbo clear"; keep the app chrome.
- One hue shared by the codon column, its chip and the residue carries the
  link (the cold review below).

## The figures

Each is a `website/scripts/specs/protein_figure_*.ts` whose comments say how its
panels, cameras and tracks were chosen; sessions sit beside it, so a figure
recaptures without its builder. Builders re-derive cameras and superpositions
and are machine-local under `~/src/protein-figure-builders/` (`hero-figures/`,
`hero2/`, `ccr5/`, `metex14/`). What the specs do not say:

- **TP53 Y220C and HBB E6V are the heroes.** HBB E6V with an MSA
  (`_hbb_e6v_msa`) is in no doc, as the PI picks between it and the plain one;
  plug and pocket (`_hbb_e6v_pocket`) is a grant figure in no doc.
- **HBB E6V**: at 58 Å out Protein3d wrote the Glu6 label of the other β chain
  in the corner, so the camera sits at 48 Å.
- **HBB E6V with an MSA**: no residue row under the codons, since the gene track
  already prints M1..G30. `treeWidth` is set because the fitted label column
  ellipsized names.
- **CCR5 Δ32**, cut: maraviroc (an analogy beside a consequence), allele
  frequency (its interesting form is by population), ClinVar (draws the deletion
  as a green "benign" bar). Genotypes are from EBI's 2022 phased panel; the S3
  copies of the 2020 VCFs are empty.
- **MET exon 14 skipping**, cut: an "empty pocket" panel (a chain filter no
  reader can set, and CBL still binds other substrates).
  `scripts/build_metex14.sh` aligns with HISAT2, since minimap2 2.27's
  `splice:sr` lost most spliced reads.
- **KRAS G12C** and the scan-vs-AlphaMissense pair stay in the gallery.

## Traps

- A display setting in a session spec, or a dragged track height, lands on
  the track's shared display config, so a track open in two views draws one
  height and one sort in both. `met_ex14` gives its DNA track one height.
- Adding a view shifts `anchor.view` indexes; a residue callout then anchors
  to the wrong panel without an error.
- The generator has no in-page wait, so a late color depends on the plugin's
  ready marker covering it; a fixed `delay` shot green folds in a different
  panel each run.
- A spec file that fails to parse breaks every capture, since the generator
  loads them all.
- A component-id mark draws the ligand of every chain, undrawn ones included;
  name one copy by residue (`A:402`).
- A PDB entry's first assembly can be one chain (3BUX's are the peptide alone
  and CBL alone until assembly 5). Query every assembly
  (`data.rcsb.org/rest/v1/core/assembly/<id>/<n>`) before saying a partner
  needs "Deposited model".
- A fibril's principal axis of chain centroids can run across the two
  protofilaments; the rung axis is the vector between the closest pair of
  chains.
- An alignments track short enough to pack the deletion-carrying reads out of
  sight reads as reference; CCR5's read tracks are 160 px and sorted on a base
  inside the deletion.
- A camera aimed at the face a color occupies overstates how much of the
  protein it is; CCR5's panel B turns until kept and lost halves sit side by
  side, as the residue counts say (182 kept, 129 lost in 6MEO chain B).
- `~/src/protein-figure-builders/metex14/walk.mjs` walks the MET tutorial's
  clicks against the hosted app; rerun it after changing a step.
- A palette previews on all three views before a release: msaview's domain
  colors feed the genome domain track and protein3d through one color object,
  so an `encodings: [{ channel: 'featureFill', field: 'name', domain, range }]`
  on the MsaView snapshot in a temporary spec copy recolors all three against
  the hosted plugins.
- Give a session `highlights[].color` an opaque hex (`#e0218a`): an alpha below
  1 renders protein3d's spheres dark maroon or black. The opaque genome band
  then covers the codon, so keep a GWAS label clear of it.
- A protein3d capture with a hover can keep Mol*'s default element colors
  (lime carbons) around the hovered residue; re-shoot before reading it as a
  palette effect.
