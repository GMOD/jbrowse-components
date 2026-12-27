---
title: Synteny from SyRI output (Arabidopsis accessions)
sidebar_label: Synteny (SyRI rearrangement types)
description:
  Run SyRI on two assemblies, find the inversion between them as a colored
  ribbon, and compare more accessions to see which genome has it
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Whole-genome alignments
---

SyRI compares two assembled genomes and labels each region as syntenic,
inverted, translocated or duplicated. The Columbia and Landsberg accessions of
_Arabidopsis thaliana_ differ by an inversion of more than a megabase on
chromosome 4, first seen under the microscope. We find it with SyRI, then
compare four more accessions to see which genome has it.

<Figure caption="Chromosome 4 in Col-0 above and Ler below, SyRI regions colored by type. The crossed ribbon is the inversion." src="/img/syri/col_ler_chr4.png" />

If you already have `syri.out` files, start at
[Turn SyRI's output into a JBrowse config](#turn-syris-output-into-a-jbrowse-config).

## Prerequisites

- [`minimap2`](https://github.com/lh3/minimap2) and `samtools`
- [SyRI](https://github.com/schneebergerlab/syri) (`syri`), from bioconda, or
  Docker, which runs its biocontainers image
- [syri2jbrowse](https://github.com/cmdcolin/syri2jbrowse), which needs only
  Python
- The NCBI
  [`datasets`](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/command-line-tools/download-and-install/)
  CLI and `unzip`, for the build script to fetch the assemblies
- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,minimap2,datasets,syri,syri2jbrowse -->

```bash
# Debian/Ubuntu
sudo apt install samtools minimap2
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools minimap2 ncbi-datasets-cli \
  syri
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
pip install git+https://github.com/cmdcolin/syri2jbrowse
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,minimap2,datasets,syri,syri2jbrowse -->

## The data

TAIR10 for Columbia, and the chromosome-level assemblies of five more accessions
from [Jiao and Schneeberger 2020](https://doi.org/10.1038/s41467-020-14779-y).
The sessions below read a hosted copy of the SyRI results. The
[build script](#reproduce-it-end-to-end) runs every step on these assemblies, or
on yours.

| What it is             | File                                                                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Col-0, GCF_000001735.4 | [GCF_000001735.4_TAIR10.1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/001/735/GCF_000001735.4_TAIR10.1/)                                     |
| Ler, GCA_902460285.1   | [GCA_902460285.1_Arabidopsis_thaliana_Ler/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCA/902/460/285/GCA_902460285.1_Arabidopsis_thaliana_Ler/)     |
| Cvi-0, GCA_902460275.1 | [GCA_902460275.1_Arabidopsis_thaliana_Cvi-0/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCA/902/460/275/GCA_902460275.1_Arabidopsis_thaliana_Cvi-0/) |
| Eri-1, GCA_902460315.1 | [GCA_902460315.1_Arabidopsis_thaliana_Eri-1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCA/902/460/315/GCA_902460315.1_Arabidopsis_thaliana_Eri-1/) |
| Kyo, GCA_902460305.1   | [GCA_902460305.1_Arabidopsis_thaliana_Kyo/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCA/902/460/305/GCA_902460305.1_Arabidopsis_thaliana_Kyo/)     |
| Sha, GCA_902460295.1   | [GCA_902460295.1_Arabidopsis_thaliana_Sha/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCA/902/460/295/GCA_902460295.1_Arabidopsis_thaliana_Sha/)     |

## Align a pair and run SyRI

SyRI needs two chromosome-level assemblies whose homologous chromosomes share a
name. For each pair:

<!-- from: scripts/build_syri_synteny.sh -->

```bash
# asm5 is the preset for genomes of one species
# --eqx writes = and X in the CIGAR, which SyRI reads the mismatches from
minimap2 -cx asm5 --eqx Col-0.fa Ler.fa >Col-0_Ler.aln.paf

# -F P says the alignment is PAF
# --nc runs that many chromosomes at once
syri -c Col-0_Ler.aln.paf -r Col-0.fa -q Ler.fa -F P --prefix Col-0_Ler. --nc 5
```

Run both on each accession against the one above it in the stack, and against
Col-0.

## Turn SyRI's output into a JBrowse config

syri2jbrowse takes the inputs of
[plotsr](https://github.com/schneebergerlab/plotsr), SyRI's plotting tool:

- `--genomes`: each FASTA and its name, tab-separated, in stack order
- `--sr`: one per neighbouring pair

`--pair` adds an accession against Col-0.

```text title="genomes.txt"
Col-0.fa	Col-0
Ler.fa	Ler
Cvi.fa	Cvi
Eri.fa	Eri
Kyo.fa	Kyo
Sha.fa	Sha
```

<!-- from: scripts/build_syri_synteny.sh -->

```bash
syri2jbrowse --genomes genomes.txt -o . \
  --sr Col-0_Ler.syri.out --sr Ler_Cvi.syri.out --sr Cvi_Eri.syri.out \
  --sr Eri_Kyo.syri.out --sr Kyo_Sha.syri.out \
  --pair Col-0 Cvi Col-0_Cvi.syri.out --pair Col-0 Eri Col-0_Eri.syri.out \
  --pair Col-0 Kyo Col-0_Kyo.syri.out --pair Col-0 Sha Col-0_Sha.syri.out
```

The output `config.json` already holds all six assemblies and the two tracks
below. Open it in JBrowse Desktop with **File → Session → Open config.json or
.jbrowse file...**, or serve the folder and
[point a JBrowse Web at its config](/docs/config_guides/deploying#serve-a-config-apart-from-the-app).

The first track draws the ribbons. Its PAF has a region's type in the `syri` tag
and plotsr's color in the `color` tag. `MultiWaySyntenyDisplay` sets up the
[lanes](#every-accession-in-columbia-coordinates):

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "syri",
  "name": "SyRI regions",
  "assemblyNames": ["Col-0", "Ler", "Cvi", "Eri", "Kyo", "Sha"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "syri.paf",
    "attributeColumns": ["syri", "color"]
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "rows": { "sort": ["Ler", "Cvi", "Eri", "Kyo", "Sha"] },
      "ribbons": {
        "encoding": {
          "color": {
            "field": "syri",
            "scale": {
              "domain": ["SYN", "INV", "TRANS", "INVTR", "DUP", "INVDP"]
            }
          },
          "opacity": 0.7
        }
      }
    }
  ]
}
```

The second track places each accession's regions on Col-0:

- The BED file's `query` column is the accession, and `name` is the type.
- `geneHeuristic.enabled` off keeps the lanes from drawing the regions as
  Col-0's genes.

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "syri_regions_on_Col-0",
  "name": "SyRI regions on Col-0, by genome",
  "assemblyNames": ["Col-0"],
  "adapter": {
    "type": "BedAdapter",
    "uri": "syri_regions.bed",
    "columnNames": [
      "chrom",
      "chromStart",
      "chromEnd",
      "name",
      "score",
      "strand",
      "thickStart",
      "thickEnd",
      "itemRgb",
      "query"
    ],
    "geneHeuristic": { "enabled": false }
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": { "field": "query", "sort": ["Ler", "Cvi", "Eri", "Kyo", "Sha"] },
      "encoding": {
        "color": {
          "field": "name",
          "scale": {
            "domain": ["SYN", "INV", "TRANS", "INVTR", "DUP", "INVDP"],
            "range": [
              "#cccccc",
              "#ffa500",
              "#9acd32",
              "#9acd32",
              "#00bbff",
              "#00bbff"
            ]
          },
          "legend": { "title": "syri" }
        }
      }
    }
  ]
}
```

## Find the chromosome 4 inversion between Columbia and Landsberg

1. In **Add → Linear synteny view**, choose **SyRI regions**, leave only Col-0
   and Ler ticked, and click **Launch**.
2. Enter `Chr4:1-6,000,000` in both location boxes.
3. Pick **syri** under **Color by value** on the palette button in the view
   header.

The session has these settings:

```json session config=test_data/syri/config.json
{
  "defaultSession": {
    "name": "Col-0 vs Ler, chromosome 4",
    "views": [
      {
        "type": "LinearSyntenyView",
        "views": [
          { "assembly": "Col-0", "loc": "Chr4:1-6,000,000" },
          { "assembly": "Ler", "loc": "Chr4:1-6,000,000" }
        ],
        "tracks": [["syri"]],
        "encoding": {
          "color": {
            "field": "syri",
            "scale": {
              "domain": ["SYN", "INV", "TRANS", "INVTR", "DUP", "INVDP"]
            }
          },
          "opacity": 0.9
        },
        "mark": { "interpolate": "bump" },
        "render": { "antialias": false },
        "collapseEmptyRows": true,
        "levelHeights": [260]
      }
    ]
  }
}
```

This is the figure at the top of the page.

- Grey marks along the edges are regions whose other end is out of view, some
  labelled with its chromosome.
- `INVTR` (inverted translocation) and `INVDP` (inverted duplication) take the
  `TRANS` and `DUP` colors, as in plotsr.

## Stack the accessions, one SyRI run per band

The config opens on this stack, which differs from plotsr's in two ways:

- `filter` hides every region under 10 kb. plotsr keeps the short syntenic ones.
- The long ribbons join two chromosomes. plotsr hides them unless given `--itx`.

```json session config=test_data/syri/config.json
{
  "defaultSession": {
    "name": "Six Arabidopsis accessions, SyRI regions",
    "views": [
      {
        "type": "LinearSyntenyView",
        "views": [
          { "assembly": "Col-0" },
          { "assembly": "Ler" },
          { "assembly": "Cvi" },
          { "assembly": "Eri" },
          { "assembly": "Kyo" },
          { "assembly": "Sha" }
        ],
        "tracks": ["syri"],
        "encoding": {
          "color": {
            "field": "syri",
            "scale": {
              "domain": ["SYN", "INV", "TRANS", "INVTR", "DUP", "INVDP"]
            }
          },
          "opacity": 0.9
        },
        "filter": [{ "field": "length", "gte": 10000 }],
        "mark": { "interpolate": "bump" },
        "render": { "antialias": false },
        "collapseEmptyRows": true,
        "levelHeights": [150, 150, 150, 150, 150]
      }
    ]
  }
}
```

<Figure caption="Six Arabidopsis accessions stacked, each band the SyRI comparison of the two genomes it joins. Inversions are orange." src="/img/syri/six_accessions.png" />

## Draw every accession as a lane under Columbia {#every-accession-in-columbia-coordinates}

The `--pair` runs place every accession on Col-0:

1. Open a linear genome view on Col-0 at `Chr4:1-6,000,000`.
2. Turn on **SyRI regions on Col-0, by genome**.
3. Turn on **SyRI regions**, which opens as lanes.

```json session config=test_data/syri/config.json
{
  "defaultSession": {
    "name": "Six accessions in Col-0's coordinates",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "Col-0",
        "loc": "Chr4:1-6,000,000",
        "tracks": [
          {
            "trackId": "syri_regions_on_Col-0",
            "type": "LinearMultiRowFeatureDisplay",
            "height": 110
          },
          {
            "trackId": "syri",
            "type": "MultiWaySyntenyDisplay",
            "height": 640
          }
        ]
      }
    ]
  }
}
```

A lane's position comes from its run against Col-0, and the band between two
lanes from the run between those two accessions.

<Figure caption="Col-0 chromosome 4, with a row of SyRI regions per accession above and the accessions as lanes below. Every row is orange (inverted) over the same stretch." src="/img/syri/col0_lanes.png" />

All five accessions are inverted against Col-0 there and not against each other,
so Col-0 is the one with the inversion.

## Scale up to the 1001 Genomes Plus accessions

The
[Arabidopsis pangenome page](https://genomes.jbrowse.org/pangenomes/arabidopsis/)
has the same rows for the 1001 Genomes Plus accessions. Pick **Chr4 knob** from
its **Examples** and press **Open in JBrowse**. The track is **SyRI regions on
TAIR10, one row per accession**, from the hosted
[Arabidopsis pangenome config](https://jbrowse.org/demos/arabidopsis_pangenome/config.json):

<Figure caption="TAIR10 (Col-0) chromosome 4 with a row of SyRI regions per 1001 Genomes Plus accession. Almost every row is orange over the inversion." src="/img/syri/tair10_1001g.png" />

## Reproduce it end to end

The steps of the script:

- Fetch the assemblies and keep the nuclear chromosomes, named `Chr1` to `Chr5`,
  since SyRI pairs chromosomes by name.
- Align each accession to Col-0 and to the accession above it, and run SyRI on
  each alignment.
- Run syri2jbrowse on the SyRI outputs.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_syri_synteny.sh
bash build_syri_synteny.sh
```

For your own genomes, pass an output directory and a file with one
`<name> [accession]` line per genome, in stack order, the reference first. A
chromosome-level `<name>.fa` already in the output directory needs no accession.

```bash
bash build_syri_synteny.sh my_syri rows.txt
```

## See also

- [](/docs/tutorials/synteny_visualization)
- [](/docs/tutorials/mcscan_synteny_grape_peach)
- [](/docs/tutorials/odp_linkage_groups_synteny)
- [](/docs/tutorials/hg002_haplotypes)
- [](/docs/config_guides/mark_display_examples)
- [](/docs/tutorials/pangenome_arabidopsis_genes)
- [](/docs/tutorials/pangenome_arabidopsis)

## Citations

- Goel et al. (2019).
  [SyRI: finding genomic rearrangements and local sequence differences from whole-genome assemblies](https://doi.org/10.1186/s13059-019-1911-0)
- Goel and Schneeberger (2022).
  [plotsr: visualizing structural similarities and rearrangements between multiple genomes](https://doi.org/10.1093/bioinformatics/btac196)
- Jiao and Schneeberger (2020).
  [Chromosome-level assemblies of multiple Arabidopsis genomes reveal hotspots of rearrangements with altered evolutionary dynamics](https://doi.org/10.1038/s41467-020-14779-y)
- Zapata et al. (2016).
  [Chromosome-level assembly of Arabidopsis thaliana Ler reveals the extent of translocation and inversion polymorphisms](https://doi.org/10.1073/pnas.1607532113)
- Fransz et al. (2000).
  [Integrated cytogenetic map of chromosome arm 4S of A. thaliana: structural organization of heterochromatic knob and centromere region](https://doi.org/10.1016/S0092-8674%2800%2980672-8)
