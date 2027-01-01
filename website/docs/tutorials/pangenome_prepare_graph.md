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
the links between them. Placed on a reference genome, it shows where the genomes
differ and which genome has which version.

Below are 27 _Arabidopsis thaliana_ assemblies at the disease resistance gene
_RPS5_, which about half of them lack.

<Figure caption="RPS5, in red, over the graph's bubbles, the places where its genomes differ, each labeled with its shortest and longest version. In the rows, one per accession, black is a deletion at that bubble, blue an insertion and pale the same as TAIR10." src="/img/pangenome/prepare_graph_rps5.png" />

A graph of many genomes is too large to load whole. `gfa-to-tabix` cuts it into
indexed files that JBrowse reads one window at a time. The examples use HPRC
release 2's human graph, with _E. coli_ and _Arabidopsis_ graphs where a step
needs input the human graph lacks. We:

- install the GraphGenomeView plugin
- index each haplotype's walk, its path through the graph, and load the walks as
  a graph and as one lane per haplotype, with genes
- align the assemblies and stack them as synteny rows, beside the graph's own
  alignment of them
- index the bubbles, and a copy of the graph without its small variants, the
  coarse tier, for whole-chromosome views
- show which haplotypes pass through each segment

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
- for [the synteny rows](#assemblies-as-rows):
  [`minimap2`](https://github.com/lh3/minimap2), `samtools` and the
  [JBrowse CLI](/docs/cli) for `make-pif`, and `python3` for
  [the graph's own alignment](#walks-as-paf)

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,bcftools,gfa-to-tabix@6.9.0+,gfatools,minigraph,vg,minimap2,samtools,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install tabix bcftools minimap2 samtools
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib bcftools gfatools minigraph \
  vg minimap2 samtools
# any platform
# gfa-to-tabix 6.9.0 or later
cargo install gfa-to-tabix
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,bcftools,gfa-to-tabix@6.9.0+,gfatools,minigraph,vg,minimap2,samtools,jbrowse-cli -->

## Download the data

The input is [HPRC release 2](https://doi.org/10.64898/2026.07.21.739710)'s
Minigraph-Cactus graphs. The walk files come from the base-level GFAs, which
have every variant down to single bases. The bubbles and the coarse tier come
from the rGFA, which has the structural variants alone:

```bash
B=https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38
# base-level GFA with every haplotype's walk, 64 GB
wget -c $B.gfa.gz
# the same graph before unaligned sequence was clipped, to list the gaps in the
# assemblies from, 71 GB
wget -c $B.full.gfa.gz
# SV-resolution rGFA, 0.8 GB
wget -c $B.sv.gfa.gz
C=https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-chm13/hprc-v2.1-mc-chm13
# both graphs built on T2T-CHM13, for walks on hs1, 66 GB and 71 GB
wget -c $C.gfa.gz
wget -c $C.full.gfa.gz
```

<details>
<summary>Other files (no download needed)</summary>

| What it is                         | File                                                    |
| ---------------------------------- | ------------------------------------------------------- |
| The finished files, for comparison | [README.txt](https://jbrowse.org/demos/hprc/README.txt) |

</details>

## If you have no graph yet {#which-graph-builder}

To build a graph from your own assemblies, pick a builder in
[](/docs/tutorials/pangenome_cactus#which-graph-builder) and follow its page,
which makes these tracks too.

## Install the GraphGenomeView plugin

GraphGenomeView needs JBrowse 5. Install it from the
[plugin store](/docs/user_guides/plugin_store):

- **JBrowse Web:** **Tools → Plugin store**
- **JBrowse Desktop:** **Global plugins...** on the start screen

A config with graph tracks loads the plugin with the entry below. `storePlugin`
picks the build for the JBrowse reading the config, and `esmUrl` is the fallback
when the store cannot be read
([configuring plugins](/docs/config_guides/plugins)).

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

Your file decides which sections apply:

| Your file                                             | What it gives                                                                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Base-level GFA with W lines                           | the walk files below, and [the graph's own alignment](#walks-as-paf)                                                                                         |
| GBZ                                                   | the same, from the GFA that `vg convert -f graph.gbz` writes                                                                                                 |
| rGFA, from minigraph                                  | [bubbles and the coarse tier](#what-your-graph-can-produce)                                                                                                  |
| rGFA and its assemblies                               | also [each haplotype's allele at every bubble](#which-haplotypes-walk-each-segment), and [walk files](/docs/tutorials/pangenome_celegans#make-the-walk-file) |
| Plain GFA with paths, and a snarl VCF for the bubbles | [the `build` tracks](#what-your-graph-can-produce), and [the haplotypes on each segment](#which-haplotypes-walk-each-segment)                                |

[Rows from `minimap2`](#assemblies-as-rows) need the assemblies alone, whatever
your graph file is.

A **walk** is one haplotype's route through the graph. `gfa-to-tabix --walks`
writes every walk to one file per reference, cut into pieces by position, so
JBrowse reads the pieces in view. A haplotype that skips a deletion is found
from inside the deletion too.

Index the GRCh38 graph against GRCh38:[^walks-cost]

```bash
# the gaps in the assemblies, runs of 10 N or more
gfa-to-tabix gaps hprc-v2.1-mc-grch38.full.gfa.gz -o grch38.gaps.bed
# --refs: the reference sample whose coordinates the walk file is in
# --gaps: a walk stops at each gap, and the walk file marks the gap
gfa-to-tabix hprc-v2.1-mc-grch38.gfa.gz --walks --refs GRCh38 \
  --gaps grch38.gaps.bed -o hprc-v2.1-mc-grch38
```

A run of N is a gap in an assembly, where the sequence is unknown. Without
`--gaps`, a track can draw the reference across a gap as deleted. If the list
comes out empty, leave `--gaps` out. For a Minigraph-Cactus graph of your own,
`cactus-pangenome --gfa clip full` writes both GFAs.

For a track on T2T-CHM13, index the CHM13-built graph. Its reference passes no
node twice, so every step is placed exactly:

```bash
gfa-to-tabix gaps hprc-v2.1-mc-chm13.full.gfa.gz -o chm13.gaps.bed
gfa-to-tabix hprc-v2.1-mc-chm13.gfa.gz --walks --refs CHM13 \
  --gaps chm13.gaps.bed -o hprc-v2.1-mc-chm13
```

Each sample in `--refs` gets two files, `<prefix>.<sample>.walks.gz` and its
index, `<prefix>.<sample>.walks.gz.idx`. `gzip -dc` prints a walk file as text,
whose rows
[the format's page](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/walks-format.md)
explains.

The track below opens as one lane per haplotype, with the graph as a second
display:

- **`walksUri`** is the walk file's address without `.walks.gz`. Give it in
  full, since JBrowse does not resolve a relative one against `config.json`. For
  a file beside `config.json`, use `walksLocation` and `walksIndex` instead, as
  `{ "uri": "my_graph.GRCh38.walks.gz" }` and the same name with `.idx`.
- **`assemblyNames`** lists the reference, then an assembly for each haplotype,
  with its `sample#haplotype` name as an alias
  ([how to declare one](/docs/user_guides/graph_genome_view#from-a-node-back-to-a-genome)).
- **`assemblyNameToPanSN`** gives the reference's name in the graph, since the
  reference has no such alias.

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

The lanes are aligned at the nodes a walk shares with the reference walk, so the
track needs no sequence beyond the walk file.

### Add the walks for whole-chromosome views {#walks-for-wide-views}

A track that reads the walk file alone asks you to zoom in past a few Mb.
`gfa-to-tabix events` writes a second, much smaller file from it, with each
haplotype's walk less its changes under 1,000 bp:

```bash
# writes my_graph.GRCh38.walks.gz.events.gz and its index
gfa-to-tabix events my_graph.GRCh38.walks.gz
```

Name it in the adapter, beside `walksUri`, as
`"eventsLocation": { "uri": "my_graph.GRCh38.walks.gz.events.gz" }`. The lanes
and the graph then draw over a whole chromosome. For HPRC's 464 haplotypes the
file is 23 MB, where the walk file is 1.6 GB, and chromosome 1 takes a few
seconds. A pggb graph can't have one, since its reference passes some segments
twice.

### Open HPRC's graph and the rows read from it {#hprc-graph-and-rows}

HPRC release 2's walk file is hosted. This session draws eight haplotypes from
it at the CFHR genes, as rows over the graph. The last four lack _CFHR3_ and
_CFHR1_.

Rows read from the graph can place near-identical genes wrongly, as
[the HPRC tutorial](/docs/tutorials/pangenome_hprc#limits) shows at this
cluster.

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

A graph file has no genes, so the graph and the lanes read gene tracks. The
graph outlines each exon in gold along the reference's path, with the gene's
name beside it, from the reference assembly's gene track:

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

A lane draws the genes annotated on that haplotype. For each haplotype with an
annotation, add an assembly aliased `sample#haplotype` and a gene track on it:

- The annotation is a GFF3 or BED12 in that assembly's contig names, sorted and
  indexed with tabix.
- [Liftoff](https://github.com/agshumate/Liftoff) or
  [CAT](https://github.com/ComparativeGenomicsToolkit/Comparative-Annotation-Toolkit)
  makes one from the reference's annotation. The
  [C. elegans page](/docs/tutorials/pangenome_celegans#lane-genes) runs Liftoff.
- The graph names a node off the reference from the annotation of the haplotype
  it came from.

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

### Draw the graph alone

A track with only the graph reads a walk file through `GfaTabixAdapter`, here
the CHM13 graph's:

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

- `assemblyNameToPanSN` maps the assembly `hs1` to the walk file's reference
  sample, `CHM13`
- `defaultHaplotypes` lists the haplotypes to draw at first, as
  `sample#haplotype`, or a bare sample for both of its haplotypes

HPRC's tracks built this way open at chr22:20,000,000-20,100,000 on
[hs1, from the CHM13 graph's walk file](https://jbrowse.org/code/jb2/main/?config=test_data/graphgenomeview/hprc.json&session=spec-%7B%22views%22%3A%5B%7B%22type%22%3A%22LinearGenomeView%22%2C%22assembly%22%3A%22hs1%22%2C%22loc%22%3A%22chr22%3A20%2C000%2C000-20%2C100%2C000%22%2C%22tracks%22%3A%5B%22hprc_v2_1_walks_hs1%22%5D%7D%5D%7D)
and
[hg38, from the GRCh38 graph's walk file](https://jbrowse.org/code/jb2/main/?config=https://jbrowse.org/demos/hprc/config.json&session=spec-%7B%22views%22%3A%5B%7B%22type%22%3A%22LinearGenomeView%22%2C%22assembly%22%3A%22hg38%22%2C%22loc%22%3A%22chr22%3A20%2C000%2C000-20%2C100%2C000%22%2C%22tracks%22%3A%5B%22hprc_v2_1_walks%22%5D%7D%5D%7D).

The track menu's **Haplotypes** submenu offers:

- **The track's default haplotypes**
- **Every haplotype in the graph**
- **Chosen in Graph settings...**, whose dialog lists the names in the walk file

A graph view opened from the track draws the same set. Where the graph collapses
the copies of a repeat onto one set of nodes, the track draws a walk through
them where the reference places those nodes.

Past either of two budgets in the
[adapter's config](https://github.com/GMOD/jbrowse-plugin-graphgenomeviewer/blob/main/src/GfaTabixAdapter/configSchema.ts),
the track asks you to zoom in:

- **`walkByteBudget`** caps the compressed bytes a window fetches. These are the
  same for any set of haplotypes, since the file keeps all of them together.
- **`walkStepBudget`** caps the walk steps of the haplotypes drawn, so drawing
  fewer haplotypes allows a wider window.

## Stack the assemblies as synteny rows {#assemblies-as-rows}

The walk track shows how the graph lines the haplotypes up. Aligning the
assemblies themselves gives a second set of rows that does not depend on the
graph, so use it to check a gene that has near-identical copies.

You need the FASTA of the reference and of each assembly.
[HPRC's index](https://raw.githubusercontent.com/human-pangenomics/hprc_intermediate_assembly/main/data_tables/assemblies_release2_v1.0.index.csv)
lists its assemblies. Below, `HG00235.2.fa` and `HG03050.2.fa` are haplotype 2
of two people, unzipped.

Name every sequence `sample#haplotype#contig`, with the sample and haplotype
names your graph uses, so the alignments can share one file. HPRC's assemblies
have such names already. Rename the reference, and any assembly of your own that
lacks them:

```bash
# GRCh38#0 is the reference's sample and haplotype
sed 's/^>/>GRCh38#0#/' hg38.fa > GRCh38.fa
```

Align each assembly to the reference:

<!-- from: scripts/build_bovine_lanes.sh -->

```bash
# -x asm20: the preset for assemblies up to about 5% apart
# -c: write the base-level alignment, which JBrowse draws indels from
# --eqx: tell matching bases from mismatches in it
# --secondary=no: leave out a stretch's second-best matches, which would draw as
#   extra ribbons
# -t: each thread aligns one contig, so if memory runs out, lower it
minimap2 -c --eqx -x asm20 --secondary=no -t 8 GRCh38.fa HG00235.2.fa > HG00235.2.paf
minimap2 -c --eqx -x asm20 --secondary=no -t 8 GRCh38.fa HG03050.2.fa > HG03050.2.paf
```

Index the alignments, so JBrowse fetches only the region in view:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
cat HG00235.2.paf HG03050.2.paf > haplotypes.paf
jbrowse make-pif haplotypes.paf --out haplotypes.pif.gz --csi
```

JBrowse needs each haplotype's sequence names and lengths, without the sample
and haplotype in front. Do the same for `HG03050.2`:

```bash
samtools faidx HG00235.2.fa
cut -f1,2 HG00235.2.fa.fai | sed 's/^.*#//' > HG00235.2.chrom.sizes
```

```json addassembly
{ "name": "HG00235.2", "uri": "HG00235.2.chrom.sizes" }
```

Then load the PIF. `assemblyNameToPanSN` gives each assembly's name in the
alignments, and `hg38` is the reference, loaded from `hg38.fa` under its own
sequence names:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "haplotypes_vs_grch38",
  "name": "Haplotypes vs GRCh38 (minimap2)",
  "assemblyNames": ["hg38", "HG00235.2", "HG03050.2"],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "haplotypes.pif.gz",
    "csi": true,
    "assemblyNames": ["hg38", "HG00235.2", "HG03050.2"],
    "assemblyNameToPanSN": {
      "hg38": "GRCh38#0",
      "HG00235.2": "HG00235#2",
      "HG03050.2": "HG03050#2"
    }
  },
  "displays": [{ "type": "MultiWaySyntenyDisplay" }]
}
```

Open `hg38` in a linear genome view and turn the track on. Each haplotype is a
row under the reference.

Where a gene has near-identical copies, `minimap2` can pair either one. To count
copies, align the gene's sequence to each assembly, since an annotation lifted
from GRCh38 can miss one. To compare the haplotypes with each other as well,
[align every genome to every other](/docs/tutorials/synteny_visualization#align-every-strain-in-one-run).

### Draw the graph's own alignment {#walks-as-paf}

The walk track reads one window of the graph at a time. For a whole-genome view
of the graph's alignment, convert the walks to PAF. Each record is a stretch of
nodes that a haplotype's walk shares with the reference's. `graph.gfa.gz` is
your base-level GFA:

<!-- from: scripts/build_hprc_multiway_synteny.sh -->

```bash
curl -fO https://raw.githubusercontent.com/cmdcolin/gfa-to-pairwise-paf/v1.0.0/gfa_to_pairwise_paf.py
# --contig-lengths: the queries' .fai files joined with cat, since walks omit
# contig lengths
# --chrom-sizes-dir: write sizes/HG00235.2.chrom.sizes and one for each query
cat HG00235.2.fa.fai HG03050.2.fa.fai > contigs.fai
gzip -dc graph.gfa.gz | python3 gfa_to_pairwise_paf.py --reference GRCh38#0 \
  --queries HG00235#2,HG03050#2 --contig-lengths contigs.fai \
  --chrom-sizes-dir sizes > graph.paf
```

Index the PAF for JBrowse:

<!-- from: scripts/build_hprc_multiway_synteny.sh -->

```bash
jbrowse make-pif graph.paf --csi --out graph.pif.gz
```

Copy the track above, with `graph.pif.gz` as its `uri` and a new `trackId` and
`name`. If you skipped the `minimap2` rows, load each haplotype from `sizes/`.

<Figure caption="HG00235.2 (upper row) and HG03050.2 (lower row) at the C4 genes, from the graph's walks (top) and from minimap2 (bottom). The ribbons above a row join it to GRCh38, not to the row above it." src="/img/pangenome/prepare_graph_c4_walks_minimap2.png" />

A graph can pair a gene with the wrong one of its near-identical copies, as
HPRC's does here:

- **Top, from the walks:** both rows have wide gaps over _C4A_ and _C4B_, as if
  each haplotype had lost one 33 kb stretch and gained another. Neither assembly
  has such a change.
- **Bottom, from `minimap2`:** HG00235.2 joins GRCh38 across the whole window.
  The notch above HG03050.2 is a 6.4 kb viral insertion in GRCh38's _C4B_ that
  this haplotype lacks.

[`build_hprc_multiway_synteny.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_hprc_multiway_synteny.sh)
runs the conversion and the indexing on the release graph for eight haplotypes.
[Its output](https://jbrowse.org/code/jb2/main/?config=https://jbrowse.org/demos/hprc_multiway/config.json)
draws one lane per haplotype under GRCh38, with each haplotype's CAT genes.

## Index a graph with gfa-to-tabix build {#what-your-graph-can-produce}

`gfa-to-tabix build` writes the bubbles, the coarse tier for whole-chromosome
views, and a config with their tracks. At human-chromosome scale, index the
SV-resolution rGFA.

An **rGFA**, from minigraph or the minigraph stage of Minigraph-Cactus, is a GFA
whose tags place each segment on a genome. It needs an output prefix and the
assembly name your config uses. Put `gfatools` on PATH, since `build` runs
`gfatools bubble` for the bubbles:

```bash
gfa-to-tabix build graph.rgfa.gz -o hprc --assembly hg38
```

A **plain GFA**, from pggb, odgi, vg or base-level Minigraph-Cactus, also needs
the reference sample. Its bubbles are optional and come from a VCF of snarls,
vg's word for bubbles:

- `vg deconstruct -a` writes one record per snarl, tagged `LV` for its level in
  the snarl tree. `pggb -V` writes the same file. `build` keeps the `LV=0`
  records, so the tag has to be there.
- The VCF's CHROM must be the assembly's refName, so `bcftools` renames the
  PanSN path (`sample#haplotype#contig`), as the
  [pggb tutorial](/docs/tutorials/pangenome_ecoli#whole-genome-alignment-maf-projection)
  does.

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

Rebuild a bubble file made this way before gfa-to-tabix 6.6.1, which marked many
SNPs as inversions.

On a plain GFA, `build` places each segment by walking the paths, the
reference's first, then the other haplotypes':

- **`--reference`** takes a sample, an assembly (`HG002#1`) or a path. A bare
  sample (`GRCh38`) is enough for a haploid reference. For a diploid one, name
  the haplotype, or the command takes the first and prints a note naming it.
- **A segment a path reaches twice** is placed at the first visit, so it is
  drawn as one node and the repeat shows as depth.

The command writes these files beside the prefix:

| file                      | what it holds                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `.graph.bed.gz`           | one row per segment and per link, by reference position for an rGFA and by position on the source contig for a plain GFA |
| `.bubbles.bed.gz`         | where haplotypes diverge and rejoin, with each bubble's shortest and longest allele                                      |
| `.<reference>.walks.gz`   | a plain GFA's walk file, with its `.idx`                                                                                 |
| `.fold10000.graph.bed.gz` | the [coarse tier](#a-whole-chromosome-the-bubble-tier), or `.fold50.graph.bed.gz` for a pggb graph                       |
| `.contig.graph.bed.gz`    | an rGFA's segment and link rows by position on the source contig                                                         |
| `.graph.json`             | a manifest naming the files above and the tier's fold size                                                               |
| `.config.json`            | the tracks below, with the plugin entry                                                                                  |

Each `.bed.gz` gets a tabix index beside it.

To check the index, query a locus by the graph's PanSN name for the reference
contig. The `awk` keeps segment rows (`N`) and drops link rows (`L`):

```bash
tabix hprc.graph.bed.gz 'GRCh38#0#chr1:103,690,000-103,700,000' \
  | awk '$4 == "N"' | head -3
```

```text output
GRCh38#0#chr1	103668404	103713477	N	s653929	95	HG00323#2#CM087328.1	104135607	104135610
GRCh38#0#chr1	103668404	103713477	N	s653930	95	HG00323#2#CM087328.1	104135610	104144685
GRCh38#0#chr1	103668404	103713477	N	s663586	205	HG02723#2#JAHEOT020000031.1	103971922	104013350
```

| column | what it holds                                         |
| ------ | ----------------------------------------------------- |
| 1-3    | the reference interval the segment is filed under     |
| 5      | the segment id                                        |
| 6      | the segment's rank (build order), 0 for the reference |
| 7-9    | the segment's contig and span                         |

- **An empty result** where the reference has segments means the query used the
  wrong name: `chr1` finds nothing, and `GRCh38#0#chr1` finds every segment.
- **Backbone rows with no alleles** mean that no genome differs there, or that
  the graph collapsed, as minigraph does with near-identical segmental
  duplications.

### Add the coarse tier for whole-chromosome views {#a-whole-chromosome-the-bubble-tier}

A track with [an events file](#walks-for-wide-views) draws the haplotypes' walks
when zoomed out. The coarse tier is for a graph that has none, and for a drawing
without walks in it, such as a tube map.

The coarse tier is a copy of the graph with every variant under a threshold
folded into the reference. An allele stays where its length, or the reference it
replaces, reaches the threshold.

- **The default threshold** is 10,000 bp, or 50 for a pggb graph, whose
  reference passes some segments twice. `--tier` sets it, and the file name
  states it.
- **Zooming out onto the tier** keeps every loop already drawn, since the track
  folds variants under ten pixels in the same way. It can't fold the walks of a
  pggb graph.
- **Without a tier**, the track draws at most 5 Mb of segments and asks you to
  zoom in past that.

## Add the tier and the bubbles to the graph track {#the-two-indexes-a-graph-track-reads}

The adapter's `coarse` names the tier and the threshold it was folded at,
`foldBelowBp`. The track reads the walk file up close, and the tier past a tenth
of that threshold in bp per pixel, or past `aboveBpPerPx` where `coarse` sets
it:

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

`build` writes the bubble tracks and the plugin entry to `hprc.config.json`.
Merge both into your own config, then run `jbrowse validate config.json`, which
reports a misspelled or undeclared slot that JBrowse otherwise ignores.

Below, the bubbles are over the _CFHR3_ and _CFHR1_ genes, which many haplotypes
lack, at `chr1:196,740,001-196,900,000`. **HPRC release 2 bubbles** draws them
as a row, and **HPRC release 2 graph: variability (segments per bubble)** draws
each bubble's segment count as a bar:

<Figure caption="From the top: the bubbles, the number of segments in each, the haplotypes with a deletion of CFHR genes in teal, and the graph. Its arc passes over the deleted genes, CFHR3 (blue) and CFHR1 (red)." src="/img/pangenome/prepare_graph_bubbles.png" />

To open it, click **Open or rebuild this view** under the figure, then **Open in
JBrowse Web**.

A bubble marks a place where haplotypes differ, but not which ones do. For that,
the figure has the track **CFHR deletions in 464 haplotypes, called from the
assemblies**. It does not use the graph's calls, since
[HPRC's own calls](/docs/tutorials/pangenome_hprc#limits) mix two deletions
here.

## Record which haplotypes pass through each segment {#which-haplotypes-walk-each-segment}

An rGFA's rank names only the first assembly a segment came from. The full list
of haplotypes on each segment comes from the assemblies or from a plain GFA's
paths.

### From the assemblies {#alleles-from-assemblies}

Map each assembly back through the graph, the reference included, and read the
path it takes. The file names matter:

- Each name, minus `.call.bed`, becomes that sample's row label.
- The reference's file is named after its PanSN sample (`TAIR10` for contigs
  named `TAIR10#1#Chr1`), since `gfa-to-tabix paths` drops `<that name>#` from
  the contig names.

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

The file loads as a feature track with one row per `strain`. Its `itemRgb`
column colors each block by class, so the track needs no color config:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "graph_paths",
  "name": "graph: each haplotype's allele at every bubble",
  "assemblyNames": ["TAIR10"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "graph.paths.bed.gz",
    "geneHeuristic": { "enabled": false }
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": { "field": "strain" }
    }
  ]
}
```

The arabidopsis pangenome config has such a file as the track
`arabidopsis_minigraph_paths`, and the bubbles as
`arabidopsis_minigraph_bubbles`. The figure at the top of the page shows both at
_RPS5_. Open the paths over _FLC_ at `Chr5:3,173,000-3,182,000`, under
`TAIR10_genes`:

<Figure caption="The minigraph paths over FLC, one row per accession and one column per bubble: the reference's sequence in light grey, deletions in dark grey, substitutions in teal and insertions in magenta. The widest bubble is in FLC's first intron, where ET-86.4 and Tnz-1 have a deletion." src="/img/pangenome/prepare_graph_paths.png" />

### From a plain GFA's paths {#haplotypes-from-paths}

`build` records the haplotypes on each segment of a plain GFA, such as pggb's,
in an `SB:H:` bitmask over the haplotypes in the file's `#samples` header. The
track below reads the K12 index built above:

- The node panel lists the haplotypes as `samples`. A track reads them as
  `feature.samples` and their count as `feature.sampleCount`.
- **Color by → Attribute...** with `sampleCount` gives each count a separate
  color.
- For more than a handful of haplotypes, use a ramp, from **Advanced → Edit
  plot...** in the track menu or from the config. This one runs from red for a
  segment on one haplotype to grey for a segment on most:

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

The walk files come from the commands under
[Index haplotype walks with gfa-to-tabix](#haplotype-walks-tabix). `build` makes
the bubbles, the coarse tier and the config from the release rGFA:

```bash
gfa-to-tabix build hprc-v2.1-mc-grch38.sv.gfa.gz -o hprc --assembly hg38
```

To rebuild the coarse tier alone, at another threshold, run
[`gfa-to-tabix fold`](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/subcommands.md#fold).
`--drop-n-skips` leaves out links across assembly gaps, as `build` does; the
track would draw them as deletions:

```bash
gfa-to-tabix fold hprc-v2.1-mc-grch38.sv.gfa.gz --below 10000 --drop-n-skips -o hprc.fold10000
```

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
    1.8 GB. Listing the gaps of the CHM13 graph took 43 minutes and 3 GB.
