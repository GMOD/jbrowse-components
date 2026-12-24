---
title: 'Turn your own pangenome graph into tracks'
sidebar_label: Pangenome (hosting your own graph)
description:
  Index a graph file you already have, so that JBrowse shows where its genomes
  differ and which genome has which version, from a whole chromosome down to one
  gene
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Building a graph
---

A pangenome graph file (GFA) holds the sequence of many genomes as segments and
the links between them. `gfa-to-tabix` places it on a reference genome, where it
shows which places differ between the genomes and which genome has which
version. Below is a graph of 27 _Arabidopsis thaliana_ assemblies at the disease
resistance gene _RPS5_, which about half of them lack.

<Figure caption="Three tracks at RPS5, in red. The bubbles are the places where the graph's genomes differ, each with its shortest and longest version, and the rows give each accession's allele at every bubble." src="/img/pangenome/prepare_graph_rps5.png" />

The bubbles come from the graph file, and the rows from the assemblies
[mapped back onto it](#which-haplotypes-walk-each-segment). A graph of many
genomes is too large to load whole, so the tool cuts it into indexed files that
JBrowse reads one window at a time, from a whole chromosome down to single
nodes. We run it on HPRC release 2's human graph, with _E. coli_ and
_Arabidopsis_ graphs for the steps whose input the human graph lacks. We:

- install the GraphGenomeView plugin
- index the haplotypes' walks and load them as a graph track with one lane per
  haplotype, with the gene tracks the graph and the lanes draw genes from
- convert the walks to PAF for a linear synteny view
- index the bubbles and the whole-chromosome tier with `gfa-to-tabix build`, and
  add them to the graph track
- add the tracks that show which haplotypes pass through each segment

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- [the GraphGenomeView plugin](#install-the-graphgenomeview-plugin)
- htslib (`bgzip`, `tabix`) and `bcftools`
- [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix), for the graph's files
  and the walk files
- [`gfatools`](https://github.com/lh3/gfatools), for an rGFA's bubbles
- [`minigraph`](https://github.com/lh3/minigraph), for each assembly's path
  through the graph
- [`vg`](https://github.com/vgteam/vg), for a plain GFA's bubbles
- for [the walks as PAF](#walks-as-paf): `python3` and the
  [JBrowse CLI](/docs/cli) for `make-pif`

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,bcftools,gfa-to-tabix@6.5.0+,gfatools,minigraph,vg,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install tabix bcftools
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib bcftools gfatools minigraph \
  vg
# any platform
# gfa-to-tabix 6.5.0 or later
cargo install gfa-to-tabix
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,bcftools,gfa-to-tabix@6.5.0+,gfatools,minigraph,vg,jbrowse-cli -->

## Download the data

The input is [HPRC release 2](https://doi.org/10.64898/2026.07.21.739710)'s
Minigraph-Cactus graphs. The walk files come from the base-level GFAs, and
`gfa-to-tabix build` reads the rGFA, all as local files:

```bash
B=https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38
# base-level GFA with every haplotype's walk, 64 GB
wget -c $B.gfa.gz
# SV-resolution rGFA, 0.8 GB
wget -c $B.sv.gfa.gz
C=https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-chm13/hprc-v2.1-mc-chm13
# the same graph built on T2T-CHM13, for walks on hs1, 66 GB
wget -c $C.gfa.gz
```

<details>
<summary>Other files (no download needed)</summary>

| What it is                         | File                                                    |
| ---------------------------------- | ------------------------------------------------------- |
| The finished files, for comparison | [README.txt](https://jbrowse.org/demos/hprc/README.txt) |

</details>

## If you have no graph yet {#which-graph-builder}

This page starts from a finished graph. To build one from your own assemblies,
pick a builder in [](/docs/tutorials/pangenome_cactus#which-graph-builder) and
follow its page, which makes these tracks too.

## Install the GraphGenomeView plugin

Install GraphGenomeView, which needs JBrowse 5, from the plugin store, at
**Tools → Plugin store** in JBrowse Web or **Global plugins...** on the JBrowse
Desktop start screen ([](/docs/user_guides/plugin_store)). A config with graph
tracks names it with the `plugins` entry below, in which `storePlugin` picks the
build for the JBrowse reading the config, and `esmUrl` is the fallback when the
store cannot be read ([configuring plugins](/docs/config_guides/plugins)).

<!-- BEGIN GENERATED GRAPH_PLUGIN_CONFIG -->

```json
{
  "plugins": [
    {
      "name": "GraphGenomeView",
      "storePlugin": "GraphGenomeView",
      "esmUrl": "https://jbrowse.org/plugins/jbrowse-plugin-graphgenomeviewer/latest/dist/jbrowse-plugin-graphgenomeviewer.esm.js"
    }
  ]
}
```

<!-- END GENERATED GRAPH_PLUGIN_CONFIG -->

## Index haplotype walks with gfa-to-tabix {#haplotype-walks-tabix}

Without a Rust toolchain, take a Linux or macOS `gfa-to-tabix` binary from its
[releases](https://github.com/GMOD/gfa-to-tabix/releases).

The sections that apply depend on the file you have:

- **A base-level GFA with W lines** gives the walk files below, for the graph
  track and haplotype lanes, and [whole-genome synteny](#walks-as-paf).
- **A GBZ** converts to that GFA with `vg convert -f`.
- **An rGFA**, from minigraph, gives walk files once its assemblies are mapped
  back onto it, as
  [the C. elegans page](/docs/tutorials/pangenome_celegans#make-the-walk-file)
  does, and [`build`](#what-your-graph-can-produce) gives the bubbles and the
  coarse tier, and with the assemblies,
  [each haplotype's allele at every bubble](#which-haplotypes-walk-each-segment).
- **A plain GFA** gives the same `build` tracks from a snarl VCF, and
  [the haplotypes on each segment](#which-haplotypes-walk-each-segment) from its
  paths.

A **walk** is one haplotype's route through the graph. `gfa-to-tabix --walks`
writes every walk to one file per reference, cut into pieces by position on the
reference, so JBrowse reads the pieces in view. A haplotype that skips a
deletion is found from inside the deletion too.

The base-level GFA holds each walk as a W line. Index the GRCh38 graph against
GRCh38:[^walks-cost]

```bash
# --refs: the reference sample whose coordinates the walk file is in
gfa-to-tabix hprc-v2.1-mc-grch38.gfa.gz --walks --refs GRCh38 \
  -o hprc-v2.1-mc-grch38
```

Index a track on T2T-CHM13 from the CHM13-built graph, whose reference passes no
node twice, so every step is placed exactly:

```bash
gfa-to-tabix hprc-v2.1-mc-chm13.gfa.gz --walks --refs CHM13 -o hprc-v2.1-mc-chm13
```

`vg convert -f graph.gbz` writes the same GFA for a graph published only as a
GBZ.

The tool writes two files for each sample in `--refs`,
`<prefix>.<sample>.walks.gz` and its index, `<prefix>.<sample>.walks.gz.idx`.
`gzip -dc` prints a walk file as text, and
[the format's page](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/walks-format.md)
explains its rows.

A track's `walksUri` names one reference's walk file by its prefix,
`<prefix>.<sample>`, and reads `<walksUri>.walks.gz` with the `.idx` beside it.
Give it as a full address: a relative `walksUri` is read from the folder of
JBrowse's `index.html`, not from `config.json`. The track below opens as one
lane per haplotype, with the graph as a second display. Each haplotype in
`assemblyNames` is an assembly whose aliases include its `sample#haplotype`
name, as
[the graph guide](/docs/user_guides/graph_genome_view#from-a-node-back-to-a-genome)
declares one; `assemblyNameToPanSN` covers the reference, which has none:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "my_graph_lanes",
  "name": "My graph: haplotypes vs the reference",
  "assemblyNames": ["hg38", "HG00097.1", "HG00099.1"],
  "adapter": {
    "type": "GfaWalksSyntenyAdapter",
    "walksUri": "https://example.com/graphs/my_graph.GRCh38",
    "assemblyNames": ["hg38"],
    "assemblyNameToPanSN": { "hg38": "GRCh38#0" }
  },
  "displays": [
    { "type": "MultiWaySyntenyDisplay", "height": 600 },
    { "type": "LinearGraphDisplay" }
  ]
}
```

The track aligns each walk to the reference walk at the nodes both pass through,
so it needs no sequence beyond the walk file.

### Open HPRC's graph and the rows read from it {#hprc-graph-and-rows}

The two files are hosted for HPRC release 2. This session opens them at the CFHR
genes: rows for eight haplotypes, read from the graph's walks, over the graph.
The last four lack _CFHR3_ and _CFHR1_. Rows read from the graph can place
near-identical genes wrongly, which
[the HPRC tutorial](/docs/tutorials/pangenome_hprc#limits) shows at this
cluster:

```json live config=https://jbrowse.org/pangenome/hprc-grch38/config.json
{
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "hg38",
      "loc": "chr1:196,640,000-196,900,000",
      "tracks": [
        {
          "trackId": "hprc_v2_1_walk_lanes",
          "type": "MultiWaySyntenyDisplay",
          "rows": {
            "kept": [
              "HG00097.1",
              "HG00099.1",
              "HG00128.1",
              "HG00133.1",
              "HG01109.1",
              "HG01123.1",
              "HG01960.1",
              "HG02055.1"
            ],
            "sort": [
              "HG00097.1",
              "HG00099.1",
              "HG00128.1",
              "HG00133.1",
              "HG01109.1",
              "HG01123.1",
              "HG01960.1",
              "HG02055.1"
            ]
          },
          "height": 460
        },
        {
          "trackId": "hprc_minigraph_segments",
          "type": "LinearGraphDisplay",
          "height": 400
        }
      ]
    }
  ]
}
```

### Add genes to the graph and the lanes {#genes}

No graph file holds genes, so both drawings read gene tracks. The graph outlines
each exon in gold along the reference's path and pins each gene's name beside
it, from the reference assembly's gene track:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "hg38_ncbiRefSeq_ucsc",
  "name": "NCBI RefSeq genes (hg38)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/ucsc/hg38/ncbiRefSeq.gff.gz",
    "csi": true
  }
}
```

A lane draws the genes annotated on its own haplotype, and a node off the
reference is named from the haplotype it came from. Declare each haplotype you
have an annotation for as an assembly aliased `sample#haplotype`, with the
annotation as a gene track on it: a GFF3 or BED12 in that assembly's contig
names, sorted and indexed with tabix, as
[Liftoff](https://github.com/agshumate/Liftoff) or
[CAT](https://github.com/ComparativeGenomicsToolkit/Comparative-Annotation-Toolkit)
writes from the reference's annotation (the
[C. elegans page](/docs/tutorials/pangenome_celegans#lane-genes) runs Liftoff
end to end):

```json addassembly
{
  "name": "HG00097.1",
  "aliases": ["HG00097#1"],
  "uri": "https://jbrowse.org/pangenome/hprc-grch38/HG00097.1.chrom.sizes"
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "hprc_genes_HG00097_1",
  "name": "CAT genes (HG00097 haplotype 1, HPRC release 2)",
  "assemblyNames": ["HG00097.1"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/pangenome/hprc-grch38/genes/HG00097.1.genes.bed.gz",
    "csi": true
  }
}
```

The graph track reads the same walk file through `GfaTabixAdapter`, here the
CHM13 graph's:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "hprc_walks_chm13",
  "name": "HPRC v2.1 haplotype walks",
  "assemblyNames": ["hs1"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://example.com/graphs/hprc-v2.1-mc-chm13.CHM13",
    "assemblyNameToPanSN": { "hs1": "CHM13" },
    "defaultHaplotypes": [
      "HG00097#1",
      "HG00099#1",
      "HG00128#1",
      "HG00133#1",
      "HG01109#1",
      "HG01123#1",
      "HG01960#1",
      "HG02055#1"
    ]
  }
}
```

- `assemblyNameToPanSN` maps the assembly name to the walk file's reference
  sample, here `hs1` to `CHM13`
- `defaultHaplotypes` lists the haplotypes the track draws until the reader
  picks others, as `sample#haplotype`, or a bare sample for both of its
  haplotypes

The HPRC tracks built this way open at chr22:20,000,000-20,100,000 on
[hs1, from the CHM13 graph's walk file](https://jbrowse.org/code/jb2/main/?config=test_data/graphgenomeview/hprc.json&session=spec-%7B%22views%22%3A%5B%7B%22type%22%3A%22LinearGenomeView%22%2C%22assembly%22%3A%22hs1%22%2C%22loc%22%3A%22chr22%3A20%2C000%2C000-20%2C100%2C000%22%2C%22tracks%22%3A%5B%22hprc_v2_1_walks_hs1%22%5D%7D%5D%7D)
and
[hg38, from the GRCh38 graph's walk file](https://jbrowse.org/code/jb2/main/?config=https://jbrowse.org/demos/hprc/config.json&session=spec-%7B%22views%22%3A%5B%7B%22type%22%3A%22LinearGenomeView%22%2C%22assembly%22%3A%22hg38%22%2C%22loc%22%3A%22chr22%3A20%2C000%2C000-20%2C100%2C000%22%2C%22tracks%22%3A%5B%22hprc_v2_1_walks%22%5D%7D%5D%7D).

The track menu's **Haplotypes** submenu switches the track between **The track's
default haplotypes**, **Every haplotype in the graph** and **Chosen in Graph
settings...**, whose dialog offers the names from the walk file's header. A
graph view opened from the track draws the same set. Where the graph collapses
the copies of a repeat onto one set of nodes, the track draws a walk through
them where the reference places those nodes.

Two budgets in the
[adapter's config](https://github.com/GMOD/jbrowse-plugin-graphgenomeviewer/blob/main/src/GfaTabixAdapter/configSchema.ts)
set when a window is refused with a notice to zoom in:

- **`walkByteBudget`** caps the compressed bytes a window would fetch from the
  walk file, which its directory gives before any row is read. A tile holds
  every haplotype's rows, so the bytes are the same for any set of haplotypes.
- **`walkStepBudget`** caps the walk steps a window keeps, counting only the
  haplotypes the track draws, so with fewer haplotypes the track can draw a
  wider window.

## Convert the walks to PAF for a synteny view {#walks-as-paf}

The track reads the walk files one window at a time. For a whole-genome synteny
view, a GFA's walks also convert to PAF against the reference walk, one record
per stretch of nodes the two walks share. Convert the walks you want:

<!-- from: scripts/build_hprc_multiway_synteny.sh -->

```bash
curl -fO https://raw.githubusercontent.com/cmdcolin/gfa-to-pairwise-paf/v1.0.0/gfa_to_pairwise_paf.py
# --contig-lengths: each assembly's .fai, since walks omit contig lengths
gzip -dc graph.gfa.gz | python3 gfa_to_pairwise_paf.py --reference GRCh38#0 \
  --queries HG01109#1,HG00099#1 --contig-lengths contigs.fai > graph.paf
```

Index the PAF for JBrowse:

<!-- from: scripts/build_hprc_multiway_synteny.sh -->

```bash
jbrowse make-pif graph.paf --csi --out graph.pif.gz
```

[`build_hprc_multiway_synteny.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_hprc_multiway_synteny.sh)
runs both on the release graph for eight haplotypes, with each haplotype's
contig lengths and CAT genes, and
[its output is hosted](https://jbrowse.org/code/jb2/main/?config=https://jbrowse.org/demos/hprc_multiway/config.json),
one lane per haplotype under GRCh38.

## Index a graph with gfa-to-tabix build {#what-your-graph-can-produce}

The walk files have no bubbles and no tier for whole-chromosome views.
`gfa-to-tabix build` writes those from the graph's segments, with the config
that puts them on tracks.

An **rGFA**, from minigraph or the minigraph stage of Minigraph-Cactus, needs an
output prefix and the assembly name your config uses. Its bubbles come from
`gfatools bubble`, so put `gfatools` on PATH:

```bash
gfa-to-tabix build graph.rgfa.gz -o hprc --assembly hg38
```

A **plain GFA**, from pggb, odgi, vg or base-level Minigraph-Cactus, also needs
the backbone sample. Its bubbles are optional and come from a snarl VCF (vg's
word for a bubble is snarl); without one, `build` writes no bubble file:

- `vg deconstruct -a` writes one record per snarl against the reference path,
  tagged `LV` for its level in the snarl tree, and `pggb -V` writes the same
  file. `gfa-to-tabix bubbles` keeps the `LV=0` records, so the tag has to be
  there.
- The VCF's CHROM must be the assembly's refName, so rename the PanSN path
  (`sample#haplotype#contig`) as the
  [pggb tutorial](/docs/tutorials/pangenome_ecoli#whole-genome-alignment-maf-projection)
  does:

```bash
# RS: name K12 as the reference in the GFA's header line, since vg reads a PanSN
# path as a haplotype's and calls no variants against one. The \t needs GNU sed
sed '1s/$/\tRS:Z:K12/' graph.gfa > graph.ref.gfa
# -P: the start of the reference's path names; the # keeps K12 from also
# matching a strain named K12b, whose genotypes vg would then drop
vg deconstruct -a -P 'K12#' graph.ref.gfa > graph.snarls.vcf
printf 'K12#1#chr\tchr\n' > rename_chrs.tsv
bcftools annotate --rename-chrs rename_chrs.tsv graph.snarls.vcf \
  | bcftools sort -Oz -o graph.snarls.vcf.gz
```

```bash
gfa-to-tabix build graph.gfa -o ecoli --reference K12 --assembly K12 --snarls graph.snarls.vcf.gz
```

On a plain GFA, the command places each segment by walking the paths:

- **`--reference`** takes a sample, an assembly (`HG002#1`) or a path, and makes
  every contig of the assembly it resolves to the reference, walked first at
  rank 0. A bare sample (`GRCh38`) is enough for a haploid reference; for a
  diploid one, name the haplotype, or the command anchors on the sample's first
  haplotype and prints a note naming it.
- **A segment a path reaches twice** takes its position from the first visit, so
  it is drawn as one node and the repeat shows as depth.

At human-chromosome scale, index the SV-resolution rGFA.

The command writes these files beside the prefix:

| file                      | what it holds                                                                                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.graph.bed.gz`           | one row per segment and one per link, filed under reference coordinates for an rGFA and under the segment's coordinate on its source contig for a plain GFA; a link row has both ends in full |
| `.bubbles.bed.gz`         | where haplotypes diverge and rejoin, with each bubble's shortest and longest allele                                                                                                           |
| `.<reference>.walks.gz`   | a plain GFA's walk file, with its `.idx`, which the graph track draws from up close                                                                                                           |
| `.fold10000.graph.bed.gz` | the graph with variants under 10 kb folded into the reference, so a whole chromosome draws; under 50 bp, as `.fold50.graph.bed.gz`, for a pggb graph                                          |
| `.contig.graph.bed.gz`    | an rGFA's segment and link rows under the segment's coordinate on its source contig                                                                                                           |
| `.graph.json`             | a manifest naming the files above and the tier's fold size                                                                                                                                    |
| `.config.json`            | the tracks below, with the plugin entry                                                                                                                                                       |

Each `.bed.gz` gets a tabix index beside it.

To check the index against the graph, query a locus out of it by the graph's
PanSN name for the reference contig:

```bash
tabix hprc.graph.bed.gz 'GRCh38#0#chr1:103,690,000-103,700,000' \
  | awk '$4 == "N"' | head -3
```

```text output
GRCh38#0#chr1	103668404	103713477	N	s653929	95	HG00323#2#CM087328.1	104135607	104135610
GRCh38#0#chr1	103668404	103713477	N	s653930	95	HG00323#2#CM087328.1	104135610	104144685
GRCh38#0#chr1	103668404	103713477	N	s663586	205	HG02723#2#JAHEOT020000031.1	103971922	104013350
```

The `awk` keeps the segment rows, which have `N` in column four where a link row
has `L`. In a segment row, columns one to three give the reference interval the
command filed it under, five the segment id, six its rank (build order), and
seven to nine the segment's contig and span.

- **An empty result** over a tiled reference means the query used the wrong
  name: `chr1` finds nothing where `GRCh38#0#chr1` finds every segment.
- **Backbone rows with no alleles** mean that no genome differs there, or that
  the graph collapsed, as minigraph does with near-identical segmental
  duplications.

### Add the coarse tier for whole-chromosome views {#a-whole-chromosome-the-bubble-tier}

The coarse tier is a copy of the graph with every variant under a threshold
folded into the reference. It keeps each allele whose length, or the reference
it replaces, reaches the threshold, and the way back to the reference from both
of its ends. The graph track folds what it draws the same way at ten of the
linear view's pixels, so zooming out onto the tier keeps every loop the fine cut
drew. The threshold is in the file name, 10,000 bp by default; `--tier` sets it.
A pggb graph defaults to 50, since its reference passes some segments twice and
the track can't fold the walks of such a graph. Without a tier, the graph track
cuts at most 5 Mb of segments and asks you to zoom in past that.

## Add the tier and the bubbles to the graph track {#the-two-indexes-a-graph-track-reads}

The graph track still reads the walk file. Its adapter's `coarse` names the
tier, with the threshold it was folded at, `foldBelowBp`; the track draws the
tier past a tenth of that in bp per pixel, or past `aboveBpPerPx` where `coarse`
sets it:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "hprc_graph",
  "name": "hprc graph",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://example.com/graphs/hprc-v2.1-mc-grch38.GRCh38",
    "assemblyNameToPanSN": { "hg38": "GRCh38" },
    "coarse": {
      "uri": "https://example.com/graphs/hprc.fold10000",
      "format": 2,
      "foldBelowBp": 10000
    }
  }
}
```

`build` writes the bubble tracks and the plugin entry into
`<prefix>.config.json`, here `hprc.config.json`. Merge its `plugins` entry and
its bubble tracks into your own config, then run `jbrowse validate config.json`,
which reports a misspelled or undeclared slot JBrowse otherwise ignores.

The bubble tracks draw the bubbles as a row and each bubble's segment count as a
bar. Below, they are over the _CFHR3_ and _CFHR1_ genes, which many haplotypes
lack, at `chr1:196,740,001-196,900,000`:

<Figure caption="The two bubble tracks, the haplotypes with a deletion of CFHR genes, and the graph, whose arc passes over the deleted genes, CFHR3 (blue) and CFHR1 (red)." src="/img/pangenome/prepare_graph_bubbles.png" />

To open it, click **Open or rebuild this view** under the figure, then **Open in
JBrowse Web**. The bubble tracks there are **HPRC release 2 bubbles** and **HPRC
release 2 graph: variability (segments per bubble)**.

A bubble says that haplotypes differ at a place, not which haplotypes. The track
**CFHR deletions in 464 haplotypes, called from the assemblies** says which. Its
calls are not the graph's, since
[HPRC's own calls](/docs/tutorials/pangenome_hprc#limits) mix two deletions
here.

## Record which haplotypes pass through each segment {#which-haplotypes-walk-each-segment}

The rank in an rGFA is build order, so it names the first assembly a segment
came from. The full list of haplotypes whose paths pass through each segment
comes from one of two sources.

With the **assemblies**, map each one back through the graph, the reference
included, and read the path it takes. Each call file's name, minus `.call.bed`,
becomes that sample's row label. Name the reference's file after its PanSN
sample (`TAIR10` for contigs named `TAIR10#1#Chr1`), since `gfa-to-tabix paths`
drops `<that name>#` from the contig names:

```bash
# --call: the path this sample takes through every bubble, one line per
#   `gfatools bubble` line, in the same order for every sample
# -xasm: the assembly-to-graph preset
# -c: base-level alignment, which --call reads
minigraph -cxasm --call -t 8 graph.rgfa.gz TAIR10.pansn.fa > TAIR10.call.bed
minigraph -cxasm --call -t 8 graph.rgfa.gz sample.pansn.fa > sample.call.bed
```

[`gfa-to-tabix paths`](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/subcommands.md#paths)
joins the call files, the reference's first, into one tabix-indexed row per
bubble per sample:

```bash
gfa-to-tabix paths -o graph.paths TAIR10.call.bed sample.call.bed
```

The file loads as a feature track with one row per haplotype, partitioned on
`strain`. The `itemRgb` column holds each block's color by class, so the track
needs no color config:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "graph_paths",
  "name": "graph: each haplotype's allele at every bubble",
  "assemblyNames": ["TAIR10"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "graph.paths.bed.gz",
    "disableGeneHeuristic": true
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": { "field": "strain" }
    }
  ]
}
```

The arabidopsis pangenome config includes one such file as the track
`arabidopsis_minigraph_paths`, and the graph's bubbles as
`arabidopsis_minigraph_bubbles`. The figure at the top of the page shows both at
_RPS5_. Open the paths over _FLC_ at `Chr5:3,173,000-3,182,000`, under
`TAIR10_genes`:

<Figure caption="The 1001 Genomes+ minigraph paths over FLC, one row per accession. Across the large bubble in FLC's first intron, ET-86.4 and Tnz-1 take the deletion (dark grey) while the others carry the reference's sequence (light grey). Teal marks a substitution, magenta an insertion." src="/img/pangenome/prepare_graph_paths.png" />

With a **plain GFA**, such as pggb's, `build` records the haplotypes whose paths
pass through each segment while it reads the paths, as an `SB:H:` bitmask over
the haplotypes the file's `#samples` header lists. The track below is for such a
build, indexed against K12.

- The node panel lists them as `samples`; a track reads them as
  `feature.samples` and their count as `feature.sampleCount`.
- **Color by → Attribute...** with `sampleCount` gives each count a separate
  color.
- For more than a handful of haplotypes, **Advanced → Edit plot...** in the
  track menu takes a ramp, here red for a segment on one haplotype to grey for a
  segment on most. The track config below sets it:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "graph_haplotypes_per_segment",
  "name": "graph: haplotypes per segment",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "uri": "ecoli",
    "format": 2
  },
  "displayDefaults": {
    "encoding": {
      "color": {
        "field": "sampleCount",
        "scale": {
          "type": "linear",
          "domainMin": 1,
          "range": ["#e31a1c", "#bdbdbd"]
        },
        "legend": { "title": "Haplotypes" }
      }
    }
  }
}
```

The count is per haplotype (`HG002.1`), so a diploid sample's two copies count
separately.

## Reproduce it end to end

`gfa-to-tabix build` builds the bubbles and the tier, with the tools under
[Prerequisites](#prerequisites). It:

- places every segment on a genome: an rGFA holds each position in tags on the
  segment, and for a plain GFA the command follows the backbone's paths first,
  then places each remaining segment on the first other haplotype whose path
  passes through it
- finds the bubbles, with `gfatools bubble` on an rGFA or from the snarl VCF on
  a plain GFA, and folds the graph into the tier
- writes the manifest and the config that list those files

```bash
gfa-to-tabix build hprc-v2.1-mc-grch38.sv.gfa.gz -o hprc --assembly hg38
```

To rebuild the coarse tier alone, at another threshold, run
[`gfa-to-tabix fold`](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/subcommands.md#fold):

```bash
gfa-to-tabix fold hprc-v2.1-mc-grch38.sv.gfa.gz --below 10000 -o hprc.fold10000
```

The walk files come from the commands under
[Index haplotype walks with gfa-to-tabix](#haplotype-walks-tabix).

## See also

- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/pangenome_ecoli)
- [](/docs/tutorials/pangenome_cactus)
- [](/docs/user_guides/graph_genome_view)

## External links

- Li H.
  [The rGFA format](https://github.com/lh3/gfatools/blob/master/doc/rGFA.md) and
  [gfatools](https://github.com/lh3/gfatools): the `SN`/`SO`/`SR` tags and the
  bubble calls.
- [gfa-to-tabix's walk format](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/walks-format.md):
  the rows `--walks` writes.
- [gfa-to-tabix and gbz-base compared](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/comparison.md):
  what each holds, sizes and requests on HPRC v2.1.
- [ggbandage](https://github.com/GMOD/ggbandage) and
  [ggtubemap](https://github.com/GMOD/ggtubemap): R packages that draw a region
  of a walk file as ggplot2 layers.
- [panbandage](https://gmod.org/panbandage/)

## Citations

- [HPRC release 2](https://doi.org/10.64898/2026.07.21.739710), the worked
  example here.

[^walks-cost]:
    On a shared 24-core machine `gfa-to-tabix` took 90 minutes and 8 GB of
    memory for GRCh38's 1.6 GB walk file, and 50 minutes and 9 GB for CHM13's
    1.8 GB.
