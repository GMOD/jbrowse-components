---
title: A dog disease variant in its protein and in 1,900 dogs
sidebar_label: Proteins (dog SOD1)
description:
  Open the SOD1 variant behind degenerative myelopathy on its crystal structure
  and in an alignment of other species, then draw a cohort VCF under the gene
  with one row per animal
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
tutorial_subcategory: Variants on protein structures
---

Degenerative myelopathy is a late-onset paralysis of dogs that resembles
amyotrophic lateral sclerosis in people. Most affected dogs have two copies of
one change in _SOD1_, which turns glutamate 40 into lysine (E40K)
([Awano et al. 2009](https://doi.org/10.1073/pnas.0812297106)).

We look at that residue in the protein and in other species, then at which
wolves, village dogs and breed dogs in the Dog10K collection have the change.

<Figure src="/img/protein/sod1_dog10k.png" caption="Dog10K genotypes under SOD1, one row per animal. Some village and breed dogs have E40K, and no wolf or coyote does. The intronic variant is in every group." />

## Prerequisites

- for your own JBrowse, the Protein3d and MsaView plugins from the
  [plugin store](/docs/user_guides/plugin_store); genomes.jbrowse.org already
  loads them
- `bcftools` built with libcurl, and htslib (`tabix`)
- `curl`

<!-- BEGIN GENERATED TUTORIAL_INSTALL bcftools,htslib -->

```bash
# Debian/Ubuntu
sudo apt install bcftools tabix
# or conda, which has every tool above
conda install -c bioconda -c conda-forge bcftools htslib
```

<!-- END GENERATED TUTORIAL_INSTALL bcftools,htslib -->

## The data

Both files come from the Dog10K consortium's public share
([Meadows et al. 2023](https://doi.org/10.1186/s13059-023-03023-7)). You can
skip them: the track below reads hosted copies of what the commands write.

| What it is                                                                          | File                                                                                                                                                            |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The SNV callset, 397 GB on canFam4 (UU_Cfam_GSD_1.0), streamed and never downloaded | [AutoAndXPAR.SNPs.vqsr99.vcf.gz](https://kiddlabshare.med.umich.edu/dog10K/SNP_and_indel_calls_2021-10-17/AutoAndXPAR.SNPs.vqsr99.vcf.gz)                       |
| The sample table, breed and category per animal                                     | [dog10K-alignment-sample-table.2022-02-23-v7.txt](https://kiddlabshare.med.umich.edu/dog10K/sample-information/dog10K-alignment-sample-table.2022-02-23-v7.txt) |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                        | File                                                                                |
| ------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Canine SOD1 E40K, PDB 7WX0                        | [7WX0.cif](https://files.rcsb.org/download/7WX0.cif)                                |
| NCBI's ortholog report, the rows of the alignment | [rest-api/](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/reference-docs/rest-api/) |

</details>

## Open SOD1 on codon 40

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

## Check whether another species has the change

Read down the highlighted column:

- Most mammals have glutamate (`E`), as healthy dogs do.
- Among mammals, horses, the donkey, the nine-banded armadillo and two bats have
  lysine (`K`), the residue that goes with disease in dogs.
- Most fish have proline (`P`), and birds and frogs have aspartate (`D`).

A variant's residue in another species does not show that the variant is
harmless, because the rest of the protein differs too.

## Cut SOD1 out of a large callset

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

## Draw one row per dog, grouped by category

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

That gives the view in the figure at the top of the page.

The intronic variant is in wolves, coyotes and every group of dogs. E40K is in
198 of the 1,920 dogs, village dogs and breed dogs alike, and in none of the
wolves or coyotes. Hovering its record gives 198 of 1,987, which counts the
wolves and coyotes too. Dark blue rows have two copies, the genotype most
affected dogs have.

## See also

- [](/docs/tutorials/protein_variants_sickle_cell)
- [](/docs/tutorials/genomes_proteins)
- [](/docs/user_guides/protein_views)
- [](/docs/tutorials/variant_interpretation)

## External links

- [Dog10K data share](https://kiddlabshare.med.umich.edu/dog10K/)
- [jbrowse-plugin-protein3d](https://github.com/GMOD/jbrowse-plugin-protein3d)
- [jbrowse-plugin-msaview](https://github.com/GMOD/jbrowse-plugin-msaview)

## Citations

- Awano et al. (2009).
  [Genome-wide association analysis reveals a SOD1 mutation in canine degenerative myelopathy that resembles amyotrophic lateral sclerosis](https://doi.org/10.1073/pnas.0812297106)
- Hashimoto et al. (2023).
  [Intrinsic structural vulnerability in the hydrophobic core induces species-specific aggregation of canine SOD1 with degenerative myelopathy-linked E40K mutation](https://doi.org/10.1016/j.jbc.2023.104798)
- Meadows et al. (2023).
  [Genome sequencing of 2000 canids by the Dog10K consortium advances the understanding of demography, genome function and architecture](https://doi.org/10.1186/s13059-023-03023-7)
