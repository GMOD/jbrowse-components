---
title: Local ancestry of wolfdog breeds (Dog10K)
sidebar_label: Dog10K (local ancestry)
description:
  Paint wolf-derived haplotype blocks in wolfdog breeds, against other breeds
  and held-out wolves, from the Dog10K phased panel
guide_category: Tutorials
tutorial_category: Cohorts and populations
tutorial_subcategory: Dog10K
---

Wolfdog breeds were founded by crossing dogs with wolves, so some stretches of a
wolfdog's genome come from a wolf and the rest from dogs. Comparing each stretch
with a panel of wolves and a panel of breed dogs tells which. We paint chr1 of
two wolfdog breeds this way with [FLARE](https://github.com/browning-lab/flare),
beside other breeds and wolves kept out of the panels.

<Figure caption="Ancestry along chr1, two rows per animal, one for each copy of the chromosome. Wolf is orange and dog is blue." src="/img/dog10k-wolfdog-ancestry.png" />

## Prerequisites

- the `UU_Cfam_GSD_1.0` dog assembly (UCSC's canFam4), loaded below. The
  [canFam4 hub on genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/canFam4/)
  is a config that loads it with its gene and repeat tracks, and the
  [assemblies guide](/docs/config_guides/assemblies) builds one by hand.
- Java 11+, for FLARE
- `bcftools` built with libcurl
- `curl`
- `python3`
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

The painted BED is a local file, so [JBrowse Desktop](/docs/quickstart_desktop)
opens it by path, while JBrowse Web needs it served.

## The data

The Dog10K consortium's public phased reference panel
([Meadows et al. 2023](https://doi.org/10.1186/s13059-023-03023-7)), plus a
canFam4 genetic map published separately.

The tracks below read local files that the
[build script](#reproduce-it-end-to-end) writes from these, fetching each
itself, so run it first, or follow
[Paint each haplotype's ancestry with FLARE](#paint-each-haplotypes-ancestry-with-flare)
on a phased VCF, reference panels and genetic map of your own.

| What it is                                                                                                                            | File                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The phased reference panel of canids FLARE runs against                                                                               | [AutoAndXPAR.Dog10K.phased.bcf](https://kiddlabshare.med.umich.edu/dog10K/phased-imputation-panel/AutoAndXPAR.Dog10K.phased.bcf)                                |
| The sample table, breed and category labels the panels and targets are derived from                                                   | [dog10K-alignment-sample-table.2022-02-23-v7.txt](https://kiddlabshare.med.umich.edu/dog10K/sample-information/dog10K-alignment-sample-table.2022-02-23-v7.txt) |
| The Campbell pedigree map, transitioned onto the assembly of this panel ([Wang et al. 2025](https://doi.org/10.5281/zenodo.17095604)) | [campbell_sex_average_canFam4.tar.gz](https://zenodo.org/records/17095604/files/campbell_sex_average_canFam4.tar.gz?download=1)                                 |

## Load the UU_Cfam_GSD_1.0 dog assembly

`UU_Cfam_GSD_1.0` is the Dog10K reference that UCSC calls canFam4. We load it
from UCSC's 2bit, with the alias file that maps the `chr` names to GenBank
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

## Paint each haplotype's ancestry with FLARE

Every file between the phased panel and the painted track is text, VCF or BED:

<Figure caption="Three published inputs, the sample table, the phased panel and the genetic map, become the files FLARE reads, and its output becomes one BED row per haplotype." src="/img/wolfdog_ancestry_pipeline.png" />

### Choose the targets and the reference panels

Local ancestry labels each stretch of a chromosome with the reference panel (a
labelled set of animals) it most resembles. The
[Dog10K consortium](https://www.dog10kgenomes.org/)'s panel includes both
wolfdog breeds, gray wolves and many breed dogs. As targets, FLARE paints one
dog from each breed with enough sequenced animals, to catch a wolf cross in any
breed, plus:

- **The two wolfdog breeds**: the Saarloos Wolfdog and the Czechoslovakian
  Wolfdog are 20th-century crosses between German Shepherd Dogs and captive gray
  wolves, bred back to dogs afterwards. Each should have wolf-derived haplotype
  blocks on a dog background, and a German Shepherd essentially none.
- **The Shiloh Shepherd**, from the Dog10K paper's discussion of wolf-like dogs,
  shares more of its doubleton (F2) sites, those present on only two
  chromosomes, with wolves than any other breed dog in the collection.
- **The Tamaskan**, from the same discussion, is a wolf-lookalike bred from
  ordinary sled and herding dogs.
- **European wolves**, held out of the wolf panel.

FLARE compares each target animal against a wolf panel and a dog panel. The
build script derives both lists from the sample table's breed and category per
animal: European gray wolves for the wolf panel, and one dog from every breed
for the dog panel, minus the targets and both wolfdog breeds. The dog panel has
to include the breed of each target, or the ordinary haplotypes of that target
have no close match there. The Shiloh Shepherd and the Tamaskan are the only
sequenced dogs of their breeds, so they have no stand-in, and wolf painted in
them is less certain. The Shiloh's blocks are as long as a wolfdog's, and this
run cannot say whether they are wolf ancestry or a gap in the panel.

Each animal is painted against panels that exclude it:

- the script removes the held-out gray wolves from the wolf panel, since a
  target matched against itself is painted solid
- every other breed dog comes out of the dog panel while another dog of its
  breed stays in, so a Chow Chow is painted against a different Chow Chow

Write the three lists as text files with one sample per line: `wolves.txt`,
`dogs.txt` and `targets.txt`. The build script writes the Dog10K ones into
`dog10k_wolfdog_build/`. Two more files are made from them, `refpanel.txt` for
FLARE and `all.txt` for the download:

<!-- from: scripts/build_dog10k_wolfdog_ancestry.sh -->

```bash
awk '{print $1"\tWolf"}' wolves.txt > refpanel.txt
awk '{print $1"\tDog"}' dogs.txt >> refpanel.txt
cat wolves.txt dogs.txt targets.txt | sort -u > all.txt
```

`refpanel.txt` gives the panel of each reference animal:

```text
CLUPGR000001	Wolf
CLUPGR000002	Wolf
AFFN000001	Dog
AFGH000001	Dog
```

### Slice one chromosome out of the phased BCF

The panel is a single large BCF, which `bcftools` reads over HTTP by range
request. The script splits the chromosome subset into `chr1.ref.vcf.gz` (the two
panels) and `chr1.gt.vcf.gz` (the targets).

<!-- from: scripts/build_dog10k_wolfdog_ancestry.sh -->

```bash
PANEL=https://kiddlabshare.med.umich.edu/dog10K/phased-imputation-panel/AutoAndXPAR.Dog10K.phased.bcf
# -r fetches one chromosome of the 6 GB file by range request
# the two later views re-slice that local subset
bcftools view -r chr1 -S all.txt --force-samples -Oz -o chr1.subset.vcf.gz "$PANEL"
bcftools view -S <(cat wolves.txt dogs.txt) --force-samples \
  -Oz -o chr1.ref.vcf.gz chr1.subset.vcf.gz
bcftools view -S targets.txt --force-samples -Oz -o chr1.gt.vcf.gz chr1.subset.vcf.gz
```

### Reshape the Campbell genetic map for FLARE

Download and unpack the map, one file per chromosome:

```bash
curl -fL -o campbell_sex_average_canFam4.tar.gz \
  "https://zenodo.org/records/17095604/files/campbell_sex_average_canFam4.tar.gz?download=1"
tar xzf campbell_sex_average_canFam4.tar.gz
```

FLARE requires a genetic map in four PLINK columns: chromosome, marker ID,
genetic position in cM and base-pair position. The build script reshapes the
Campbell pedigree map's `POS`/`rate`/`Map(cM)` columns into them with one `awk`,
naming the chromosome as the VCF does:

<!-- from: scripts/build_dog10k_wolfdog_ancestry.sh -->

```bash
# skip the header and keep numeric rows: chromosome, marker (.), cM, base pair
awk -v c=chr1 'NR>1 && $1 ~ /^[0-9]+$/ {printf "%s\t.\t%s\t%s\n", c, $3, $1}' \
  campbell_sex_average_canFam4/campbell_sex_average_canFam4_chr1_map.txt > chr1.map
```

With no map for your organism, write one at a constant rate per megabase from
the assembly's `chrom.sizes`; segment edges are then approximate.

### Run FLARE

FLARE is one file:

```bash
curl -fO https://faculty.washington.edu/browning/flare.jar
```

FLARE takes the two panel VCFs, the `ref-panel` file and the map, and writes
`wolfdog_chr1.anc.vcf.gz` plus a summary:

<!-- from: scripts/build_dog10k_wolfdog_ancestry.sh -->

```bash
# FLARE draws random samples while it infers, so two runs of the same input
# give slightly different block boundaries unless the seed is pinned.
#   seed=42    any fixed number, so a re-run reproduces this painting exactly
#   -Xmx12g    the Java memory ceiling; raise it for more targets or a longer
#              chromosome, since FLARE exits with an OutOfMemoryError past it
#   out=       a prefix; FLARE appends .anc.vcf.gz and .global.anc.gz
java -Xmx12g -jar flare.jar ref=chr1.ref.vcf.gz ref-panel=refpanel.txt \
  gt=chr1.gt.vcf.gz map=chr1.map out=wolfdog_chr1 seed=42
```

`wolfdog_chr1.global.anc.gz` is the per-sample summary, and chr1 alone is enough
to rank the targets:

```bash
gzip -dc wolfdog_chr1.global.anc.gz |
  grep -wE 'SAMPLE|CLUPRU000001|SAAR000001|CZEC000003|SHIL000001|THAI000009|TMSK000001|GRSD000002'
```

```text output
SAMPLE          Wolf    Dog
CLUPRU000001    0.996   0.004
SAAR000001      0.446   0.554
CZEC000003      0.281   0.719
SHIL000001      0.225   0.775
TMSK000001      0.033   0.967
GRSD000002      0       1
THAI000009      0.08    0.92
```

### Merge FLARE's calls into BED blocks

FLARE writes per-marker calls into the `AN1`/`AN2` `FORMAT` fields of
`wolfdog_chr1.anc.vcf.gz`.
[`flare_anc_to_bed.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/flare_anc_to_bed.py)
merges each haplotype's run of identical calls into one line (BED9 plus `sample`
and `ancestry`) and colors by ancestry via `itemRgb`. `labels.tsv` has two
tab-separated columns, a sample name and a row label. Each listed sample gets
the rows `<label> hap1` and `<label> hap2`, and an unlisted sample is skipped:

<!-- from: scripts/build_dog10k_wolfdog_ancestry.sh -->

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/flare_anc_to_bed.py
python3 flare_anc_to_bed.py wolfdog_chr1.anc.vcf.gz labels.tsv ancestry.chr1.bed
```

Sort and index the BED like any other BED track. The build script sorts inline
to run without node:

```bash
jbrowse sort-bed ancestry.chr1.bed | bgzip > ancestry.chr1.bed.gz
tabix -C -p bed ancestry.chr1.bed.gz
```

Each output line looks like this:

```text
#chrom	chromStart	chromEnd	name	score	strand	thickStart	thickEnd	itemRgb	sample	ancestry
chr1	49135137	57939751	Wolf	0	.	49135137	57939751	230,159,0	Czechoslovakian 1 hap1	Wolf
```

The last two columns hold the block's row and its called ancestry, and the `#`
header names them, so the track config needs no `columnNames`. The build script
runs the converter twice:

- `labels.tsv` over every target, into `dog10k_wolfdog_ancestry.chr1.bed.gz`
- `named.tsv` over the animals the figure names, into
  `dog10k_wolfdog_named.chr1.bed.gz`, the file the track below loads

## Load the blocks as a multi-row track

The multi-row feature display (`LinearMultiRowFeatureDisplay`) draws one row per
`sample`. In [grammar-of-graphics](/docs/config_guides/mark_display) terms,
`rows` assigns the rows and `rows.sort` orders them, and `encoding.color` is a
color scale whose `scale.type: "identity"` names the BED's `itemRgb` colors in
the key.

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "dog10k_wolfdog_named",
  "name": "Local ancestry, named animals (FLARE, chr1)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "BedTabixAdapter",
    "disableGeneHeuristic": true,
    "uri": "dog10k_wolfdog_named.chr1.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": {
        "field": "sample",
        "sort": [
          "Gray wolf 7 hap1",
          "Gray wolf 7 hap2",
          "Saarloos 1 hap1",
          "Saarloos 1 hap2",
          "Czechoslovakian 3 hap1",
          "Czechoslovakian 3 hap2",
          "German Shepherd hap1",
          "German Shepherd hap2"
        ]
      },
      "encoding": {
        "color": {
          "scale": {
            "type": "identity",
            "domain": ["rgb(0,114,178)", "rgb(230,159,0)"],
            "names": ["Breed dog", "Gray wolf"]
          },
          "legend": { "title": "Ancestry (FLARE)" }
        }
      }
    }
  ]
}
```

**Advanced → Edit plot...** in the track menu shows `rows` and `encoding` as
text and applies edits live.

`rows.sort` is abbreviated here; the build script's `named.tsv` lists the
animals in descending order of chr1 wolf fraction from FLARE's summary. Rows
that `sort` leaves out follow in name order. For your own animals, omit `sort`
and cluster the rows, or list the animals in the order you want.

## Read the wolf blocks along chr1

Open the named-animals track and enter `chr1` in the location box for the view
in the figure at the top of the page. The Saarloos and three of the four
Czechoslovakian Wolfdogs have long wolf blocks, and most other breeds have only
short ones.

Each pair of rows is the two chromosome copies of one animal. Orange marks a
stretch resembling a present-day gray wolf more than a breed dog. Wolf on one
row and dog on the other is heterozygous, and both orange is homozygous
wolf-derived.

Two held-out Swedish wolves are painted partly dog, which is probably an error
in the painting. The build script also counts alleles common in the wolf panel
and rare in the dog panel, and those two carry more of them than the other
held-out wolves, which recent dog ancestry would not produce.

## Cluster every animal by its blocks

The BED of all the animals loads the same way, with no `sort`. At two rows per
animal there is no room for labels, so the named-animals track shows the labels
and this one shows the extent:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "dog10k_wolfdog_ancestry",
  "name": "Local ancestry, every animal (FLARE, chr1)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "BedTabixAdapter",
    "disableGeneHeuristic": true,
    "uri": "dog10k_wolfdog_ancestry.chr1.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": "sample",
      "encoding": {
        "color": {
          "scale": {
            "type": "identity",
            "domain": ["rgb(0,114,178)", "rgb(230,159,0)"],
            "names": ["Breed dog", "Gray wolf"]
          },
          "legend": { "title": "Ancestry (FLARE)" }
        }
      }
    }
  ]
}
```

**Clustering → Cluster rows by similarity...** in the track menu orders the rows
of the full-cohort track by their blocks. Clustering runs over the region in
view, and a chip in the corner of the tree shows the locus.

## Reproduce it end to end

[`build_dog10k_wolfdog_ancestry.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dog10k_wolfdog_ancestry.sh)
runs every step above. It:

- derives the panel and target lists and slices the chromosome
- generates the map and runs FLARE
- writes both painted BEDs
  ([`flare_anc_to_bed.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/flare_anc_to_bed.py))
  plus indexes
- prints each target's wolf-block count, median and longest
- on chr1, counts wolf alleles on either side of each block edge between 112.0
  and 113.5 Mb

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_dog10k_wolfdog_ancestry.sh
bash build_dog10k_wolfdog_ancestry.sh       # chr1, into ./dog10k_wolfdog_build
bash build_dog10k_wolfdog_ancestry.sh chr38 # any other autosome
```

## See also

- [](/docs/tutorials/dog10k_svs)
- [](/docs/tutorials/dog10k_selection)
- [](/docs/tutorials/dog10k_roh)
- [](/docs/tutorials/analyze_trio)
- [](/docs/tutorials/bxd_qtl)
- [](/docs/user_guides/multirow_feature_track)
- [](/docs/user_guides/multivariant_track)

## Citations

- Meadows et al. (2023).
  [Genome sequencing of 2000 canids by the Dog10K consortium advances the understanding of demography, genome function and architecture](https://doi.org/10.1186/s13059-023-03023-7)
- Browning et al. (2023).
  [Fast, accurate local ancestry inference with FLARE](https://doi.org/10.1016/j.ajhg.2022.12.010)
- Campbell et al. (2016).
  [A pedigree-based map of recombination in the domestic dog genome](https://doi.org/10.1534/g3.116.034678),
  the genetic map used here, in the
  [canFam4 transition](https://doi.org/10.5281/zenodo.17095604) published with
  Wang et al. (2025),
  [Fine-scale recombination rates inferred using the canFam4 assembly](https://doi.org/10.1007/s00335-025-10178-0)
