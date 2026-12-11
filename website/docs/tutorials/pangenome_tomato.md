---
title: Pangenome (tomato)
description:
  Open a tomato pangenome graph at a fruit weight deletion in CSR, a fruit
  weight duplication of SlKLUH and the copy number of the branching gene STM3,
  and stack the assemblies that carry them with each aligned to the next
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

Two structural variants raise tomato fruit weight: the CSR-D deletion, which
enlarges fruit cells, and a tandem duplication holding _SlKLUH_. At the
branching gene _STM3_, every jointless fresh-market accession carries the
single-copy allele sb1 along with sb3, and processing lines carry sb1 and a 22
kb tandem duplication about equally
([Alonge et al. 2020](https://doi.org/10.1016/j.cell.2020.05.021)). We find each
one in 19 tomato and wild _Solanum_ assemblies aligned with `minigraph` into a
graph on Micro-Tom (SLM_r2.1), most of them from the telomere-to-telomere
super-pangenome of
[Shi et al. (2026)](https://doi.org/10.1038/s41588-026-02508-y).

The graph draws each place where the assemblies' sequences split and rejoin as a
bubble. A duplication's extra copy is sequence the reference lacks, so the graph
draws it as a loop, and a stack of assemblies, each aligned to the next, shows
how many copies each one holds. We:

- open the tomato page on genomes.jbrowse.org at _CSR_ and launch its graph
- draw the graph at _CSR_ as a force-directed graph track under Micro-Tom's
  genes
- stack four assemblies at _CSR_ in a synteny view, each aligned to the next,
  with genes lifted onto every row
- count _SlKLUH_ copies at fw3.2 and _STM3_ copies at sb1 the same way
- build the stacks from the assemblies

:::caution Experimental

The graph view is a beta plugin, and the
[tomato page](https://genomes.jbrowse.org/pangenomes/tomato) launches it on the
JBrowse 5 development build until JBrowse 5 ships. We welcome your
[feedback](/contact).

:::

## Prerequisites

- the GraphGenomeView plugin, for the `GraphTrack` below. In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store); the
  [tomato page](https://genomes.jbrowse.org/pangenomes/tomato) already loads it
- to build the graph and the walk file:
  [`minigraph`](https://github.com/lh3/minigraph), gfatools, htslib (`bgzip`,
  `tabix`) and [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix), whose
  `from-gaf` writes the walks
- to build the stacks: [`minimap2`](https://github.com/lh3/minimap2),
  [`samtools`](https://www.htslib.org/),
  [Liftoff](https://github.com/agshumate/Liftoff) and NCBI's `datasets`

<!-- BEGIN GENERATED TUTORIAL_INSTALL minigraph,gfatools,htslib,gfa-to-tabix,minimap2,samtools,liftoff,datasets -->

```bash
# Debian/Ubuntu
sudo apt install tabix minimap2 samtools
# or conda, which has every tool above
conda install -c bioconda -c conda-forge minigraph gfatools htslib minimap2 \
  samtools liftoff ncbi-datasets-cli
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
# gfa-to-tabix 5.3.0 or later
cargo install gfa-to-tabix
```

<!-- END GENERATED TUTORIAL_INSTALL minigraph,gfatools,htslib,gfa-to-tabix,minimap2,samtools,liftoff,datasets -->

## The data

The reference is Micro-Tom (GCF_036512215.1) from UCSC GenArk, and the
assemblies are NCBI GenBank records, listed with their accessions in the
[README](https://jbrowse.org/demos/tomato_pangenome/README.txt) beside the
graph.

Nothing to download: the track configs below read the graph by URL, and the
stacks read the files [`build_tomato_sv_loci.sh`](#reproduce-it-end-to-end)
writes, which the session links below open from the JBrowse repository.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                              | File                                                                                                                                  |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Micro-Tom, as 2bit                                                      | [GCF_036512215.1.2bit](https://hgdownload.soe.ucsc.edu/hubs/GCF/036/512/215/GCF_036512215.1/GCF_036512215.1.2bit)                     |
| The graph, as rGFA                                                      | [tomato-microtom-minigraph.rgfa.gz](https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.rgfa.gz)                     |
| Each assembly's walk through the graph, filed by its place on Micro-Tom | [tomato-microtom-minigraph.MicroTom.walks.gz](https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.MicroTom.walks.gz) |
| Bubbles, where the assemblies' paths split and rejoin                   | [tomato-microtom-minigraph.bubbles.bed.gz](https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.bubbles.bed.gz)       |

</details>

## Open CSR from the tomato page

Open the [tomato page](https://genomes.jbrowse.org/pangenomes/tomato) and pick
**CSR / FW11.3** from the examples menu beside **Show**. The panel above the map
names the CSR-D deletion, lists the assemblies with it and cites
[Mu et al. (2017)](https://doi.org/10.1371/journal.pgen.1006930), who found that
CSR-D, a 1,406 bp deletion with a 22 bp insertion at the 3' end of _CSR_,
truncates its protein and underlies the fruit weight locus FW11.3. The map draws
Micro-Tom's structure first, then one row per structural form the assemblies
fall into, with each form's share of them.

<Figure caption="The tomato page at CSR (LOC101262990). The red bar in the CSR-D row is the deletion, in Heinz1706, M82, TS-60, TS-9 and VF36; the boxed button opens the window in JBrowse." src="/img/pangenome/genomes_tomato_csr.png" />

## Draw CSR's bubble as a force-directed graph

**Open in JBrowse** opens the window in a JBrowse tab: Micro-Tom's RefSeq genes,
a **Known alleles** row naming CSR-D, the graph track **Tomato pangenome (rGFA
segments)** drawn force-directed, and the graph's bubbles. To open the graph in
your own JBrowse, add Micro-Tom as the GenArk hub describes it. The hub's alias
table maps the RefSeq names (`NC_090810.1`) to `chr1` to `chr12`, the names the
graph uses:

```json
{
  "name": "GCF_036512215.1",
  "displayName": "Micro-Tom (SLM_r2.1)",
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "GCF_036512215.1-ReferenceSequenceTrack",
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/036/512/215/GCF_036512215.1/GCF_036512215.1.2bit",
      "chromSizes": "https://hgdownload.soe.ucsc.edu/hubs/GCF/036/512/215/GCF_036512215.1/GCF_036512215.1.chrom.sizes.txt"
    }
  },
  "refNameAliases": {
    "adapter": {
      "type": "RefNameAliasAdapter",
      "refNameColumnHeaderName": "ucsc",
      "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/036/512/215/GCF_036512215.1/GCF_036512215.1.chromAlias.txt"
    }
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "GCF_036512215.1-ncbiRefSeq",
  "name": "NCBI RefSeq genes (Micro-Tom)",
  "assemblyNames": ["GCF_036512215.1"],
  "adapter": {
    "type": "BigBedAdapter",
    "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/036/512/215/GCF_036512215.1/bbi/GCF_036512215.1_SLM_r2.1.ncbiRefSeq.bb",
    "aggregateField": "name2"
  }
}
```

The graph track reads the walk file, which lists each assembly's route through
the graph; `walksUri` is the file's prefix. The graph names Micro-Tom's
sequences `MicroTom#1#chr11`, so `assemblyNameToPanSN` maps the assembly to that
prefix:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "tomato_minigraph_walks",
  "name": "Tomato assemblies through the pangenome, read from the walk file",
  "assemblyNames": ["GCF_036512215.1"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.MicroTom",
    "assemblyNameToPanSN": { "GCF_036512215.1": "MicroTom#1" }
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "tomato_minigraph_bubbles",
  "name": "Tomato pangenome bubbles",
  "assemblyNames": ["GCF_036512215.1"],
  "adapter": {
    "type": "MinigraphBubbleAdapter",
    "uri": "https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.bubbles.bed.gz",
    "assemblyNameToPanSN": { "GCF_036512215.1": "MicroTom" }
  }
}
```

Type `chr11:60,714,601-60,721,000` into the location box and turn on the gene
track, the bubbles and the graph track, which draws the window as a
force-directed graph.

<Figure caption="CSR (LOC101262990) under Micro-Tom's RefSeq genes and the bubbles. On the graph, a line's thickness counts the walks along it: the thick green arc over the 3' end of CSR is Micro-Tom's sequence, and the thinner line under it is the shorter path the CSR-D assemblies take." src="/img/pangenome/tomato_csr_graph.png" />

## Stack four assemblies at CSR, each aligned to the next

A synteny view stacks the assemblies themselves, one row per assembly, each with
its own genes. Each row is one assembly's stretch of the locus, aligned to the
row under it with `minimap2`, so every ribbon between two rows is a real
pairwise alignment.

`build_tomato_sv_loci.sh` cuts Micro-Tom's window, finds where each other
assembly's chromosome aligns to it, and cuts that stretch. Each row is then
aligned to the next:

<!-- from: scripts/build_tomato_sv_loci.sh -->

```bash
# -c writes the CIGAR the view draws indels from, --eqx splits its matches
#   from its mismatches
# asm20 lets a chain run between the copies of a tandem duplication
# --secondary=no keeps each pair's primary chains
minimap2 -c --eqx -x asm20 --secondary=no M82.fa Heinz1706.fa > adjacent.paf
```

NCBI holds no annotation for these assemblies, so each row's genes are
Micro-Tom's RefSeq genes, lifted over with
[Liftoff](https://github.com/agshumate/Liftoff):

<!-- from: scripts/build_tomato_sv_loci.sh omits: -u -->

```bash
# -copies -sc 0.98: also place a second copy of a gene at 98% identity or
#   more, which is what a tandem duplication holds
liftoff -copies -sc 0.98 -g MicroTom.gff3 -o M82.liftoff.gff3 M82.fa MicroTom.fa
```

The script lifts both files back onto each assembly's whole chromosomes and
writes a `config.json` with an assembly and a gene track for each row and one
synteny track over every pair. The gene tracks name the genes this page is about
_CSR_, _SlKLUH_ and _STM3_, from a three-line map at the top of the script, and
keep RefSeq's id in `refseq_gene`. The session below opens it, with **Micro-Tom
RefSeq genes at the stacked loci** on Micro-Tom's row; point `config=` at your
copy:

```json session config=test_data/tomato_sv_loci/config.json
{
  "defaultSession": {
    "name": "CSR, each assembly aligned to the next",
    "views": [
      {
        "type": "LinearSyntenyView",
        "views": [
          {
            "assembly": "GCF_036512215.1",
            "loc": "chr11:60,708,001-60,726,000",
            "tracks": ["tomato_genes_MicroTom"]
          },
          {
            "assembly": "TS-623",
            "loc": "chr11:58,992,373-59,010,372",
            "tracks": ["tomato_liftoff_TS-623"]
          },
          {
            "assembly": "Heinz1706",
            "loc": "chr11:57,656,740-57,674,739",
            "tracks": ["tomato_liftoff_Heinz1706"]
          },
          {
            "assembly": "M82",
            "loc": "chr11:59,133,015-59,151,014",
            "tracks": ["tomato_liftoff_M82"]
          }
        ],
        "tracks": ["tomato_sv_loci_adjacent"],
        "encoding": { "color": "strand" },
        "mark": { "interpolate": "bump" },
        "levelHeights": [110, 110, 110]
      }
    ]
  }
}
```

<Figure caption="CSR in Micro-Tom, TS-623, Heinz1706 and M82, each aligned to the row below by minimap2. The white wedge between TS-623 and Heinz1706 is the CSR-D deletion at the 3' end of CSR (LOC101262990); Liftoff places 47% of the gene on Heinz1706 and M82." src="/img/multiway_synteny/tomato_csr_stack.png" />

## Count SlKLUH copies at fw3.2

_SlKLUH_ encodes a cytochrome P450 that regulates organ size, and the fruit
weight locus fw3.2 sits on it. Alonge et al. (2020) found a tandem duplication
of about 50 kb there (their Figure 5B), holding three genes including _SlKLUH_,
that raises their expression (Figure 5C) and fruit weight. We take _SlKLUH_ to
be RefSeq's LOC101258933, which RefSeq describes as cytochrome P450 78A5-like
(KLUH is CYP78A5); _ABCB21_ and LOC101258639 sit beside it.

- Type `chr3:61,640,001-61,680,000` into the location box, with the same three
  tracks on.

<Figure caption="SlKLUH (LOC101258933) on Micro-Tom. Two thin walks, of 68.9 and 114 kb, leave Micro-Tom's path at the left of the window and run past the pane's lower edge: sequence a few assemblies have there and Micro-Tom lacks." src="/img/pangenome/tomato_fw32_graph.png" />

In the stack, each copy is a gene model on its row:

```json session config=test_data/tomato_sv_loci/config.json
{
  "defaultSession": {
    "name": "fw3.2, each assembly aligned to the next",
    "views": [
      {
        "type": "LinearSyntenyView",
        "views": [
          {
            "assembly": "GCF_036512215.1",
            "loc": "chr3:61,600,001-61,720,000",
            "tracks": ["tomato_genes_MicroTom"]
          },
          {
            "assembly": "Heinz1706",
            "loc": "chr3:61,332,484-61,452,626",
            "tracks": ["tomato_liftoff_Heinz1706"]
          },
          {
            "assembly": "VF36",
            "loc": "chr3:61,483,925-61,654,603",
            "tracks": ["tomato_liftoff_VF36"]
          },
          {
            "assembly": "M82",
            "loc": "chr3:61,640,029-61,866,240",
            "tracks": ["tomato_liftoff_M82"]
          }
        ],
        "tracks": ["tomato_sv_loci_adjacent"],
        "encoding": { "color": "strand" },
        "mark": { "interpolate": "bump" },
        "levelHeights": [110, 110, 110]
      }
    ]
  }
}
```

<Figure caption="fw3.2 in Micro-Tom, Heinz1706, VF36 and M82, each aligned to the row below. Micro-Tom and Heinz1706 have one copy of the unit holding SlKLUH (LOC101258933), ABCB21 and LOC101258639, VF36 two and M82's assembly three; each white wedge is a copy the row above lacks." src="/img/multiway_synteny/tomato_fw32_stack.png" />

Alonge et al. (2020) report M82 with two copies of the unit; this M82 assembly
has three.

## Count STM3 copies at sb1

_STM3_ (SISTER OF TM3) is a MADS-box gene beside _TM3_ on chromosome 1. Alonge
et al. (2020) found a 22 kb tandem duplication holding _STM3_ in M82 (their
Figure 6D), which raises its expression. The single-copy allele, sb1, partly
suppresses the inflorescence branching of plants carrying both _j2_<sup>TE</sup>
and _ej2_<sup>W</sup>. We take _STM3_ to be RefSeq's LOC101259089, the SOC1-like
MADS-box gene next to _TM3_ (LOC544075), whose copies sit 22.5 kb apart in the
M82 assembly, as Alonge et al. report for _STM3_.

- Type `chr1:81,276,001-81,316,000` into the location box, with the same three
  tracks on.

<Figure caption="STM3 (LOC101259089) and TM3 (LOC544075) on Micro-Tom. The bubble over them has paths of 14,123 to 70,498 bp; on the graph, walks of 44.6 and 44.9 kb leave Micro-Tom's path through sequence it lacks, the second as long as Heinz1706's two extra copies of the unit." src="/img/pangenome/tomato_sb1_graph.png" />

The session below stacks Micro-Tom over TS-60, M82 and Heinz1706, with each
assembly's copies of _STM3_ as gene models on its row:

```json session config=test_data/tomato_sv_loci/config.json
{
  "defaultSession": {
    "name": "sb1, each assembly aligned to the next",
    "views": [
      {
        "type": "LinearSyntenyView",
        "views": [
          {
            "assembly": "GCF_036512215.1",
            "loc": "chr1:81,250,001-81,350,000",
            "tracks": ["tomato_genes_MicroTom"]
          },
          {
            "assembly": "TS-60",
            "loc": "chr1:80,771,499-80,871,499",
            "tracks": ["tomato_liftoff_TS-60"]
          },
          {
            "assembly": "M82",
            "loc": "chr1:79,991,491-80,113,953",
            "tracks": ["tomato_liftoff_M82"]
          },
          {
            "assembly": "Heinz1706",
            "loc": "chr1:80,707,478-80,852,402",
            "tracks": ["tomato_liftoff_Heinz1706"]
          }
        ],
        "tracks": ["tomato_sv_loci_adjacent"],
        "encoding": { "color": "strand" },
        "mark": { "interpolate": "bump" },
        "levelHeights": [110, 110, 110]
      }
    ]
  }
}
```

<Figure caption="sb1 in Micro-Tom, TS-60, M82 and Heinz1706, each aligned to the row below. Micro-Tom and TS-60 have one copy of STM3 (LOC101259089), M82 two and Heinz1706 three, each extra copy 22.5 kb on from the last. Heinz1706's count is ours; Alonge et al.'s Heinz 4.0 has gaps here." src="/img/multiway_synteny/tomato_sb1_stack.png" />

## Reproduce it end to end

[`build_tomato_pangenome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_tomato_pangenome.sh)
downloads the assemblies and builds the graph, and
[`build_tomato_sv_loci.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_tomato_sv_loci.sh)
builds the stacks from the assemblies the first one downloads. They run on
Linux, since they need GNU tools; the graph took 6.9 hours of `minigraph` time
on 8 threads, and `FETCH_ONLY=1` stops the first script after the download,
which keeps about 35 GB of sequence for the 20 assemblies. The second script:

- cuts Micro-Tom's window at each locus, and the stretch of each other
  assembly's chromosome that aligns to it
- aligns each row to the row under it with `minimap2`
- lifts Micro-Tom's RefSeq genes onto every row with Liftoff
- writes the alignments and genes on whole-chromosome coordinates, with a
  `config.json` that opens them

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_tomato_pangenome.sh
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_tomato_sv_loci.sh
FETCH_ONLY=1 bash build_tomato_pangenome.sh tomato_pangenome
bash build_tomato_sv_loci.sh tomato_pangenome tomato_sv_loci   # writes ./tomato_sv_loci/
```

Run the first script again without `FETCH_ONLY` to build the graph, its bubbles
and the walk file. The walk file maps each assembly onto the graph once more
with `minigraph --vc`, one at a time, since each mapping holds the whole graph's
index in memory: each took 16 to 32 minutes on 8 threads and peaked at 36 to 44
GB of RAM. `VC_MAX_GB` (56 by default) caps each one's virtual memory.

```bash
bash build_tomato_pangenome.sh tomato_pangenome   # graph, bubbles and walk file
```

Its walk step, for one assembly:

<!-- from: scripts/build_tomato_pangenome.sh -->

```bash
# --vc: the path as segment ids, which from-gaf reads
minigraph -cxasm --vc -t 8 tomato-microtom-minigraph.rgfa.gz M82.pansn.fa > M82.gaf
# one GAF per assembly, Micro-Tom left out: its walk comes from the rGFA's own
# tags
gfa-to-tabix from-gaf tomato-microtom-minigraph.rgfa.gz M82.gaf VF36.gaf -o walks.gfa.gz
# --walks: write tomato-microtom-minigraph.MicroTom.walks.gz and its index, in
#   Micro-Tom's coordinates
gfa-to-tabix walks.gfa.gz --walks --refs MicroTom -o tomato-microtom-minigraph
```

For loci of your own, edit `LOCI` at the top of the second script: a locus id,
Micro-Tom's window and the rows top to bottom, Micro-Tom first.

## See also

- [](/docs/tutorials/pangenome_rice)
- [](/docs/tutorials/pangenome_hprc_repeats)
- [](/docs/tutorials/pangenome_prepare_graph)

## Citations

- Shi et al. (2026).
  [A tomato telomere-to-telomere super-pangenome empowers stress resilience breeding](https://doi.org/10.1038/s41588-026-02508-y),
  the source of 15 of the assemblies.
- Li et al. (2020).
  [The design and construction of reference pangenome graphs with minigraph](https://doi.org/10.1186/s13059-020-02168-z)
- Mu et al. (2017).
  [Fruit weight is controlled by Cell Size Regulator encoding a novel protein that is expressed in maturing tomato fruits](https://doi.org/10.1371/journal.pgen.1006930)
- Alonge et al. (2020).
  [Major impacts of widespread structural variation on gene expression and crop improvement in tomato](https://doi.org/10.1016/j.cell.2020.05.021)
