---
title:
  'Variants on protein structures part 1: sickle cell from GWAS hit to
  hemoglobin S'
sidebar_label: Proteins (variants pt 1, sickle cell)
description:
  Follow the sickle cell allele of HBB from its GWAS Catalog associations and
  its 1000 Genomes genotypes to the residue it changes in the crystal structure
  of sickle hemoglobin
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
tutorial_subcategory: Variants on protein structures
---

Sickle cell disease comes from one base change in _HBB_, the gene for the β
chain of hemoglobin. Codon 7 changes from GAG to GTG, so glutamate 6 of the
mature protein becomes valine. The variant, rs334, turns up again and again in
genome-wide association studies, and population callsets show who has one copy
and who has two. We put all of that in one JBrowse session beside the residue it
changes, in a crystal structure of sickle hemoglobin. We:

- open _HBB_ on codon 7 from the protein browser with structure 2HBS, pin the
  human row of the alignment, and highlight and label the codon
- add the GWAS Catalog track, then a copy whose filter and labels keep rs334's
  strongest record for each trait
- add the 1000 Genomes VCF as a variant track, one row per genome, and sort the
  rows by genotype at rs334
- color the genome, the alignment and the structure by the alignment's protein
  domains
- paste in an alignment of _HBB_ with its four paralogs from the same locus, and
  read the pocket residue where fetal hemoglobin differs

## Prerequisites

- for your own JBrowse, the protein3d and msaview plugins from the
  [plugin store](/docs/user_guides/plugin_store); genomes.jbrowse.org already
  loads them

## The data

Nothing to download: the protein browser, the plugins and the track configs
below read these files by URL.
[Run the same steps on your own gene](#run-the-same-steps-on-your-own-gene)
covers a gene of your own.

<details>
<summary>The files</summary>

| What it is                                                                                                    | File                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sickle hemoglobin, deoxy form, PDB 2HBS                                                                       | [2HBS.cif](https://files.rcsb.org/download/2HBS.cif)                                                                                                                  |
| The NHGRI-EBI GWAS Catalog, which UCSC distributes as its GWAS Catalog track and the hosted hg38 config loads | [gwas/](https://www.ebi.ac.uk/gwas/)                                                                                                                                  |
| The 1000 Genomes 30x callset for chr11                                                                        | [20220422_3202_phased_SNV_INDEL_SV/](https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/working/20220422_3202_phased_SNV_INDEL_SV/) |
| NCBI's ortholog report, the rows of the alignment                                                             | [rest-api/](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/reference-docs/rest-api/)                                                                                   |

</details>

## Open HBB on the sickle cell codon

The protein browser opens a gene, a structure and an alignment as one linked
session. Open it on _HBB_ residue 7 with structure 2HBS:

- open
  [genomes.jbrowse.org/protein-browser/?gene=HBB&ref=9606&residue=7&structure=2hbs](https://genomes.jbrowse.org/protein-browser/?gene=HBB&ref=9606&residue=7&structure=2hbs)
  and click **Open in JBrowse ↗**
- close the ClinVar and AlphaMissense tracks with the × on each track's label
- type `chr11:5226956-5227046[rev]` into the location box. `[rev]` keeps the
  minus-strand gene reading left to right, the way it opened
- click **Reset Zoom**, the circular arrow at the top right of the structure, to
  fit the hemoglobin tetramer
- pick **Use as reference row** on the `human_query` tip of the alignment's
  tree: the human sequence pins above the alignment, and a residue matching it
  draws as a dot
- drag across codon 7, the `E` of the gene's translation, in the genome view's
  ruler, and pick **Highlight region**
- click the link chip at the top of the new band, pick **Edit label...** and
  type `E6V`. JBrowse writes the label on the band in the genome view, over
  column 7 in the alignment and beside Val6 on the structure
- hover column 7 of the `human_query` row in the alignment

The transcript's numbering counts the initiator methionine, which the mature
protein loses, so the literature's Glu6 is the transcript's residue 7. For the
hovered residue, the protein view's header shows both numbers and both letters,
glutamate in the transcript and valine in the crystal.

<Figure src="/img/protein/hbb_codon_hover.png" caption="The sickle-cell codon in three views: codon 7 on the gene, column 7 of the alignment, and Val6 in 2HBS, the crystal of hemoglobin S." />

## Add the GWAS Catalog at rs334

The hosted hg38 config already has the GWAS Catalog, one record per study and
trait:

- choose **Open track selector** in the genome view's menu, search
  `GWAS Catalog`, and tick it. A variant studied many times draws as a stack
- click a box to open its record. The records at rs334 include malaria,
  hemolytic anemias, glycated hemoglobin (HbA1c) and kidney disease

A second copy of the catalog track shows rs334's strongest record for each of
those traits, the one with the smallest p-value, labeled with its trait,
p-value, first author and year from the file's columns:

```json addtrack loc=chr11:5226956-5227046
{
  "type": "FeatureTrack",
  "trackId": "gwasCatalog_sickle_cell_traits",
  "name": "GWAS Catalog at rs334, one record per trait",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "bedGzLocation": {
      "uri": "https://jbrowse.org/ucsc/hg38/gwasCatalog.bed.gz"
    },
    "index": {
      "indexType": "CSI",
      "location": {
        "uri": "https://jbrowse.org/ucsc/hg38/gwasCatalog.bed.gz.csi"
      }
    }
  },
  "displayDefaults": {
    "filter": [
      "jexl:feature.name == 'rs334'",
      "jexl:feature.trait in ['Malaria', 'Hereditary hemolytic anemias (PheCode 282)', 'Glycated hemoglobin levels', 'Chronic Kidney Disease, Stage III (PheCode 585.33)']",
      "jexl:feature.pValue in ['4E-69', '1E-323', '3E-39', '9E-31']"
    ],
    "labels": {
      "name": "trait",
      "description": "jexl:'p=' + feature.pValue + ', ' + substring(feature.pubDate, 0, 4) + ', ' + feature.author"
    }
  }
}
```

To keep other traits, edit the filter with **Filter by → Edit filters...** in
the track menu.

<Figure src="/img/protein/hbb_gwas_catalog.png" caption="rs334 in the GWAS Catalog: a stack of records, which the filtered copy cuts to the strongest for malaria, hemolytic anemias, glycated hemoglobin and kidney disease." />

## Sort the 1000 Genomes genotypes at rs334

The 1000 Genomes callset is a VCF with a column per genome, which JBrowse draws
as one row per genome. The track reads a slice of its chr11 file around _HBB_,
cut by
[`build_hbb_1000g_slice.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_hbb_1000g_slice.sh).

<!-- from: scripts/build_hbb_1000g_slice.sh -->

```bash
# -r reads only the window over HTTP; -Oz writes bgzipped VCF
bcftools view -r chr11:5220000-5235000 -Oz -o 1kGP_3202.chr11_HBB.vcf.gz \
  https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/working/20220422_3202_phased_SNV_INDEL_SV/1kGP_high_coverage_Illumina.chr11.filtered.SNV_INDEL_SV_phased_panel.vcf.gz
tabix -p vcf 1kGP_3202.chr11_HBB.vcf.gz
```

The callset holds structural variants too, and three large deletions draw as red
bars across the window:

```json addtrack loc=chr11:5226956-5227046
{
  "type": "VariantTrack",
  "trackId": "kgp3202_chr11_snv",
  "name": "1000 Genomes 30x at HBB",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "vcfGzLocation": {
      "uri": "https://jbrowse.org/demos/hbb_1000g/1kGP_3202.chr11_HBB.vcf.gz"
    },
    "index": {
      "location": {
        "uri": "https://jbrowse.org/demos/hbb_1000g/1kGP_3202.chr11_HBB.vcf.gz.tbi"
      }
    }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "displayId": "kgp3202_chr11_snv-LinearVariantDisplay"
    }
  ]
}
```

rs334 is the T>A record under codon 7. Right-click its column and pick **Sort
rows by genotype here**, which gathers the genomes with the allele into one
block. At 3,202 rows the block is a few pixels tall, so in the track menu pick
**Row height → Custom...** and enter `2`.

<Figure src="/img/protein/hbb_1000_genomes.png" caption="1000 Genomes genotypes sorted at rs334. Its 183 carriers sit in one block at the top, all but one heterozygous (light blue). A synonymous variant nearby is in most genomes, and the full-width rows near the bottom carry one of the large deletions." />

## Color all three views by the alignment's domains {#the-domains-across-all-three-views}

The alignment view fills its rows with NCBI's conserved domains and sites. The
genome view and the structure read them from the alignment, so each domain keeps
one color in every view:

- in the alignment view's menu, click **Show domains on the genome**, which adds
  a domain track to the genome view
- in the genome view's menu, untick **Show → Show CDS reading frame colors**,
  whose frame colors would mix with the domain colors
- type `chr11:5226956-5227046[rev] chr11:5226750-5226799[rev]` into the location
  box, which adds the start of exon 2 beside codon 7
- in the protein view's palette menu, pick **Domains from the alignment**
- in the protein view's menu, pick **Assembly → Deposited model (every chain)**,
  which draws both tetramers the crystal holds, then click **Reset Zoom**

In the protein view's header, the **From the alignment** rows list the same
domains and sites.

<Figure src="/img/protein/hbb_domains_three_views.png" caption="HBB's domains and sites keep one color in the domain track, the alignment and 2HBS. Glu6 lies in none of them, and in the crystal Val6 docks into a pocket on the next tetramer." />

The figure's callouts add two details:

- Glu6 sits on the protein's surface, outside the heme-binding and
  tetramer-interface sites that the alignment and the domain track mark[^domain]
- on the structure, valine 6 of the second tetramer's chain H fills a pocket of
  Phe85 and Leu88 on the first tetramer's chain B, numbered like Glu6 on the
  mature chain (transcript residues 86 and 89)

[^domain]:
    The Hb-beta-like domain, NCBI's cd08925, starts at the transcript's residue
    8, one past the sickle residue. In 2HBS, helix A runs from Thr4, so Glu6
    sits inside the globin fold; the bar's start marks where cd08925's model
    begins.

## Compare HBB with its paralogs at the pocket

The genes around _HBB_ on chr11 are its paralogs, switched on in turn through
development: _HBE1_ in the embryo, _HBG2_ and _HBG1_ in the fetus, and _HBD_
beside _HBB_ in the adult. Their chains are all 147 residues and align without
gaps, so this alignment needs no aligner. It lists them in the locus's order:

```text
>HBE1_epsilon
MVHFTAEEKAAVTSLWSKMNVEEAGGEALGRLLVVYPWTQRFFDSFGNLSSPSAILGNPKVKAHGKKVLTSFGD
AIKNMDNLKPAFAKLSELHCDKLHVDPENFKLLGNVMVIILATHFGKEFTPEVQAAWQKLVSAVAIALAHKYH
>HBG2_gamma
MGHFTEEDKATITSLWGKVNVEDAGGETLGRLLVVYPWTQRFFDSFGNLSSASAIMGNPKVKAHGKKVLTSLGD
AIKHLDDLKGTFAQLSELHCDKLHVDPENFKLLGNVLVTVLAIHFGKEFTPEVQASWQKMVTGVASALSSRYH
>HBG1_gamma
MGHFTEEDKATITSLWGKVNVEDAGGETLGRLLVVYPWTQRFFDSFGNLSSASAIMGNPKVKAHGKKVLTSLGD
ATKHLDDLKGTFAQLSELHCDKLHVDPENFKLLGNVLVTVLAIHFGKEFTPEVQASWQKMVTAVASALSSRYH
>HBD_delta
MVHLTPEEKTAVNALWGKVNVDAVGGEALGRLLVVYPWTQRFFESFGDLSSPDAVMGNPKVKAHGKKVLGAFSD
GLAHLDNLKGTFSQLSELHCDKLHVDPENFRLLGNVLVCVLARNFGKEFTPQMQAAYQKVVAGVANALAHKYH
>HBB_beta
MVHLTPEEKSAVTALWGKVNVDEVGGEALGRLLVVYPWTQRFFESFGDLSTPDAVMGNPKVKAHGKKVLGAFSD
GLAHLDNLKGTFATLSELHCDKLHVDPENFRLLGNVLVCVLAHHFGKEFTPPVQAAYQKVVAGVANALAHKYH
```

Open it beside the genome view, linked to _HBB_ like the ortholog alignment:

- right-click the _HBB_ transcript, choose **Launch → MSA view...** and open the
  **Manual upload** tab
- pick **Paste text**, paste the alignment above into **Alignment**, check that
  **MSA row matching the selected transcript** is `HBB_beta`, untick **Open
  beside the genome view** so the alignment opens under it, and press **Submit**
- pick **Use as reference row** on the `HBB_beta` tip
- type `chr11:5226956-5227046[rev] chr11:5226600-5226660[rev]` into the location
  box, which puts codon 88, mature Thr87 between the pocket's Phe85 and Leu88,
  beside codon 7
- highlight codon 88 as you did codon 7 and label it `T87`, then hover it

<Figure src="/img/protein/hbb_paralogs.png" caption="HBB codons 7 and 88 above HBB and its four paralogs, and 2HBS. At column 88 both γ chains and δ carry Gln where β has Thr87, beside the pocket that Val6 of the next tetramer docks into." />

Fetal hemoglobin, two γ chains with two α, joins sickle fibers poorly, and Gln87
is one of the residues responsible
([Nagel et al. 1979](https://doi.org/10.1073/pnas.76.2.670)). The gene therapies
for sickle cell disease and β-thalassemia built on the LentiGlobin vector add a
β-globin carrying T87Q, the γ residue at this position
([Pawliuk et al. 2001](https://doi.org/10.1126/science.1065373)).

## Run the same steps on your own gene

Each step on this page works on any gene the protein browser opens:

- the chips under the search box open other organisms on a residue each, from
  _M. tuberculosis_ _rpoB_ to dog _SOD1_, on genomes.jbrowse.org's GenArk
  assemblies.
  [](/docs/tutorials/genomes_proteins#an-alphafold-model-colored-by-plddt) reads
  a grapevine gene on an AlphaFold model
- **Protein view...** under **Launch** in a gene's right-click menu lets you
  pick the structure, and its **Your file or URL** tab takes a PDB or mmCIF of
  your own, such as a ColabFold or AlphaFold model
- any multi-sample VCF, bgzipped and tabix-indexed, adds the genotype layer as a
  variant track configured like the 1000 Genomes track above, and **Sort rows by
  genotype here** gathers the genomes with whichever variant you right-click.
  [Part 2](/docs/tutorials/protein_variants_dog_myelopathy) slices one gene out
  of a large callset and colors the rows from a sample sheet

## See also

- [](/docs/tutorials/protein_variants_dog_myelopathy)
- [](/docs/tutorials/protein_variants_kras)
- [](/docs/tutorials/genomes_proteins)
- [](/docs/tutorials/tp53_structures)
- [](/docs/tutorials/population_genomics)

## External links

- [Protein browser](https://genomes.jbrowse.org/protein-browser/)
- [NHGRI-EBI GWAS Catalog](https://www.ebi.ac.uk/gwas/)
- [1000 Genomes 30x data collection](https://www.internationalgenome.org/data-portal/data-collection/30x-grch38)
- [jbrowse-plugin-protein3d](https://github.com/GMOD/jbrowse-plugin-protein3d)
- [jbrowse-plugin-msaview](https://github.com/GMOD/jbrowse-plugin-msaview)

## Citations

- Harrington et al. (1997).
  [The high resolution crystal structure of deoxyhemoglobin S](https://doi.org/10.1006/jmbi.1997.1279)
- Byrska-Bishop et al. (2022).
  [High-coverage whole-genome sequencing of the expanded 1000 Genomes Project cohort including 602 trios](https://doi.org/10.1016/j.cell.2022.08.004)
- Nagel et al. (1979).
  [Structural bases of the inhibitory effects of hemoglobin F and hemoglobin A2 on the polymerization of hemoglobin S](https://doi.org/10.1073/pnas.76.2.670)
- Pawliuk et al. (2001).
  [Correction of sickle cell disease in transgenic mouse models by gene therapy](https://doi.org/10.1126/science.1065373)
- Sollis et al. (2023).
  [The NHGRI-EBI GWAS Catalog: knowledgebase and deposition resource](https://doi.org/10.1093/nar/gkac1010)
