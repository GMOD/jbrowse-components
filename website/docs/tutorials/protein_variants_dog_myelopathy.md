---
title: 'Variants on protein structures part 2: degenerative myelopathy in dogs'
sidebar_label: Proteins (variants pt 2, dog SOD1)
description:
  Open dog SOD1 on codon 40 beside a crystal structure of the E40K protein that
  causes degenerative myelopathy, then draw the Dog10K callset's genotypes under
  the gene, one row per animal
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
tutorial_subcategory: Variants on protein structures
---

Degenerative myelopathy is a late-onset paralysis of dogs that resembles
amyotrophic lateral sclerosis in people. A genome-wide association study found
the risk allele in _SOD1_: c.118G>A changes glutamate 40 of superoxide dismutase
to lysine (E40K), and most affected dogs are homozygous for it
([Awano et al. 2009](https://doi.org/10.1073/pnas.0812297106)). We put the codon
beside a crystal structure of the E40K protein itself, then read the allele
across the Dog10K collection. We:

- launch structure 7WX0 and an ortholog alignment from the _SOD1_ gene's
  right-click menu on the canFam4 dog assembly, with **Launch → Protein
  view...** and **Launch → MSA view...**
- slice _SOD1_ out of the Dog10K SNV callset with `bcftools`, and write a sample
  sheet of each animal's category
- add the slice as a variant track, one row per animal, with the rows banded and
  colored by category
- open 7WX0 on the E40K record from a session spec, with the protein view's
  `variant` key labeling the change on the gene and the structure

## Prerequisites

- for your own JBrowse, the protein3d and msaview plugins from the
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

The callset and the sample table come from the Dog10K consortium's public share
([Meadows et al. 2023](https://doi.org/10.1186/s13059-023-03023-7)). You don't
need these files to follow the page: the track reads hosted copies of what the
commands below write. The slicing command streams the callset over HTTP, so a
tabix-indexed VCF of your own slices the same way.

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

## Open SOD1 on codon 40 with the E40K structure

[Part 1](/docs/tutorials/protein_variants_sickle_cell) opened its gene from the
protein browser, which opens dog genes on a Labrador assembly. Dog10K is called
against canFam4, so here we launch the same three views from the gene's
right-click menu on canFam4. Codon 40 of NM_001003035.1 sits in _SOD1_'s second
coding exon, at chr31:27,123,057-27,123,059. Open the
[canFam4 hub on genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/canFam4/)
and:

- type `chr31:27123013-27123103` into the location box
- in the track selector, tick **NCBI RefSeq - RefSeq Curated**
- right-click the _SOD1_ transcript and choose **Launch → Protein view...**. On
  the **PDB search** tab pick 7WX0, then choose **Open side by side** from the
  arrow beside **Launch**
- right-click the transcript again and choose **Launch → MSA view...**, which
  opens on its **Orthologs** tab; press **Submit**
- click **Reset Zoom**, the circular arrow at the top right of the structure, to
  fit the whole structure
- hover column 40 of the `dog_query` row in the alignment

JBrowse lights the codon on the gene, the column in the alignment and the
residue on the structure, and the protein view's header shows both letters:
glutamate in the dog genome, lysine in the crystal.

<Figure src="/img/protein/sod1_codon_hover.png" caption="Hovering column 40 lights codon 40, GAA for glutamate in the dog genome, and the lysine at that position in 7WX0, the E40K protein." />

## Add the Dog10K genotypes under SOD1

`bcftools` reads _SOD1_ out of the tabix-indexed Dog10K callset over HTTP and
writes a small VCF of its genotypes. Set `SNVS` to your own callset's path or
URL to slice it the same way:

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

JBrowse reads a sample sheet as a TSV whose first column, `name`, matches the
VCF's sample names, with any further columns as metadata the rows can be colored
by. An awk command writes that sheet from the table, with wolves first, then
coyotes, village dogs, mixed and other dogs, and breed dogs, sorted by breed
within each:

```bash
awk -F'\t' 'BEGIN { OFS = "\t"
    n = split("Wolf Coyote Village_Dogs Mixed/Other Breed_Dogs", o, " ")
    for (i = 1; i <= n; i++) rank[o[i]] = i }
  NR > 1 { print rank[$3], $1, $3, $2 }' sample-table.txt \
  | sort -t$'\t' -k1,1n -k4,4 -k2,2 | cut -f2- \
  | (printf 'name\tcategory\tbreed\n'; cat) > samples.tsv
```

The track reads hosted copies of the slice and the sheet; for your own, point
`vcfGzLocation` and `samplesTsvLocation` at the files the commands wrote.
`rows.color` is the sheet column that sets each row's color, and `facet` bands
the rows by it, in the order `sort` lists. A band tall enough for its name is
labeled; the 4 coyotes and 18 mixed dogs are a sliver each:

```json addtrack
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

Type `chr31:27122805-27122834 chr31:27123013-27123103` into the location box,
which puts an intronic SNV beside codon 40.

<Figure src="/img/protein/sod1_dog10k.png" caption="Dog10K genotypes under SOD1, one row per canid, banded by category. No wolf or coyote carries E40K, which 198 of the 1,920 dogs do, while the intronic SNV runs through every band." />

## Open the structure on the E40K record

The first section's views open again from a session spec, which a link or a
script can repeat. A VCF record names its change on the genome's forward strand,
the spelling the protein view's `variant` key takes. E40K's record in the slice
reads `chr31 27123057 . G A`, so a session spec opens 7WX0 on it. Swap the gene,
the PDB id and the record for your own:

```json live config=https://jbrowse.org/ucsc/canFam4/config.json
{
  "views": [
    {
      "type": "ProteinView",
      "gene": "SOD1",
      "pdbId": "7WX0",
      "variant": "chr31:27123057 G>A",
      "sideBySide": false,
      "connectedView": { "loc": "chr31:27123013-27123103" }
    }
  ]
}
```

Open it from the link under the spec. JBrowse finds the _SOD1_ transcript named
in `gene` through the hub's search index and opens the genome view on codon 40,
the region in `connectedView.loc`. It then translates the record on that
transcript, labels the base with the protein change and frames residue 40 on the
structure.

<Figure src="/img/protein/sod1_e40k_variant.png" caption="SOD1 opened on the E40K record: the band on codon 40 carries the change's label, and 7WX0 marks lysine 40 in both chains of its dimer." />

## See also

- [](/docs/tutorials/protein_variants_sickle_cell)
- [](/docs/tutorials/dog10k_lof)
- [](/docs/tutorials/genomes_proteins)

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
