---
title: 'See where a variant falls on a protein: TP53 R248'
sidebar_label: Proteins (a variant on its structure)
description:
  Open TP53 at a cancer hotspot codon with its 3D structure and an alignment of
  related proteins, linked residue by residue, then do the same for your gene
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
---

The effect of a missense variant depends on what its residue does in the folded
protein. Arginine 248 of p53, one of the residues most often mutated in human
cancer, touches the DNA that p53 binds. We open its codon beside a crystal
structure and an alignment of related proteins.

<Figure caption="TP53 codon 248 on the gene over ClinVar (red: pathogenic) and AlphaMissense, in an alignment of p53 relatives, and in magenta on a crystal of p53 bound to DNA." src="/img/protein/protein_browser_tp53.png" />

## Prerequisites

- A web browser. genomes.jbrowse.org loads the two plugins that draw the
  structure and the alignment; [](/docs/user_guides/protein_views) installs them
  in your own JBrowse.

## The data

Nothing to download: the page fetches each gene's data when you open it.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                    | File                                                                                                                                                                                   |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The p53 DNA-binding core on DNA, PDB 3KMD                     | [3KMD.cif](https://files.rcsb.org/download/3KMD.cif)                                                                                                                                   |
| A p53 peptide bound to MDM2, PDB 1YCR                         | [1YCR.cif](https://files.rcsb.org/download/1YCR.cif)                                                                                                                                   |
| The core on DNA, wild type (5MG7) and R273H (7B49)            | [5MG7.cif](https://files.rcsb.org/download/5MG7.cif)<br>[7B49.cif](https://files.rcsb.org/download/7B49.cif)                                                                           |
| The p53 core without DNA, PDB 2XWR                            | [2XWR.cif](https://files.rcsb.org/download/2XWR.cif)                                                                                                                                   |
| CRISPR scan of _TP53_ missense changes, from Funk et al. 2025 | [TP53.sge.missense.bedGraph.gz](https://jbrowse.org/demos/tp53_sge/TP53.sge.missense.bedGraph.gz)                                                                                      |
| Predicted structures, protein families and orthologs          | [AlphaFold DB](https://alphafold.ebi.ac.uk/)<br>[InterPro](https://www.ebi.ac.uk/interpro/)<br>[NCBI Datasets](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/reference-docs/rest-api/) |

</details>

## Open TP53 at residue 248

1. Open the [protein browser](https://genomes.jbrowse.org/protein-browser/) and
   click the **TP53** chip. A map of the protein's domains appears, with R248
   marked on the ruler.
2. Tick **Advanced**. The **Structure** box shows 3KMD, the DNA-binding core of
   p53 on DNA.
3. Set **Color** to **AlphaMissense pathogenicity**, the predicted damage from a
   change at each residue.
4. Click **Open in JBrowse ↗**.

<Figure caption="The protein browser focused on R248, with Advanced ticked to show the structure and coloring boxes." src="/img/protein/protein_browser_page.png" />

A new tab opens with three linked views:

- the coding exons of one transcript, with the introns cut out
- the alignment of its Pfam family around R248
- the structure, with R248 selected

## Follow codon 248 onto the structure

Hover the marked codon on the gene: its residue lights up on the structure, and
its column in the alignment. Hovering either of those lights up the codon.

- **On the structure**, Arg248 reaches into the DNA, so a change here removes a
  contact p53 uses to bind its target genes.
- **In the alignment**, most relatives have arginine in that column.
- **On the gene**, ClinVar's pathogenic records crowd the exons that encode the
  DNA-binding core and thin out at both ends.

<Video src="/media/proteins/variant_to_residue.mp4" caption="The single-base missense changes at codon 248 beside the p53 core without DNA (PDB 2XWR). Hovering the codon marks residue 248 in the fold." />

## Open p53 bound to another protein

PDB entry 1YCR holds MDM2, which marks p53 for destruction, and the piece of p53
it grips.

1. Open
   [the protein browser with 1YCR chosen](https://genomes.jbrowse.org/protein-browser/?gene=TP53&ref=9606&structure=1ycr)
   and click **Open in JBrowse ↗**.
2. Open the chain picker in the structure's header. It lists chain A, which is
   MDM2, and starts on chain B, the p53 piece that aligns to the transcript.
3. Pick **Mapped chain** in the palette menu to color p53 apart from MDM2.

Or open it from the gene, as in the figure:

1. On the [hg38 page](https://genomes.jbrowse.org/ucsc/hg38/), click
   **JBrowse**, then type `TP53` into the location box and press Enter.
2. Right-click _TP53_ in **NCBI RefSeq - RefSeq All** and choose **Launch →
   Protein view...**.
3. Type `1YCR` into **Add PDB ID**, press Enter and click **Launch**.

<Figure src="/img/protein/tp53_mapped_chain.png" caption="The chain picker on 1YCR: the p53 peptide (blue) is mapped to the gene, and MDM2 stays gray." />

## Compare a mutant structure with the wild type

Residue 273 is another p53 hotspot that touches DNA. The PDB has both forms on
DNA:

- **5MG7**: wild type, with arginine.
- **7B49**: the cancer change, histidine, crystallized with a compound that
  helps the mutant bind DNA.

To see both from one camera angle, click **Open or rebuild this view** under the
figure and pick **Open in JBrowse Web**. The genome view above them is at
`chr17:7,673,757-7,673,847`. Scroll it down to reach the gene, which sits under
the CRISPR scan.

<Figure src="/img/protein/tp53_r273h.png" caption="TP53 codon 273 in a CRISPR scan, above p53 on DNA in wild type and R273H. The shorter histidine stops farther from the DNA." />

## Open a gene of your own {#an-alphafold-model-colored-by-plddt}

Type a gene into the protein browser's search box and tick **Advanced**. The
species box takes any species genomes.jbrowse.org hosts with NCBI gene
annotation. Then choose what the session opens on:

- **The whole gene**: click **Clear** if the page already has a focus.
- **A domain**: click it on the map.
- **One residue**: type its position into the **Residue** box and click
  **Focus**. If the box is missing, click **Clear** first.
- **A complex**: click **Partners...** or **Ligands...** to list what touches
  this protein in the PDB, then click a red mark, which shows where.

The structure defaults to the AlphaFold model. A focused residue that touches
DNA, a ligand or another protein in the PDB opens that entry instead.

Many proteins have no experimental structure. One is grapevine _VviAGL11_, where
a change from arginine 197 to leucine is linked to seedless grapes
([Royo et al. 2018](https://doi.org/10.1104/pp.18.00259)). NCBI and the browser
call the gene _MADS5_.

1. [Focus the protein browser on residue 197](https://genomes.jbrowse.org/protein-browser/?gene=AGL11&ref=29760&residue=197)
   and click **Open in JBrowse ↗**.
2. The alignment opens at its first column. Drag the shaded box in the strip
   above it to the right end to reach residue 197, which is highlighted.

The model is colored by AlphaFold's confidence: dark blue is very high, light
blue confident, yellow low and orange very low. A residue's position in the
yellow and orange parts means little.

<Figure src="/img/protein/agl11_codon_hover.png" caption="VviAGL11 codon 197 on the gene, in its alignment, and on the seedless cultivar's AlphaFold model, where confidence falls from blue to orange." />

The link opens the model of the reference genome's protein, from Pinot Noir,
which has arginine at 197. The figure shows the model of the seedless cultivar
Sultanina ([A0A217EJJ0](https://alphafold.ebi.ac.uk/entry/A0A217EJJ0)), which
has the leucine.

## See also

- [](/docs/user_guides/protein_views)
- [](/docs/tutorials/protein_variants_sickle_cell)
- [](/docs/tutorials/protein_variants_dog_myelopathy)
- [](/docs/tutorials/protein_domains)

## External links

- [Protein browser](https://genomes.jbrowse.org/protein-browser/)
- [AlphaFold DB](https://alphafold.ebi.ac.uk/)
- [InterPro](https://www.ebi.ac.uk/interpro/)
- [g2p_mapper](https://github.com/cmdcolin/g2p_mapper)
- [Proteins in the Genome Browser](https://github.com/GMOD/proteinbrowser)

## Citations

- Diesh et al. (2026).
  [Proteins in the Genome Browser: Integration of Phylogenies, Alignments, and Structures With Nucleotide-level Evidence in JBrowse 2](https://doi.org/10.1016/j.jmb.2026.169645)
- Funk et al. (2025).
  [Deep CRISPR mutagenesis characterizes the functional diversity of TP53 mutations](https://doi.org/10.1038/s41588-024-02039-4)
- Kussie et al. (1996).
  [Structure of the MDM2 oncoprotein bound to the p53 tumor suppressor transactivation domain](https://doi.org/10.1126/science.274.5289.948)
- Royo et al. (2018).
  [The major origin of seedless grapes is associated with a missense mutation in the MADS-box gene VviAGL11](https://doi.org/10.1104/pp.18.00259)
