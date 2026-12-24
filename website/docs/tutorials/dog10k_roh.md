---
title: Runs of homozygosity in dog breeds (Dog10K)
sidebar_label: Dog10K (runs of homozygosity)
description:
  Call runs of homozygosity with bcftools roh, paint them one row per animal,
  and check the edge of a run against the genotypes
guide_category: Tutorials
tutorial_category: Cohorts and populations
tutorial_subcategory: Dog10K
---

When an animal's parents share a recent ancestor, it can inherit the same
stretch of chromosome from both sides, and every site in it is then homozygous.
The more recent the ancestor, the longer the stretch. We call these runs with
`bcftools roh` on one chromosome of 35 breed dogs, eight village dogs and eight
gray wolves, and check the edge of one against its genotypes.

<Figure caption="Runs of homozygosity on chr38, one row per animal, colored by length and grouped into breed dogs, village dogs and wolves." src="/img/dog10k-roh.png" />

## Prerequisites

- a JBrowse to open them in: [Desktop](/docs/quickstart_desktop) takes a local
  file by path, [Web](/docs/quickstart_web) through **File → Open track...**
- `bcftools`
- htslib (`bgzip`, `tabix`)
- `node`, for the [JBrowse CLI](/docs/cli)

<!-- BEGIN GENERATED TUTORIAL_INSTALL bcftools,htslib,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install bcftools tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge bcftools htslib nodejs
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL bcftools,htslib,node,jbrowse-cli -->

## Download the data

The genotypes are chr38 of 51 animals, cut from the Dog10K consortium's phased
panel ([Meadows et al. 2023](https://doi.org/10.1186/s13059-023-03023-7)). The
samples table gives each animal's ID, a row label and its breed. The eight
village dogs are from China and the eight wolves from Greece.

```bash
wget -c https://jbrowse.org/demos/dog10k/roh/dog10k_roh.chr38.vcf.gz     # 5.8 MB
wget -c https://jbrowse.org/demos/dog10k/roh/dog10k_roh.chr38.vcf.gz.csi # 16 KB
wget -c https://jbrowse.org/demos/dog10k/roh/dog10k_roh_samples.tsv      # 2 KB
```

For your own VCF, write a tab-separated samples table with the same header:

```text
name	label	breed
BOXR000001	Boxer 1	Boxer
BOXR000002	Boxer 2	Boxer
```

## Load the UU_Cfam_GSD_1.0 dog assembly

The panel is on `UU_Cfam_GSD_1.0`, which UCSC calls canFam4. We load it from
UCSC's 2bit, with the alias file that maps the `chr` names to GenBank
accessions:

```json addassembly
{
  "name": "UU_Cfam_GSD_1.0",
  "aliases": ["canFam4"],
  "sequence": {
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/canFam4/bigZips/canFam4.2bit"
    }
  },
  "refNameAliases": {
    "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/canFam4/bigZips/canFam4.chromAlias.txt"
  }
}
```

## Call the runs with bcftools roh

`bcftools roh` walks along each animal's genotypes and marks where heterozygous
sites stop appearing. It weighs each site by its allele frequency, since being
homozygous for a common allele says little:

<!-- from: scripts/build_dog10k_roh.sh -->

```bash
# -G30         read the GT field, allowing for genotype errors (Phred 30); the
#              panel has no genotype likelihoods. Leave it out if yours has PL
# --AF-tag AF  take allele frequencies from INFO/AF, here over the whole panel;
#              if your VCF has no AF, use --AF-file, or --estimate-AF - to
#              count it from your own samples
# -M 1e-8      a constant recombination rate per bp (1 cM/Mb), in place of a map
# -Or          write one line per run, not one per site
bcftools roh -G30 --AF-tag AF -M 1e-8 -Or -o roh.chr38.txt dog10k_roh.chr38.vcf.gz
```

Each `RG` line of the output is one run:

```text
# RG	[2]Sample	[3]Chromosome	[4]Start	[5]End	[6]Length (bp)	[7]Number of markers	[8]Quality (average fwd-bwd phred score)
RG	BOXR000001	chr38	159352	399547	240196	4139	93.2
RG	BOXR000001	chr38	534760	9299499	8764740	131533	98.8
```

The same command takes any multi-sample VCF of a diploid. Give it autosomes
only: an animal with one X (a male mammal) reads as homozygous along all of it.

## Convert the runs to BED

One `awk` turns the `RG` lines into BED, with the row label from the samples
table and the length as extra columns. The `#` header names the columns, so the
track config can refer to them:

<!-- from: scripts/build_dog10k_roh.sh -->

```bash
# roh positions are 1-based, so the BED start is one less
awk -F'\t' -v OFS='\t' '
  BEGIN { print "#chrom", "chromStart", "chromEnd", "sample", "lengthBp", "quality" }
  NR == FNR { label[$1] = $2; next }
  $1 == "RG" { print $3, $4 - 1, $5, label[$2], $6, $8 }
' dog10k_roh_samples.tsv roh.chr38.txt > dog10k_roh.chr38.bed
```

Then sort and index it:

```bash
jbrowse sort-bed dog10k_roh.chr38.bed | bgzip > dog10k_roh.chr38.bed.gz
tabix -C -p bed dog10k_roh.chr38.bed.gz
```

## Paint one row per animal

The multi-row feature display (`LinearMultiRowFeatureDisplay`) draws a row per
`sample`:

- `encoding.color` cuts `lengthBp` at 1 Mb and 5 Mb
- `rows.groups` puts each row in a group by matching its name
- `facet: "group"` stacks the groups as labelled bands

The `uri` is relative to `config.json`, so put the BED and its `.csi` beside it:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "dog10k_roh",
  "name": "Runs of homozygosity, chr38 (bcftools roh)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "BedTabixAdapter",
    "disableGeneHeuristic": true,
    "uri": "dog10k_roh.chr38.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "facet": "group",
      "rows": {
        "field": "sample",
        "groups": [
          {
            "match": "^(Boxer|Collie|Doberman|Golden|Keeshond|Labrador)",
            "group": "Breed dogs"
          },
          { "match": "^Village dog", "group": "Village dogs" },
          { "match": "^Gray wolf", "group": "Gray wolves" }
        ]
      },
      "encoding": {
        "color": {
          "field": "lengthBp",
          "scale": {
            "type": "threshold",
            "domain": [1000000, 5000000],
            "range": ["#c6dbef", "#6baed6", "#084594"],
            "names": ["Under 1 Mb", "1 to 5 Mb", "5 Mb and over"]
          },
          "legend": { "title": "Run length" }
        }
      }
    }
  ]
}
```

Type `chr38` in the location box to see the whole chromosome, as in the figure
at the top of the page.

The long runs are mostly in the breed dogs: 27 of the 35 have one over 1 Mb, and
9 have one over 5 Mb. The village dogs, which breed freely, have only short
runs, from ancestors much further back. Five of the eight wolves have a run over
1 Mb, as animals from a small population can.

Dogs of one breed differ a lot, so one chromosome does not rank the breeds. The
usual summary is the share of all the autosomes in long runs (often written
F_ROH), which takes the same commands on every autosome.

## Check the edge of a run against the genotypes

Collie 3 has the longest run, 15.1 Mb. The VCF loads as a variant track with a
row per animal. `rows.filter` keeps the Collies, and `filter` drops sites where
the minor allele is rare among the 51 animals:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "dog10k_roh_genotypes",
  "name": "Dog10K genotypes, Collies (chr38)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/dog10k/roh/dog10k_roh.chr38.vcf.gz",
    "csi": true,
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/dog10k/roh/dog10k_roh_samples.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "records": { "show": false },
      "rows": { "filter": [{ "field": "breed", "oneOf": ["Collie"] }] },
      "filter": [{ "field": "minorAlleleFrequency", "gte": 0.05 }]
    }
  ]
}
```

Go to `chr38:20,650,000-20,750,000`, the right end of that run. To cut the runs
track down to match, add `"kept": ["Collie 2", "Collie 3", "Collie 4"]` to its
`rows`, through **Advanced → Edit plot...** in the track menu.

<Figure caption="The right end of Collie 3's 15.1 Mb run. Left of 20.70 Mb its alt genotypes are all homozygous (dark); right of it, where the run stops, many are heterozygous (light). Collie 1, in no run here, is heterozygous on both sides." src="/img/dog10k-roh-edge.png" />

A run that is real looks like this one. Scattered light cells inside a run are
genotyping errors, and a run with few sites in it may be a gap in the callset or
a deletion on one copy, where the only allele left reads as homozygous.

## Reproduce it end to end

[`build_dog10k_roh.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dog10k_roh.sh)
runs every step above. It:

- writes the samples table and downloads the chr38 genotypes, or cuts another
  autosome from the full panel
- calls the runs and writes the indexed BED
- prints each animal's total in runs of 1 Mb and over, and its longest run

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_dog10k_roh.sh
bash build_dog10k_roh.sh       # chr38, into ./dog10k_roh_build
bash build_dog10k_roh.sh chr1  # any other autosome
```

## See also

- [](/docs/tutorials/local_ancestry)
- [](/docs/tutorials/dog10k_selection)
- [](/docs/tutorials/analyze_trio)
- [](/docs/user_guides/multirow_feature_track)
- [](/docs/user_guides/multivariant_track)

## Citations

- Meadows et al. (2023).
  [Genome sequencing of 2000 canids by the Dog10K consortium advances the understanding of demography, genome function and architecture](https://doi.org/10.1186/s13059-023-03023-7)
- Narasimhan et al. (2016).
  [BCFtools/RoH: a hidden Markov model approach for detecting autozygosity from next-generation sequencing data](https://doi.org/10.1093/bioinformatics/btw044)
