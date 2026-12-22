---
title:
  'Variants on protein structures part 5: a human disease allele that most
  mammals carry'
sidebar_label: Proteins (variants pt 5, BTG2)
description:
  Open BTG2 on codon 141, where a human missense change reported in disease is
  the normal residue of most other mammals, and find the second residue that
  changed with it on the branch leading to monkeys and apes
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
tutorial_subcategory: Variants on protein structures
---

A missense change at a residue that every species keeps is easy to suspect. The
harder case is a change that turns a human residue into the one most other
species already carry. _BTG2_, an antiproliferative gene active in the
developing brain, has such a case at codon 141: valine in humans, methionine in
mice, cattle, whales and birds. Jordan et al.
([2015](https://doi.org/10.1038/nature14497)) list V141M among human disease
mutations that other species carry as their normal residue, and found that a
second change, the lysine those species carry at residue 80, cancels its effect
in human BTG2. Residues 80 and 141 changed together on the branch leading to
monkeys and apes. We:

- open _BTG2_ in the protein browser on its AlphaFold model, and launch an
  alignment of its orthologs in 30 species
- pin the human row of the alignment, and highlight and label codons 80 and 141
  on the genome
- read which species carry which pair of residues, and where residue 141 sits on
  the model

## Prerequisites

- for your own JBrowse, the protein3d and msaview plugins from the
  [plugin store](/docs/user_guides/plugin_store); genomes.jbrowse.org already
  loads them

## The data

Nothing to download: the protein browser, the plugins and the hosted hg38 config
read these files by URL.

<details>
<summary>The files</summary>

| What it is                                                                                     | File                                                                                   |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| AlphaFold DB, the predicted structure of BTG2, UniProt P78543                                  | [AF-P78543-F1](https://alphafold.ebi.ac.uk/entry/P78543)                               |
| ClinVar, which UCSC distributes as its ClinVar Variants track and the hosted hg38 config loads | [clinvarMain.bb](https://hgdownload.soe.ucsc.edu/gbdb/hg38/bbi/clinvar/clinvarMain.bb) |
| NCBI's ortholog report, the rows of the alignment                                              | [rest-api/](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/reference-docs/rest-api/)    |

</details>

## Open BTG2 on codons 80 and 141

[Part 1](/docs/tutorials/protein_variants_sickle_cell) walks through the protein
browser's linked session. _BTG2_ has no crystal structure covering residue 141,
so the session opens on its AlphaFold model:

- open
  [genomes.jbrowse.org/protein-browser/?gene=BTG2&ref=9606](https://genomes.jbrowse.org/protein-browser/?gene=BTG2&ref=9606)
  and click **Open in JBrowse ↗**
- close the AlphaMissense track with the × on its label, and the BTG2 orthologs
  view with the × on its title bar. The session aligns a hundred species, more
  rows than fit on screen
- type `chr1:203307180-203307400` into the location box, which holds both codons
  in the second exon
- right-click the _BTG2_ transcript and choose **Launch → MSA view...**. On the
  **Orthologs** tab, set **MSA Algorithm** to **In browser, query-anchored**,
  set **Rows to align** to `30`, untick **Open beside the genome view** so the
  alignment opens under it, and press **Submit**. The alignment is built in your
  browser from NCBI's orthologs, one row per species, the closest species first
- pick **Use as reference row** on the `human_query` tip of the alignment's
  tree, so a residue matching human draws as a dot

Label the two codons, which marks them in all three views:

- drag across the scale bar over `chr1:203,307,199-203,307,201`, codon 80, and
  pick **Highlight region**, then do the same over
  `chr1:203,307,382-203,307,384`, codon 141
- click the link chip at the top of each band, pick **Edit label...** and type
  `R80` or `V141`
- hover codon 141 on the gene

<Figure src="/img/protein/btg2_v141m.png" caption="BTG2 codons 80 and 141 on the gene, in the ortholog alignment and on the AlphaFold model. The monkey and ape rows match human at both columns (dots); the other mammals, the birds and the turtles carry K80 and M141. Val141 sits in the model's low-confidence tail." />

## Read which species carry which residues

With human as the reference row, each row's letters at the two highlighted
columns are where it differs from human:

- the rows of monkeys and apes draw dots at both columns: they carry arginine 80
  and valine 141, as human does
- the rodents, carnivores, cattle, horse, birds and turtles carry K80 and M141.
  In the full hundred-species set, tarsier and galago do too, so the pair
  changed on the branch leading to monkeys and apes
- fish and amphibians differ from human at many more columns, and some carry
  other residues at 141

Click the box under codon 141 in the ClinVar track to open its record, c.421G>A
(p.Val141Met). ClinVar lists it as uncertain significance; the alignment shows
why a conservation score alone could not settle it.

On the model, residue 141 sits in the C-terminal tail that AlphaFold places with
low confidence (yellow and orange), far from residue 80 in the folded domain. A
model's distance in a disordered region says little about how two residues
interact, so the pair's link comes from the alignment, not the structure.

## Run the same steps on your own gene

On any gene the protein browser opens:

- pin the human row and highlight a variant's codon to see which species carry
  the variant's residue as their own
- **Choose isoform** and **Rows to align** under **Launch → MSA view...** in a
  gene's right-click menu change the query transcript and how many species are
  aligned
- the tree's row menu collapses a clade, which keeps a large alignment readable
  while you compare two groups

## See also

- [](/docs/tutorials/protein_variants_sickle_cell)
- [](/docs/tutorials/protein_variants_kras)
- [](/docs/tutorials/genomes_proteins)

## External links

- [Protein browser](https://genomes.jbrowse.org/protein-browser/)
- [ClinVar](https://www.ncbi.nlm.nih.gov/clinvar/)
- [AlphaFold DB](https://alphafold.ebi.ac.uk/)
- [jbrowse-plugin-protein3d](https://github.com/GMOD/jbrowse-plugin-protein3d)
- [jbrowse-plugin-msaview](https://github.com/GMOD/jbrowse-plugin-msaview)

## Citations

- Jordan et al. (2015).
  [Identification of cis-suppression of human disease mutations by comparative genomics](https://doi.org/10.1038/nature14497)
- Kondrashov et al. (2002).
  [Dobzhansky-Muller incompatibilities in protein evolution](https://doi.org/10.1073/pnas.232565499)
