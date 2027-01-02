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
chromosome 4,
[first seen under the microscope](https://doi.org/10.1016/S0092-8674%2800%2980672-8).
We find it with SyRI, then compare four more accessions to see which genome has
it.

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
- JBrowse 5
  ([release candidates](/docs/quickstart_web#release-candidates-and-nightly-versions)
  until it ships), running from the [web quickstart](/docs/quickstart_web) or
  the [desktop quickstart](/docs/quickstart_desktop)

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
name. Start with Columbia and Landsberg:

<!-- from: scripts/build_syri_synteny.sh -->

```bash
# asm5 is the preset SyRI's documentation uses
# --eqx writes = and X in the CIGAR, which SyRI reads the mismatches from
minimap2 -cx asm5 --eqx Col-0.fa Ler.fa >Col-0_Ler.aln.paf

# -F P says the alignment is PAF
# --nc runs that many chromosomes at once
syri -c Col-0_Ler.aln.paf -r Col-0.fa -q Ler.fa -F P --prefix Col-0_Ler. --nc 5
```

A pair of these genomes takes a minute or two on four threads, and minimap2 uses
about 6 GB of memory.

## Turn SyRI's output into a JBrowse config

syri2jbrowse takes the inputs of
[plotsr](https://github.com/schneebergerlab/plotsr), SyRI's plotting tool. List
each FASTA and its name in `genomes.txt`, tab-separated, from the top of the
picture down:

```text title="genomes.txt"
Col-0.fa	Col-0
Ler.fa	Ler
```

```bash
syri2jbrowse --genomes genomes.txt -o . --sr Col-0_Ler.syri.out
```

The output `config.json` opens on one genome over the other. Open it in JBrowse
Desktop with **File → Session → Open config.json or .jbrowse file...**, or serve
the folder and
[point a JBrowse Web at its config](/docs/config_guides/deploying#serve-a-config-apart-from-the-app).

## Find the chromosome 4 inversion between Columbia and Landsberg

1. Enter `Chr4:1-6,000,000` in both location boxes.
2. The view hides regions under 10 kb. To show them, click the sliders button
   and drag **Filter → Min length** all the way left.

That is the figure at the top of the page, whose session is:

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
          "opacity": {
            "field": "syri",
            "scale": {
              "domain": ["SYN", "INV", "TRANS", "INVTR", "DUP", "INVDP"],
              "range": [0.5, 1, 1, 1, 1, 1]
            }
          }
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

- White is sequence SyRI could not align.
- A tick on an edge is a region whose other end is out of view, in the color of
  its type. Some are labelled with the chromosome it is on.
- `INVTR` (inverted translocation) and `INVDP` (inverted duplication) take the
  `TRANS` and `DUP` colors, as in plotsr.

One pair shows that the two genomes differ. More accessions show which of the
two is unusual.

## Stack more accessions, one SyRI run per band

A stack needs a run for each pair of neighbours. The runs against Col-0 are for
the [next section](#every-accession-in-columbia-coordinates):

<!-- from: scripts/build_syri_synteny.sh -->

```bash
# each accession with the one above it, then each with Col-0
for pair in Ler_Cvi Cvi_Eri Eri_Kyo Kyo_Sha \
  Col-0_Cvi Col-0_Eri Col-0_Kyo Col-0_Sha; do
  ref=${pair%_*}
  qry=${pair#*_}
  minimap2 -cx asm5 --eqx "$ref.fa" "$qry.fa" >"$pair.aln.paf"
  syri -c "$pair.aln.paf" -r "$ref.fa" -q "$qry.fa" -F P --prefix "$pair." --nc 5
done
```

Add the four accessions to `genomes.txt`, and write the config again:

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
# --sr is each neighbouring pair, in stack order
# --pair is any other pair, here each accession against Col-0
syri2jbrowse --genomes genomes.txt -o . \
  --sr Col-0_Ler.syri.out --sr Ler_Cvi.syri.out --sr Cvi_Eri.syri.out \
  --sr Eri_Kyo.syri.out --sr Kyo_Sha.syri.out \
  --pair Col-0 Cvi Col-0_Cvi.syri.out --pair Col-0 Eri Col-0_Eri.syri.out \
  --pair Col-0 Kyo Col-0_Kyo.syri.out --pair Col-0 Sha Col-0_Sha.syri.out
```

The config now opens on all six:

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
          "opacity": {
            "field": "syri",
            "scale": {
              "domain": ["SYN", "INV", "TRANS", "INVTR", "DUP", "INVDP"],
              "range": [0.5, 1, 1, 1, 1, 1]
            }
          }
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

- The chromosome 4 inversion is in the top band alone. Ler and the four
  accessions below it agree with each other, so Col-0 is the one that differs.
- A larger inversion on chromosome 3 is in the bottom band alone, so Sha is the
  one that differs there.

Syntenic ribbons are faded, and regions under 10 kb are hidden. The long ribbons
join two chromosomes; plotsr hides them unless given `--itx`.

## Draw every accession as a lane under Columbia {#every-accession-in-columbia-coordinates}

The `--pair` runs place every accession on Col-0, beside any other Col-0 track:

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

<Figure caption="Col-0 chromosome 4, with a row of SyRI regions per accession above and the accessions as lanes below. Every row is orange (inverted) over the same stretch." src="/img/syri/col0_lanes.png" />

- The rows, and the label at the right of each lane, come from the runs against
  Col-0.
- The band between two lanes comes from the run between those two accessions.
  Cvi's label says it is inverted against Col-0, and the grey band above it says
  it matches Ler.
- A tick at the top of a band is a region whose other end is out of view, mostly
  on another chromosome. Hover it for where. Ler's ticks line up with its row,
  since both are read against Col-0.

SyRI compares each query with the reference, so an inversion in the reference
turns every row orange. Here Col-0 has the newer arrangement:
[_Arabidopsis lyrata_ has the order of the other five](https://doi.org/10.1073/pnas.1607532113).
The inversion moved heterochromatin from beside the centromere into the arm,
where it forms
[a knob that the other arrangement lacks](https://doi.org/10.1111/tpj.13262).

An inversion in one query turns one row orange. At `Chr3:1-8,000,000` it is
Sha's, as Jiao and Schneeberger also found:

```json session config=test_data/syri/config.json
{
  "defaultSession": {
    "name": "SyRI regions on Col-0, chromosome 3",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "Col-0",
        "loc": "Chr3:1-8,000,000",
        "tracks": [
          {
            "trackId": "syri_regions_on_Col-0",
            "type": "LinearMultiRowFeatureDisplay",
            "height": 130
          }
        ]
      }
    ]
  }
}
```

<Figure caption="Col-0 chromosome 3 in the same rows. Sha's row alone is orange over the larger inversion." src="/img/syri/col0_rows_chr3.png" />

## Scale up to the 1001 Genomes Plus accessions

The
[Arabidopsis pangenome page](https://genomes.jbrowse.org/pangenomes/arabidopsis/)
has a track of the same rows for the 1001 Genomes Plus accessions, **SyRI
regions on TAIR10, one row per accession**. Pick **Chr4 knob** from its
**Examples** and press **Open in JBrowse**:

<Figure caption="TAIR10 (Col-0) chromosome 4 with a row of SyRI regions per 1001 Genomes Plus accession. Almost every row is orange over the inversion." src="/img/syri/tair10_1001g.png" />

The two grey rows at the top have TAIR10's arrangement: Col-0.6909, another
assembly of Columbia, and KBS-Mac-74. A second inversion to the right is in six
of the accessions.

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
- Fransz et al. (2016).
  [Molecular, genetic and evolutionary analysis of a paracentric inversion in Arabidopsis thaliana](https://doi.org/10.1111/tpj.13262)
