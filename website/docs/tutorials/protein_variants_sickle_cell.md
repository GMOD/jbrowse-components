---
title: 'Sickle cell disease: from one codon to hemoglobin S'
sidebar_label: Proteins (sickle cell HBB)
description:
  Follow the sickle cell variant from its codon in HBB to the residue it changes
  in the crystal of sickle hemoglobin, and to the people who have it in the 1000
  Genomes callset
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
tutorial_subcategory: Variants on protein structures
---

Sickle cell disease comes from one base change in _HBB_, the gene for the β
chain of hemoglobin, which turns a surface glutamate into a valine. Once the
hemoglobin gives up its oxygen, that valine sticks to the next molecule, and the
molecules line up into fibers that bend red blood cells.

We open the codon beside the crystal, then see which of 3,202 sequenced people
have the change.

<Figure src="/img/protein/hbb_e6v.png" caption="The sickle codon above wild-type and sickle hemoglobin. Val6 (magenta) sits in a pocket of the next molecule (teal); wild-type Glu6 has no partner." />

## Prerequisites

- A web browser. For your own JBrowse, install the Protein3d and MsaView plugins
  from the [plugin store](/docs/user_guides/plugin_store); genomes.jbrowse.org
  already loads them.

## The data

For a gene and callset of your own, see
[Run the same steps on your own gene](#run-the-same-steps-on-your-own-gene).

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                        | File                                                                                                                                                                  |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sickle hemoglobin, deoxy form, PDB 2HBS           | [2HBS.cif](https://files.rcsb.org/download/2HBS.cif)                                                                                                                  |
| Wild-type deoxyhemoglobin, PDB 2HHB               | [2HHB.cif](https://files.rcsb.org/download/2HHB.cif)                                                                                                                  |
| The 1000 Genomes 30x callset for chr11            | [20220422_3202_phased_SNV_INDEL_SV/](https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/working/20220422_3202_phased_SNV_INDEL_SV/) |
| NCBI's ortholog report, the rows of the alignment | [rest-api/](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/reference-docs/rest-api/)                                                                                   |

</details>

## Open HBB on the sickle codon

The protein browser opens a gene, a structure and an alignment of related
proteins as linked views.

1. Open
   [_HBB_ residue 7 with structure 2HBS](https://genomes.jbrowse.org/protein-browser/?gene=HBB&ref=9606&residue=7&structure=2hbs)
   and click **Open in JBrowse ↗**.
2. Close the ClinVar and AlphaMissense tracks with the × on each track's label.
3. Type `chr11:5226956-5227046[rev]` into the location box. `[rev]` reads the
   minus-strand gene left to right.
4. Click **Reset Zoom**, the circular arrow at the top right of the structure.
5. Click `human_query` in the alignment's tree and pick **Use as reference
   row**. A residue matching human now draws as a dot.
6. Drag across codon 7, an `E`, in the genome view's ruler and pick **Highlight
   region**.
7. Click the link chip at the top of the band, pick **Edit label...** and type
   `E6V`.

Codon 7 is the literature's Glu6: the transcript counts the first methionine,
which the finished protein loses.

The highlight appears in all three views. Hover the codon, and the protein
view's header shows E in the transcript and V in the crystal.

<Figure src="/img/protein/hbb_codon_hover.png" caption="The sickle codon in three views: codon 7 on the gene, column 7 of the alignment, and Val6 in the crystal of hemoglobin S." />

## Find the pocket valine 6 fills

The crystal holds two hemoglobin molecules. Their contact shows how sickle
fibers form.

1. In the protein view's menu, pick **Assembly → Deposited model (every
   chain)**, then click **Reset Zoom**.
2. Every β chain has a valine 6. Find the one where the two molecules touch:
   valine 6 of chain H, in a pocket between Phe85 and Leu88 of chain B (panel C
   of the first figure). Hover a residue, and the view's header names its chain.

Glutamate is charged and does not fit the pocket, so wild-type hemoglobin stays
apart.

## See who has the variant

The 1000 Genomes callset is a VCF with a column per person, which JBrowse draws
as a row per person. We cut a slice around _HBB_ and host it, so you can skip
this command:

<!-- from: scripts/build_hbb_1000g_slice.sh -->

```bash
# -r reads only the window over HTTP; -Oz writes bgzipped VCF
bcftools view -r chr11:5220000-5235000 -Oz -o 1kGP_3202.chr11_HBB.vcf.gz \
  https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/working/20220422_3202_phased_SNV_INDEL_SV/1kGP_high_coverage_Illumina.chr11.filtered.SNV_INDEL_SV_phased_panel.vcf.gz
tabix -p vcf 1kGP_3202.chr11_HBB.vcf.gz
```

Close the structure and the alignment, choose **File → Open track... → Add track
from pasted JSON**, paste this and press **Submit**:

```json addtrack loc=chr11:5226956-5227046[rev]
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

The sickle variant is the T>A record at `chr11:5,227,002`, under codon 7.

1. In the genome view's menu, turn off **Highlights → Show highlights in all
   views**, since the band tints the genotypes.
2. Right-click the variant's record, above the genotypes, and pick **Sort rows
   by genotype here**. The people who have it move to the top.
3. In the track menu, pick **Row height → Custom...** and enter `2`. With all
   3,202 rows fitted to the track, the sorted block is a few pixels tall.

<Figure src="/img/protein/hbb_1000_genomes.png" caption="1000 Genomes genotypes sorted at the sickle variant, one row per person. Light blue is one copy, dark blue two." />

<Tour name="protein_variants/sort_by_sickle_genotype" caption="Sort the genomes at the sickle variant in JBrowse, with each menu pointed out." />

Nearly everyone with the allele has one copy. The red bars above the genotypes
are large deletions in the same callset.

## Run the same steps on your own gene

- The protein browser opens any gene of a species genomes.jbrowse.org hosts with
  NCBI annotation: [](/docs/tutorials/genomes_proteins).
- **Protein view...** under **Launch** in a gene's right-click menu takes a PDB
  or mmCIF file of your own on its **Your file or URL** tab.
- Any multi-sample VCF, bgzipped and tabix-indexed, loads like the 1000 Genomes
  track. [](/docs/tutorials/protein_variants_dog_myelopathy) also groups the
  rows by a sample sheet.

## See also

- [](/docs/tutorials/genomes_proteins)
- [](/docs/tutorials/protein_variants_dog_myelopathy)
- [](/docs/user_guides/protein_views)
- [](/docs/tutorials/population_genomics)

## External links

- [Protein browser](https://genomes.jbrowse.org/protein-browser/)
- [1000 Genomes 30x data collection](https://www.internationalgenome.org/data-portal/data-collection/30x-grch38)

## Citations

- Harrington et al. (1997).
  [The high resolution crystal structure of deoxyhemoglobin S](https://doi.org/10.1006/jmbi.1997.1253)
- Byrska-Bishop et al. (2022).
  [High-coverage whole-genome sequencing of the expanded 1000 Genomes Project cohort including 602 trios](https://doi.org/10.1016/j.cell.2022.08.004)
