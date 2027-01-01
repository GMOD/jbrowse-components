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
wolfdog's genome come from a wolf and the rest from dogs. We compare each
stretch of chr1 with a panel of wolves and a panel of breed dogs, using
[FLARE](https://github.com/browning-lab/flare), for two wolfdog breeds, other
breeds and wolves kept out of the panels.

<Figure caption="Ancestry along chr1, two rows per animal, one for each copy of the chromosome. Wolf is orange and dog is blue." src="/img/dog10k-wolfdog-ancestry.png" />

## Prerequisites

- the `UU_Cfam_GSD_1.0` dog assembly (UCSC's canFam4), loaded below or from the
  [canFam4 hub](https://genomes.jbrowse.org/ucsc/canFam4/), which adds gene and
  repeat tracks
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

[JBrowse Desktop](/docs/quickstart_desktop) opens the painted BED by path, and
JBrowse Web opens it through **File → Open track...**. The track configs below
name it by a relative `uri`, which needs it served beside the config.

## The data

The phased panel is from the Dog10K consortium
([Meadows et al. 2023](https://doi.org/10.1186/s13059-023-03023-7)). The canFam4
genetic map was published separately.

- **To follow along**, run the [build script](#reproduce-it-end-to-end) first.
  It downloads these files and writes the BEDs the tracks below load.
- **For your own animals**, start from a phased VCF, reference panels and a
  genetic map at
  [Paint each haplotype's ancestry with FLARE](#paint-each-haplotypes-ancestry-with-flare).

| What it is                                                                                           | File                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The phased panel of canids, 6 GB, read by range request and never downloaded whole                   | [AutoAndXPAR.Dog10K.phased.bcf](https://kiddlabshare.med.umich.edu/dog10K/phased-imputation-panel/AutoAndXPAR.Dog10K.phased.bcf)                                |
| The sample table, with each animal's breed and category                                              | [dog10K-alignment-sample-table.2022-02-23-v7.txt](https://kiddlabshare.med.umich.edu/dog10K/sample-information/dog10K-alignment-sample-table.2022-02-23-v7.txt) |
| The Campbell pedigree map, moved onto canFam4 ([Kidd 2025](https://doi.org/10.5281/zenodo.17095604)) | [campbell_sex_average_canFam4.tar.gz](https://zenodo.org/records/17095604/files/campbell_sex_average_canFam4.tar.gz?download=1)                                 |

## Load the UU_Cfam_GSD_1.0 dog assembly

The sequence is UCSC's 2bit, and the alias file maps the `chr` names to GenBank
accessions:

```json addassembly
{
  "name": "UU_Cfam_GSD_1.0",
  "aliases": ["canFam4"],
  "sequence": {
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/canFam4/bigZips/canFam4.2bit"
    }
  },
  "refNameAliases": {
    "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/canFam4/bigZips/canFam4.chromAlias.txt"
  }
}
```

## Paint each haplotype's ancestry with FLARE

FLARE labels each stretch of a chromosome with the reference panel (a labelled
set of animals) it most resembles:

<Figure caption="The three published inputs become the files FLARE reads, and its output becomes two BED tracks." src="/img/wolfdog_ancestry_pipeline.png" />

### Choose the targets and the reference panels

The build script picks the animals from the sample table. The targets, which
FLARE paints, are:

- **Saarloos and Czechoslovakian Wolfdogs**, 20th-century crosses between German
  Shepherd Dogs and captive gray wolves, bred back to dogs afterwards. We expect
  wolf blocks on a dog background, and almost none in a German Shepherd.
- **The Shiloh Shepherd**. In the Dog10K paper it shares 78% of its doubleton
  sites (variants found in only two animals) with wolves, the highest share of
  any breed dog, yet a second test finds no excess over German Shepherds.
- **The Tamaskan**, a wolf-lookalike with a wolf or wolf-hybrid in its reported
  ancestry. The paper finds it shares more alleles with wolves than German
  Shepherds do.
- **German, Old German and White Swiss Shepherds**, the breed the wolfdogs were
  crossed from and its relatives.
- **European wolves**, held out of the wolf panel.
- **One dog from each breed with at least four sequenced animals**, to catch a
  wolf cross in any breed.

The reference panels are:

- **Wolf**: the remaining European gray wolves.
- **Dog**: one dog from every breed, minus the targets and both wolfdog breeds.

Two rules apply to panels of your own:

- **Keep each target out of the panels.** An animal matched against itself is
  painted solid with that panel's ancestry.
- **Keep another animal of the target's breed in the dog panel.** Without one,
  ordinary dog haplotypes have no close match and can be painted wolf.

The Shiloh Shepherd and the Tamaskan are the only sequenced dogs of their
breeds, so wolf painted in them is less certain. The Shiloh's blocks are as long
as a wolfdog's, and this run cannot say whether they are wolf ancestry or a gap
in the panel.

Write `wolves.txt`, `dogs.txt` and `targets.txt` with one sample per line. The
build script leaves the Dog10K ones in `dog10k_wolfdog_build/`. These commands
make `refpanel.txt` for FLARE and `all.txt` for the download:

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

`bcftools` reads the remote BCF by range request, then splits the chromosome
into the two panels (`chr1.ref.vcf.gz`) and the targets (`chr1.gt.vcf.gz`):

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

FLARE reads four PLINK columns: chromosome, marker ID, position in cM and
position in base pairs. The chromosome name has to match the VCF:

<!-- from: scripts/build_dog10k_wolfdog_ancestry.sh -->

```bash
# skip the header and keep numeric rows: chromosome, marker (.), cM, base pair
awk -v c=chr1 'NR>1 && $1 ~ /^[0-9]+$/ {printf "%s\t.\t%s\t%s\n", c, $3, $1}' \
  campbell_sex_average_canFam4/campbell_sex_average_canFam4_chr1_map.txt > chr1.map
```

With no map for your organism, write one at a constant rate per megabase from
the assembly's `chrom.sizes`. Block edges are then approximate.

### Run FLARE

FLARE is one file:

```bash
curl -fO https://faculty.washington.edu/browning/flare.jar
```

FLARE writes the calls to `wolfdog_chr1.anc.vcf.gz` and a per-sample summary to
`wolfdog_chr1.global.anc.gz`:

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

Print the summary for a few of the targets:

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

FLARE calls each marker in the `AN1` and `AN2` `FORMAT` fields, one per
haplotype.
[`flare_anc_to_bed.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/flare_anc_to_bed.py)
merges each run of identical calls into one BED line, colored by ancestry.

It takes a `labels.tsv` with two tab-separated columns, sample name and row
label. Each listed sample gets the rows `<label> hap1` and `<label> hap2`, and
an unlisted sample is skipped:

<!-- from: scripts/build_dog10k_wolfdog_ancestry.sh -->

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/flare_anc_to_bed.py
python3 flare_anc_to_bed.py wolfdog_chr1.anc.vcf.gz labels.tsv ancestry.chr1.bed
```

Sort and index the BED:

```bash
jbrowse sort-bed ancestry.chr1.bed | bgzip > ancestry.chr1.bed.gz
tabix -C -p bed ancestry.chr1.bed.gz
```

Each output line looks like this:

```text
#chrom	chromStart	chromEnd	name	score	strand	thickStart	thickEnd	itemRgb	sample	ancestry
chr1	49135137	57939751	Wolf	0	.	49135137	57939751	230,159,0	Czechoslovakian 1 hap1	Wolf
```

The last two columns are the block's row and its called ancestry. The `#` header
names them, so the track config needs no `columnNames`.

The build script runs the converter twice:

- `labels.tsv`, every target, gives `dog10k_wolfdog_ancestry.chr1.bed.gz`
- `named.tsv`, the animals in the figure, gives
  `dog10k_wolfdog_named.chr1.bed.gz`

## Load the blocks as a multi-row track

The multi-row feature display (`LinearMultiRowFeatureDisplay`) draws one row per
`sample`:

- `rows.sort` orders the rows
- `scale.type: "identity"` uses the BED's `itemRgb` colors as they are, and
  `names` labels them in the key

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "dog10k_wolfdog_named",
  "name": "Local ancestry, named animals (FLARE, chr1)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "BedTabixAdapter",
    "geneHeuristic": { "enabled": false },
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

`rows.sort` is shortened here, and rows it leaves out follow in name order. The
build script's `named.tsv` lists the animals by chr1 wolf fraction, highest
first. For your own animals, list the order you want, or omit `sort` and cluster
the rows.

**Advanced → Edit plot...** in the track menu shows `rows` and `encoding` as
text. Edit them and press **Apply**.

## Read the wolf blocks along chr1

Open the named-animals track and enter `chr1` in the location box for the view
in the figure at the top of the page. Each pair of rows is one animal's two
chromosome copies:

- **Orange** is a stretch more like a present-day gray wolf than a breed dog.
- **Orange on one row and blue on the other** is heterozygous.
- **Orange on both rows** is homozygous wolf-derived.

The Saarloos and three of the four Czechoslovakian Wolfdogs have long wolf
blocks. Most other breeds have only short ones.

Two held-out Swedish wolves are painted partly dog, probably in error. They have
more of the alleles common in the wolf panel and rare in the dog panel than the
other held-out wolves, which recent dog ancestry would not produce.

## Cluster every animal by its blocks

The BED of every animal loads the same way, with no `sort`. It has too many rows
to label:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "dog10k_wolfdog_ancestry",
  "name": "Local ancestry, every animal (FLARE, chr1)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "BedTabixAdapter",
    "geneHeuristic": { "enabled": false },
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
by their blocks in the region in view.

## Reproduce it end to end

[`build_dog10k_wolfdog_ancestry.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dog10k_wolfdog_ancestry.sh)
runs every step above:

- picks the panels and targets and slices the chromosome
- reshapes the map and runs FLARE
- writes and indexes both painted BEDs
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
  Kidd (2025),
  [Fine-scale recombination rates inferred using the canFam4 assembly](https://doi.org/10.1007/s00335-025-10178-0)
