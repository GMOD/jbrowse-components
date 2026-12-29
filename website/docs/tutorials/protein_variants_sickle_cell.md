---
title: 'Sickle cell disease: from one codon to hemoglobin S'
sidebar_label: Proteins (sickle cell, dog SOD1)
search_tags: degenerative myelopathy
description:
  Follow the sickle cell variant from its codon in HBB to the residue it changes
  in the crystal of sickle hemoglobin and the people who have it in the 1000
  Genomes callset, then do the same for a dog variant with the animals grouped
  by a sample sheet
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
tutorial_subcategory: Variants on protein structures
---

Sickle cell disease comes from one base change in _HBB_, the gene for the β
chain of hemoglobin, which turns a surface glutamate into a valine. Once the
hemoglobin gives up its oxygen, that valine sticks to the next molecule, and the
molecules line up into fibers that bend red blood cells.

We open the codon beside the crystal, then see which of 3,202 sequenced people
have the change. A disease variant in dogs then takes the same steps, with its
genotypes grouped into wolves, village dogs and breeds.

<Figure src="/img/protein/hbb_e6v.png" caption="The sickle codon above wild-type and sickle hemoglobin. Val6 (magenta) sits in a pocket of the next molecule (teal); wild-type Glu6 has no partner." />

## Prerequisites

- A web browser. For your own JBrowse, install the Protein3d and MsaView plugins
  from the [plugin store](/docs/user_guides/plugin_store); genomes.jbrowse.org
  already loads them.
- To cut a gene out of a callset of your own: `bcftools` built with libcurl,
  htslib (`tabix`) and `curl`. The tracks below read hosted copies.

<!-- BEGIN GENERATED TUTORIAL_INSTALL bcftools,htslib -->

```bash
# Debian/Ubuntu
sudo apt install bcftools tabix
# or conda, which has every tool above
conda install -c bioconda -c conda-forge bcftools htslib
```

<!-- END GENERATED TUTORIAL_INSTALL bcftools,htslib -->

## The data

For a gene and callset of your own, see
[Run the same steps on your own gene](#run-the-same-steps-on-your-own-gene).

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                  | File                                                                                                                                                                  |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sickle hemoglobin, deoxy form, PDB 2HBS                     | [2HBS.cif](https://files.rcsb.org/download/2HBS.cif)                                                                                                                  |
| Wild-type deoxyhemoglobin, PDB 2HHB                         | [2HHB.cif](https://files.rcsb.org/download/2HHB.cif)                                                                                                                  |
| The 1000 Genomes 30x callset for chr11                      | [20220422_3202_phased_SNV_INDEL_SV/](https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/working/20220422_3202_phased_SNV_INDEL_SV/) |
| NCBI's ortholog report, the rows of the alignment           | [rest-api/](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/reference-docs/rest-api/)                                                                                   |
| Canine SOD1 E40K, PDB 7WX0                                  | [7WX0.cif](https://files.rcsb.org/download/7WX0.cif)                                                                                                                  |
| The Dog10K SNV callset, 397 GB on canFam4 (UU_Cfam_GSD_1.0) | [AutoAndXPAR.SNPs.vqsr99.vcf.gz](https://kiddlabshare.med.umich.edu/dog10K/SNP_and_indel_calls_2021-10-17/AutoAndXPAR.SNPs.vqsr99.vcf.gz)                             |
| The Dog10K sample table, breed and category per animal      | [dog10K-alignment-sample-table.2022-02-23-v7.txt](https://kiddlabshare.med.umich.edu/dog10K/sample-information/dog10K-alignment-sample-table.2022-02-23-v7.txt)       |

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

## Follow a dog variant, with the animals in groups {#dog}

Degenerative myelopathy is a late-onset paralysis of dogs that resembles
amyotrophic lateral sclerosis in people. Most affected dogs have two copies of
one change in _SOD1_, which turns glutamate 40 into lysine (E40K)
([Awano et al. 2009](https://doi.org/10.1073/pnas.0812297106)). The Dog10K
collection has genotypes for about two thousand dogs, wolves and coyotes
([Meadows et al. 2023](https://doi.org/10.1186/s13059-023-03023-7)).

### Open SOD1 on codon 40

Dog10K is called against the canFam4 genome.

1. On the [canFam4 page](https://genomes.jbrowse.org/ucsc/canFam4/) of
   genomes.jbrowse.org, click **JBrowse**. It opens with the RefSeq genes on.
2. Type `chr31:27123013-27123103` into the location box.
3. Right-click the _SOD1_ transcript and choose **Launch → Protein view...**.
   7WX0, a crystal of the E40K protein
   ([Hashimoto et al. 2023](https://doi.org/10.1016/j.jbc.2023.104798)), is
   already checked. Press **Launch**.
4. Right-click the transcript again and choose **Launch → MSA view...**. The
   **Query species** already reads `Canis lupus familiaris`.
5. Untick **Open beside the genome view**, so the alignment opens under the
   gene, and press **Submit**.
6. Close the track selector to make room for the gene's amino acid letters.
7. Drag along the scale bar over codon 40, the `E` at
   `chr31:27,123,057-27,123,059`, and pick **Highlight region**.
8. Drag the shaded box in the strip above the alignment to the right until the
   highlighted column is in view.

Hover the codon, and the protein view's header shows both letters: glutamate in
the dog genome, lysine in the crystal.

<Figure src="/img/protein/sod1_codon_hover.png" caption="Codon 40 on the gene, its column across species, and lysine 40 in the crystal of the E40K protein." />

### Check whether another species has the change

Read down the highlighted column:

- Most mammals have glutamate (`E`), as healthy dogs do.
- Among mammals, horses, the donkey, the nine-banded armadillo and two bats have
  lysine (`K`), the residue that goes with disease in dogs.
- Most fish have proline (`P`), and birds and frogs have aspartate (`D`).

A variant's residue in another species does not show that the variant is
harmless, because the rest of the protein differs too.

### Cut the gene and a sample sheet out of the callset

`bcftools` reads _SOD1_ out of the callset over HTTP and writes a small VCF of
its genotypes.

For your own tabix-indexed VCF, set `SNVS` to its path or URL and `-r` to your
region, with the chromosome named as the VCF names it (`31` or `chr31`). A name
the VCF lacks gives an empty file and no error:

```bash
SNVS=https://kiddlabshare.med.umich.edu/dog10K/SNP_and_indel_calls_2021-10-17/AutoAndXPAR.SNPs.vqsr99.vcf.gz
# -x INFO,^FORMAT/GT: drop every INFO field and every FORMAT field but GT
bcftools annotate -r chr31:27118000-27128000 -x INFO,^FORMAT/GT \
  -Oz -o dog10k_sod1.vcf.gz "$SNVS"
tabix -p vcf dog10k_sod1.vcf.gz
```

The sample table lists each animal's category:

```bash
curl -o sample-table.txt https://kiddlabshare.med.umich.edu/dog10K/sample-information/dog10K-alignment-sample-table.2022-02-23-v7.txt
```

JBrowse reads a sample sheet as a TSV. Its first column, `name`, matches the
VCF's sample names, and any other column can color or group the rows. This
command writes the sheet, ordered by category and then breed:

```bash
awk -F'\t' 'BEGIN { OFS = "\t"
    n = split("Wolf Coyote Village_Dogs Mixed/Other Breed_Dogs", o, " ")
    for (i = 1; i <= n; i++) rank[o[i]] = i }
  NR > 1 { print rank[$3], $1, $3, $2 }' sample-table.txt \
  | sort -t$'\t' -k1,1n -k4,4 -k2,2 | cut -f2- \
  | (printf 'name\tcategory\tbreed\n'; cat) > samples.tsv
```

### Draw one row per animal, grouped by category

Close the structure and the alignment, choose **File → Open track... → Add track
from pasted JSON**, paste this and press **Submit**:

```json addtrack loc=chr31:27,117,000-27,128,000
{
  "type": "VariantTrack",
  "trackId": "dog10k_sod1",
  "name": "Dog10K SNVs at SOD1",
  "assemblyNames": ["canFam4"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "vcfGzLocation": {
      "uri": "https://jbrowse.org/demos/dog10k_sod1/dog10k_sod1.vcf.gz"
    },
    "index": {
      "location": {
        "uri": "https://jbrowse.org/demos/dog10k_sod1/dog10k_sod1.vcf.gz.tbi"
      }
    },
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/dog10k_sod1/dog10k_samples.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "displayId": "dog10k_sod1-LinearVariantDisplay",
      "rows": { "color": "category" },
      "facet": {
        "field": "category",
        "sort": ["Wolf", "Coyote", "Village_Dogs", "Mixed/Other", "Breed_Dogs"]
      }
    }
  ]
}
```

- `rows.color` names the sheet column that colors the rows.
- `facet` groups the rows by that column, in the order `sort` lists.
- For your own files, change `vcfGzLocation`, `index` and `samplesTsvLocation`.

Then put codon 40 in view:

1. Type `chr31:27122805-27122834 chr31:27123013-27123103` into the location box,
   which puts an intronic variant beside codon 40.
2. In the view's menu, turn off **Highlights → Show highlights in all views**,
   since the band tints the genotypes.

<Figure src="/img/protein/sod1_dog10k.png" caption="Dog10K genotypes under SOD1, one row per animal. Some village and breed dogs have E40K, and no wolf or coyote does. The intronic variant is in every group." />

The intronic variant is in wolves, coyotes and every group of dogs. E40K is in
198 of the 1,920 dogs, village dogs and breed dogs alike, and in none of the
wolves or coyotes. Hovering its record gives 198 of 1,987, which counts the
wolves and coyotes too. Dark blue rows have two copies, the genotype most
affected dogs have.

## Run the same steps on your own gene

- The protein browser opens any gene of a species genomes.jbrowse.org hosts with
  NCBI annotation: [](/docs/tutorials/genomes_proteins).
- **Protein view...** under **Launch** in a gene's right-click menu takes a PDB
  or mmCIF file of your own on its **Your file or URL** tab.
- Any multi-sample VCF, bgzipped and tabix-indexed, loads like the 1000 Genomes
  track, and a [sample sheet](#dog) groups its rows.

## See also

- [](/docs/tutorials/genomes_proteins)
- [](/docs/user_guides/protein_views)
- [](/docs/tutorials/population_genomics)

## External links

- [Protein browser](https://genomes.jbrowse.org/protein-browser/)
- [Dog10K data share](https://kiddlabshare.med.umich.edu/dog10K/)
- [1000 Genomes 30x data collection](https://www.internationalgenome.org/data-portal/data-collection/30x-grch38)

## Citations

- Harrington et al. (1997).
  [The high resolution crystal structure of deoxyhemoglobin S](https://doi.org/10.1006/jmbi.1997.1253)
- Byrska-Bishop et al. (2022).
  [High-coverage whole-genome sequencing of the expanded 1000 Genomes Project cohort including 602 trios](https://doi.org/10.1016/j.cell.2022.08.004)
- Awano et al. (2009).
  [Genome-wide association analysis reveals a SOD1 mutation in canine degenerative myelopathy that resembles amyotrophic lateral sclerosis](https://doi.org/10.1073/pnas.0812297106)
- Hashimoto et al. (2023).
  [Intrinsic structural vulnerability in the hydrophobic core induces species-specific aggregation of canine SOD1 with degenerative myelopathy-linked E40K mutation](https://doi.org/10.1016/j.jbc.2023.104798)
- Meadows et al. (2023).
  [Genome sequencing of 2000 canids by the Dog10K consortium advances the understanding of demography, genome function and architecture](https://doi.org/10.1186/s13059-023-03023-7)
