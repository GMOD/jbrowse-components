---
title: Pangenome (mouse)
description:
  Open the mouse strain pangenome, read the C57BL/6J Nnt deletion against a
  reference that is itself C57BL/6J, then rank the graph's bubbles by segment
  count
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

C57BL/6J mice lack exons 7 to 11 of _Nnt_, an in-frame deletion that removes the
protein and makes the strain glucose intolerant
([Freeman et al. 2006](https://doi.org/10.2337/db06-0358)). The GRCm39 reference
is itself C57BL/6J, so in a `minigraph` graph of mouse strains built on GRCm39
the deletion appears as an insertion that the other strains carry. The mouse
strain pangenome is that graph, built from inbred and wild-derived strain
assemblies, most of them from
[Helmy et al. (2026)](https://doi.org/10.1016/j.xgen.2025.101074), plus
telomere-to-telomere builds of C57BL/6J and CAST/EiJ from the same EMBL-EBI
project. We:

- open the graph track with bubble halos at _Nnt_, then the liftOver lanes that
  show which strains have the deleted exons
- rank the graph's bubbles, the regions where the strains' paths split and
  rejoin, by segment count, and open the top one, at _Dock2_
- load the graph and its bubbles as tracks on mm39 in your own JBrowse
- build the mouse graph from strain assemblies of your own

The first two start from the mouse graph page on
[genomes.jbrowse.org](https://genomes.jbrowse.org/pangenomes/mouse), which
launches the JBrowse 5 development build until JBrowse 5 ships.

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- the GraphGenomeView plugin, for the `GraphTrack` below. In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store); the
  [portal page](https://genomes.jbrowse.org/pangenomes/mouse) already loads it
- [`samtools`](https://www.htslib.org/) and htslib (`bgzip`, `tabix`), to
  extract each chromosome and index the files
- [`minigraph`](https://github.com/lh3/minigraph), to build a graph like this
  one
- [`gfatools`](https://github.com/lh3/gfatools), for the graph's bubbles
- [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix) 5.2.0 or later, for the
  walk file and the coarse tier

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,minigraph,gfatools,gfa-to-tabix -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib minigraph gfatools
# any platform
cargo install gfa-to-tabix
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,minigraph,gfatools,gfa-to-tabix -->

## The data

The reference is UCSC's mm39 and the strains are the Mouse Genomes Project
assemblies plus T2T builds of C57BL/6J and CAST/EiJ, as UCSC GenArk rehosts
them.

Nothing to download: the track configs below read the index files by URL, and
the ranking step streams the bubbles file.
[Build the mouse graph](#build-the-mouse-graph) builds the files for strains of
your own.

<details>
<summary>The files</summary>

| What it is                                                                         | File                                                                                                                                 |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Mm39 (GRCm39)                                                                      | [mm39.fa.gz](https://hgdownload.soe.ucsc.edu/goldenPath/mm39/bigZips/mm39.fa.gz)                                                     |
| The strain assemblies, one GenArk folder per GenBank accession                     | [GCA/](https://hgdownload.soe.ucsc.edu/hubs/GCA/)                                                                                    |
| Each strain's walk through the graph, filed by its place on mm39                   | [mouse-mm39-minigraph.mm39.walks.gz](https://jbrowse.org/demos/mouse_pangenome/mouse-mm39-minigraph.mm39.walks.gz)                   |
| Bubbles, where the strains' paths split and rejoin                                 | [mouse-mm39-minigraph.bubbles.bed.gz](https://jbrowse.org/demos/mouse_pangenome/mouse-mm39-minigraph.bubbles.bed.gz)                 |
| The whole-chromosome overview, with variants under 10 kb folded into the reference | [mouse-mm39-minigraph.fold10000.graph.bed.gz](https://jbrowse.org/demos/mouse_pangenome/mouse-mm39-minigraph.fold10000.graph.bed.gz) |

</details>

## Open the C57BL/6J Nnt deletion

Toye et al. (2005) found the C57BL/6J deletion in _Nnt_ (nicotinamide nucleotide
transhydrogenase) while mapping the strain's glucose intolerance, and Freeman et
al. (2006) showed that restoring the gene restores glucose tolerance. GRCm39 is
C57BL/6J, so the backbone of this graph, the reference path, is the strain with
the deletion, and the other strains' intact gene is an insertion. To see it:

- Open
  [chr13 on the portal page](https://genomes.jbrowse.org/pangenomes/mouse/?region=chr13)
  and press **Open in JBrowse**, which opens the whole chromosome with the
  graph's variants under 10 kb folded into the reference.
- Type `chr13:119,440,000-119,600,000` to draw the graph there.
- In the graph track's menu, tick **Show → Show bubble halos**.
- Turn on the bubbles track in the track selector.

<Figure caption="Nnt with the RefSeq genes and the bubbles track above the force-directed graph track. The bubble inside Nnt is the sequence the other strains have and C57BL/6J lacks." src="/img/pangenome/graph_mouse_nnt_halos.png" />

The graph's line thickness counts the strains on each path. To see which strains
have the exons, we'll open mm39's liftOver chains at the same gene, one lane per
strain assembly:

- Open
  [mm39 on staging.genomes.jbrowse.org](https://staging.genomes.jbrowse.org/ucsc/mm39/)
  and turn on **mm39 vs 76 genomes (liftOver, multi-way)** under **Pairwise
  alignments**.
- Type `Nnt` into the location box.
- In the track menu, pick **Lanes → Choose lanes...**, type `house mouse` into
  the filter and tick the strains, the C57BL/6J T2T assembly among them.

<Figure caption="mm39 at Nnt over the Mus assemblies the liftOver track holds, the C57BL/6J T2T assembly first." src="/img/genomes_synteny/mouse_strains_nnt.png" />

## Rank the graph's bubbles to find Dock2 {#finding-the-loci}

The bubbles file's fourth column holds the number of segments in each bubble.
The command below ranks the bubbles under 100 kb by that count, streaming the
hosted file; swap in the `.bubbles.bed.gz` your own build wrote. The top one is
inside an intron of _Dock2_, at `chr11:34,516,045-34,560,497`:

```bash
# $4: the bubble's segment count, printed second; the densest come first
# the file names contigs in PanSN (mm39#0#chr11) with 0-based starts, so the
#   sub() drops the PanSN prefix and $2 + 1 gives the 1-based start the
#   location box takes
curl -s https://jbrowse.org/demos/mouse_pangenome/mouse-mm39-minigraph.bubbles.bed.gz \
  | gzip -dc \
  | awk -v OFS='\t' '$3 - $2 < 100000 { sub(/^.*#/, "", $1); print $1 ":" $2 + 1 "-" $3, $4 }' \
  | sort -t "$(printf '\t')" -k2,2nr | head -20
```

To open the _Dock2_ bubble:

- Paste the top region into the portal page's **Gene or region** box and click
  **Graph**.
- In the graph track's menu, tick **Show → Show bubble halos**.

<Figure caption="The Dock2 intron bubble in the bubbles track and the graph. Each charcoal loop is sequence the reference lacks." src="/img/pangenome/mouse_dock2.png" />

## Load the graph in your own JBrowse {#load-the-graph}

The portal's launches load these tracks for you. In your own JBrowse, we'll load
the reference and its genes, then the graph and its bubbles. The graph track
reads the walk file, which lists each strain's route through the graph, as
[Make the walk file](#make-the-walk-file) shows. `walksUri` is the file's
prefix, and `coarse` names the overview the build folds at 10 kb, which the
track draws when zoomed out to a whole chromosome. The graph names the
reference's sequences `mm39#0#chr13`, so `assemblyNameToPanSN` maps the assembly
to that prefix. The URLs below are our hosted copy, so swap both prefixes for
your own build's.

```json addassembly genome=mm39
{
  "name": "mm39",
  "aliases": ["GRCm39"],
  "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/mm39/bigZips/mm39.2bit",
  "refNameAliases": {
    "uri": "https://jbrowse.org/ucsc/mm39/mm39.chromAlias.txt"
  }
}
```

The RefSeq genes come from the UCSC hub on jbrowse.org. The graph track draws
them too: it outlines each exon in gold along the reference's path and pins each
gene's name beside it.

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "mm39_ncbiRefSeq_ucsc",
  "name": "NCBI RefSeq genes (mm39)",
  "assemblyNames": ["mm39"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/ucsc/mm39/ncbiRefSeq.gff.gz",
    "csi": true
  }
}
```

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "mouse_minigraph_walks",
  "name": "Mouse strains through the pangenome, read from the walk file",
  "assemblyNames": ["mm39"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://jbrowse.org/demos/mouse_pangenome/mouse-mm39-minigraph.mm39",
    "coarse": {
      "uri": "https://jbrowse.org/demos/mouse_pangenome/mouse-mm39-minigraph.fold10000",
      "format": 2,
      "aboveBpPerPx": 1000
    },
    "assemblyNameToPanSN": { "mm39": "mm39#0" }
  }
}
```

The bubbles track reads the same build's bubble index:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "mouse_minigraph_bubbles",
  "name": "Mouse strain pangenome bubbles",
  "assemblyNames": ["mm39"],
  "adapter": {
    "type": "MinigraphBubbleAdapter",
    "uri": "https://jbrowse.org/demos/mouse_pangenome/mouse-mm39-minigraph.bubbles.bed.gz",
    "csi": true
  }
}
```

## Build the mouse graph

To build a graph like this one, we'll first extract each chromosome from each
assembly, renamed to PanSN (`sample#haplotype#contig`), since minigraph takes
each segment's stable name from the FASTA headers. `samtools faidx` needs a
bgzip-compressed or plain FASTA:

```bash
# the awk renames the record; the reference takes haplotype 0 (mm39#0#chr13)
samtools faidx strain1.fa.gz chr13 | awk 'NR == 1 { print ">strain1#1#chr13"; next } { print }' > strain1.chr13.fa
```

Then run `minigraph` once per chromosome over those files, reference first so
that its segments take rank 0, the earliest build order:

<!-- from: scripts/build_mouse_pangenome.sh -->

```bash
# -xggs: incremental graph construction, adding each genome in turn
# -c: base-level alignment, which minigraph recommends for graph generation
minigraph -cxggs -t 8 mm39.chr13.fa strain1.chr13.fa strain2.chr13.fa > chr13.gfa
```

The commands below turn the joined graph into the bubbles and the coarse tier:

<!-- from: scripts/build_mouse_pangenome.sh -->

```bash
# gfatools bubble writes the bubbles unsorted
gzip -dc mouse-mm39-minigraph.rgfa.gz | gfatools bubble - | sort -k1,1 -k2,2n |
  bgzip > mouse-mm39-minigraph.bubbles.bed.gz
tabix -f -C -p bed mouse-mm39-minigraph.bubbles.bed.gz
```

<!-- from: scripts/build_mouse_pangenome.sh -->

```bash
# --below: fold variants under 10 kb into the reference
# --layout contig: each segment under its coordinate on its source contig
gfa-to-tabix fold mouse-mm39-minigraph.rgfa.gz --below 10000 --layout contig -o mouse-mm39-minigraph.fold10000
```

## Make the walk file

The walk file comes from one more mapping of each strain onto the graph, a
chromosome at a time. `--vc` writes each alignment's path as segment ids, and
`gfa-to-tabix from-gaf` turns each contig's alignments into walks. A walk starts
where the alignment puts its first node, its other nodes follow by their
lengths, and it ends where the contig and the graph part by more than 1 kb.

<!-- from: scripts/build_mouse_pangenome.sh -->

```bash
# --vc: the path as segment ids, which from-gaf reads
minigraph -cxasm --vc -t 2 chr13.gfa strain1.chr13.fa > strain1.chr13.gaf
```

The joined graph renumbers each chromosome's segments, so the alignments'
segment ids are shifted to match before the chromosomes' alignments are joined
into one file per strain. chr13 is the 13th chromosome joined, so its ids move
up by 130,000,000:

```bash
perl -pe 's/([<>])s(\d+)/$1."s".($2 + 130000000)/ge' strain1.chr13.gaf >> strain1.gaf
```

<!-- from: scripts/build_mouse_pangenome.sh -->

```bash
# one GAF per strain, the reference left out: its walk comes from the rGFA's
#   own tags
gfa-to-tabix from-gaf mouse-mm39-minigraph.rgfa.gz strain1.gaf strain2.gaf -o walks.gfa.gz
# --walks: write mouse-mm39-minigraph.mm39.walks.gz and its index, in mm39's
#   coordinates
gfa-to-tabix walks.gfa.gz --walks --refs mm39 -o mouse-mm39-minigraph
```

## Reproduce it end to end

[`build_mouse_pangenome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_mouse_pangenome.sh)
runs the whole build on Linux, since it needs GNU tools. It downloads about 30
GB, writes about 50 GB of per-chromosome FASTA, holds 30 GB of memory free for
each `minigraph` job, and takes about 27 hours of `minigraph` time at two
chromosomes at once on 8 threads each, then about 4 hours for the walk file's
mapping. It:

- downloads the assemblies
- extracts each chromosome, renamed to PanSN (`sample#haplotype#contig`)
- runs `minigraph` per chromosome
- joins the chromosomes with segment ids renumbered
- writes the bubbles and the coarse tier
- maps each strain onto the graph once more and writes the walk file

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_mouse_pangenome.sh
bash build_mouse_pangenome.sh mouse_pangenome_build   # writes ./mouse_pangenome_build/
```

The script runs two audits on the joined graph and stops if:

- a segment has an `SN` tag that is neither `mm39#0#chr*` nor `<strain>#1#chr*`
- renumbering leaves a duplicate segment id

A segment with a bad `SN` tag or a duplicate id produces a graph with wrong
coordinates that every later check accepts, so copy these audits into your own
build.

## See also

- [](/docs/tutorials/pangenome_cattle)
- [](/docs/tutorials/pangenome_fly)
- [](/docs/tutorials/pangenome_prepare_graph)

## Citations

- Helmy et al. (2026).
  [High-quality mouse reference genomes reveal the structural complexity of the murine protein-coding landscape](https://doi.org/10.1016/j.xgen.2025.101074),
  the source of most of the strain assemblies.
- Li et al. (2020).
  [The design and construction of reference pangenome graphs with minigraph](https://doi.org/10.1186/s13059-020-02168-z)
- Freeman et al. (2006).
  [Deletion of nicotinamide nucleotide transhydrogenase: a new quantitive trait locus accounting for glucose intolerance in C57BL/6J mice](https://doi.org/10.2337/db06-0358)
- Toye et al. (2005).
  [A genetic and physiological study of impaired glucose homeostasis control in C57BL/6J mice](https://doi.org/10.1007/s00125-005-1680-z)
