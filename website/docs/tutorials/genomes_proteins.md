---
title: 'See where a variant falls on a protein: TP53 R248'
sidebar_label: Proteins (a variant on its structure)
description:
  Open TP53 at a cancer hotspot codon with its 3D structure and an alignment of
  related proteins, linked residue by residue, then do the same for your gene
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
---

A missense variant swaps one amino acid for another, and its effect depends on
what that residue does in the folded protein. Arginine 248 of p53 is one of the
residues most often mutated in human cancer. We open its codon beside a crystal
structure of p53 on DNA and an alignment of related proteins, and find that this
arginine touches the DNA.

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

Open the [protein browser](https://genomes.jbrowse.org/protein-browser/) and
click the **TP53** chip. The page draws the protein end to end with its domains
and marks R248 on the ruler.

- Tick **Advanced**. The **Structure** box shows the entry the chip picked,
  3KMD, the DNA-binding core of p53 on DNA.
- Set **Color** to **AlphaMissense pathogenicity**, which colors each residue by
  how damaging AlphaMissense predicts a change there to be.
- Click **Open in JBrowse ↗**.

<Figure caption="The protein browser focused on R248, with Advanced ticked to show the structure and coloring boxes." src="/img/protein/protein_browser_page.png" />

A new tab opens with three linked views of one transcript: its coding exons with
the introns cut out, the alignment of its Pfam family around R248, and the
structure with R248 selected.

## Follow codon 248 onto the structure

Hover the marked codon on the gene. Its residue lights up on the structure and
its column in the alignment, and hovering either of those lights up the codon.

- **On the structure**, Arg248 reaches into the DNA, so a change here removes a
  contact p53 uses to bind its target genes.
- **In the alignment**, most relatives have arginine in that column.
- **On the gene**, ClinVar's pathogenic records crowd the exons that encode the
  DNA-binding core and thin out at both ends.

<Video src="/media/proteins/variant_to_residue.mp4" caption="The single-base missense changes at codon 248 beside the p53 core without DNA (PDB 2XWR). Hovering the codon marks residue 248 in the fold." />

## Open p53 bound to another protein

A crystal often holds more than one protein. Open
[the protein browser with entry 1YCR chosen](https://genomes.jbrowse.org/protein-browser/?gene=TP53&ref=9606&structure=1ycr)
and click **Open in JBrowse ↗**. The entry holds MDM2, which marks p53 for
destruction, and the short piece of p53 it grips.

The chain picker in the structure's header lists both. JBrowse starts on the
chain that aligns to the transcript, so hovering a codon finds the right
protein. Pick **Mapped chain** in the palette menu to color that chain apart
from the rest.

The entry opens from the gene too, as in the figure: on hg38, right-click _TP53_
in **NCBI RefSeq - RefSeq All**, choose **Launch → Protein view...**, type
`1YCR` into **Add PDB ID**, press Enter and then **Launch**.

<Figure src="/img/protein/tp53_mapped_chain.png" caption="The chain picker on 1YCR: the p53 peptide (blue) is mapped to the gene, and MDM2 stays gray." />

## Compare a mutant structure with the wild type

Some mutants have been crystallized too. Residue 273 is another p53 hotspot that
touches DNA. The PDB has p53 on DNA with arginine there (5MG7) and with the
cancer change, histidine (7B49, crystallized with a compound that helps the
mutant bind DNA). To see both from one camera angle, click **Open or rebuild
this view** under the figure and pick **Open in JBrowse Web**. The gene above
them is at `chr17:7,673,757-7,673,847`.

<Figure src="/img/protein/tp53_r273h.png" caption="TP53 codon 273 in a CRISPR scan, above p53 on DNA in wild type and R273H. The shorter histidine stops farther from the DNA." />

## Open a gene of your own {#an-alphafold-model-colored-by-plddt}

Type a gene into the protein browser's search box. Under **Advanced**, the
species box takes any species genomes.jbrowse.org hosts with NCBI gene
annotation.

- Click a domain on the map to open the session on it. For one residue, type its
  position into the **Residue** box and click **Focus**. If the page is already
  focused somewhere, click **Clear** first. With no focus, the session opens on
  the whole gene.
- **Partners...** and **Ligands...** list the proteins and small molecules that
  PDB entries show touching this one, with a red mark where each does. Click a
  mark to choose that complex.
- The structure defaults to a PDB entry where the residue touches DNA, a ligand
  or another protein, and otherwise to the AlphaFold model.

Many proteins have no experimental structure. _VviAGL11_ is a grapevine gene in
which one change, arginine 197 to leucine, is linked to seedless grapes; NCBI
and the browser call it _MADS5_
([Royo et al. 2018](https://doi.org/10.1104/pp.18.00259)).
[Focus the protein browser on residue 197](https://genomes.jbrowse.org/protein-browser/?gene=AGL11&ref=29760&residue=197)
and click **Open in JBrowse ↗**. The alignment opens at its first column, so
drag the shaded box in the strip above it to the right end to reach the
highlighted residue 197. The model opens colored by AlphaFold's confidence: dark
blue is very high, light blue confident, yellow low and orange very low. The
yellow and orange parts have no reliable shape, so a residue's position there
means little.

<Figure src="/img/protein/agl11_codon_hover.png" caption="VviAGL11 codon 197 on the gene, in its alignment, and on the AlphaFold model, where confidence falls from blue to orange." />

The model has leucine at 197 because it was predicted from the seedless cultivar
Sultanina, while the reference genome, Pinot Noir, codes arginine.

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
