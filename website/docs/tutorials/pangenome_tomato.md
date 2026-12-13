---
title: Pangenome (tomato)
description:
  Open a tomato pangenome graph at a fruit weight deletion in CSR, a fruit
  weight duplication of SlKLUH and the copy number of the branching gene STM3,
  stack the assemblies that carry them with each aligned to the next, and call
  the SlKLUH copies of 67 accessions from short-read depth beside the M9
  promoter SNP
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

Two structural variants raise tomato fruit weight: the CSR-D deletion, which
enlarges fruit cells, and a tandem duplication holding _SlKLUH_. At the
branching gene _STM3_, every jointless fresh-market accession carries the
single-copy allele sb1, and processing lines carry sb1 and a 22 kb tandem
duplication about equally
([Alonge et al. 2020](https://doi.org/10.1016/j.cell.2020.05.021)). We find each
one in tomato and wild _Solanum_ assemblies aligned with `minigraph` into a
graph on Micro-Tom (SLM_r2.1), most of them from the telomere-to-telomere
super-pangenome of
[Shi et al. (2026)](https://doi.org/10.1038/s41588-026-02508-y).

The M82 assemblies disagree on the _SlKLUH_ duplication, so short reads settle
its copies: Alonge et al. found it absent in wild _S. pimpinellifolium_, present
in some cherry tomatoes and most big-fruited ones, and expressed about twice as
high in carriers (their Figure 5). We reproduce that from each accession's read
depth, beside M9, the promoter SNP whose derived allele rises from wild to
modern tomato
([Chakrabarti et al. 2013](https://doi.org/10.1073/pnas.1307313110), Fig. 3C)
and was once credited with the effect.

The graph draws each place where the assemblies' sequences split and rejoin as a
bubble. A duplication's extra copy is sequence the reference lacks, so the graph
draws it as a loop, and a stack of assemblies, each aligned to the next, shows
how many copies each one holds. We:

- open the tomato page on genomes.jbrowse.org at _CSR_ and draw its graph as a
  force-directed graph track under Micro-Tom's genes
- stack four assemblies at _CSR_ in a synteny view, each aligned to the next,
  with genes lifted onto every row, and count _STM3_ copies at sb1 the same way
- count _SlKLUH_ copies at fw3.2 in ten assemblies as multi-way lanes
- load 67 accessions' read depth at fw3.2 as one track, a row each, grouped
  wild, cherry and big-fruited with M9 as a column
- open fw3.2's chromosome under Lin 2014's sweeps, and chart _SlKLUH_ expression
  in carriers and non-carriers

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
- to turn reads into depth rows: `minimap2`, `samtools` and `bedGraphToBigWig`;
  the build scripts for the page's rows also need `liftOver`, sra-tools,
  `vcftools`, `bedtools` and `hisat2`, and the expression chart needs matplotlib

<!-- BEGIN GENERATED TUTORIAL_INSTALL minigraph,gfatools,htslib,gfa-to-tabix,minimap2,samtools,liftoff,datasets,bedGraphToBigWig,liftOver,sra-tools,vcftools,bedtools,hisat2 -->

```bash
# Debian/Ubuntu
sudo apt install tabix minimap2 samtools sra-toolkit vcftools bedtools \
  hisat2
# or conda, which has every tool above
conda install -c bioconda -c conda-forge minigraph gfatools htslib minimap2 \
  samtools liftoff ncbi-datasets-cli ucsc-bedgraphtobigwig ucsc-liftover \
  sra-tools vcftools bedtools hisat2
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat \
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/bedGraphToBigWig \
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/liftOver
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat ~/.local/bin/bedGraphToBigWig ~/.local/bin/liftOver
# any platform
# gfa-to-tabix 5.3.0 or later
cargo install gfa-to-tabix
```

<!-- END GENERATED TUTORIAL_INSTALL minigraph,gfatools,htslib,gfa-to-tabix,minimap2,samtools,liftoff,datasets,bedGraphToBigWig,liftOver,sra-tools,vcftools,bedtools,hisat2 -->

## The data

The reference is Micro-Tom (GCF_036512215.1) from UCSC GenArk, and the
assemblies are NCBI GenBank records, listed with their accessions in the
[README](https://jbrowse.org/demos/tomato_pangenome/README.txt) beside the
graph.

Nothing to download: the track configs below read the graph by URL, and the
stacks read the files [`build_tomato_sv_loci.sh`](#reproduce-it-end-to-end)
writes, which the session links below open from the JBrowse repository. The
depth rows sit on Heinz 1706 (SL4.0), the reference Alonge et al. called
against, and read the hosted results of
[`build_tomato_fw32_depth.sh`](#reproduce-it-end-to-end), built from the SRA
runs of their accessions; the steps below make the same files from your own
reads. The fw3.2 lanes read the hosted results of
[`build_tomato_fw32_lanes.sh`](#reproduce-it-end-to-end).

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                 | File                                                                                                                                  |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Micro-Tom, as 2bit                                                         | [GCF_036512215.1.2bit](https://hgdownload.soe.ucsc.edu/hubs/GCF/036/512/215/GCF_036512215.1/GCF_036512215.1.2bit)                     |
| The graph, as rGFA                                                         | [tomato-microtom-minigraph.rgfa.gz](https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.rgfa.gz)                     |
| Each assembly's walk through the graph, filed by its place on Micro-Tom    | [tomato-microtom-minigraph.MicroTom.walks.gz](https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.MicroTom.walks.gz) |
| Bubbles, where the assemblies' paths split and rejoin                      | [tomato-microtom-minigraph.bubbles.bed.gz](https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.bubbles.bed.gz)       |
| One accession's depth at fw3.2 over its flanks, one file per row           | [BGV006454.bw](https://jbrowse.org/demos/tomato/depth/BGV006454.bw)                                                                   |
| Ten assemblies' stretch at fw3.2, each aligned to SL4.0's                  | [fw32_lanes.paf](https://jbrowse.org/demos/tomato/multiway/fw32_lanes.paf)                                                            |
| Diversity ratio from Lin 2014's genotypes, big-fruited over wild, on SL4.0 | [pi_ratio_10000.bw](https://jbrowse.org/demos/tomato/pi_ratio_10000.bw)                                                               |
| Lin 2014's domestication and improvement sweeps, on SL4.0                  | [lin360_sweeps.bed](https://jbrowse.org/demos/tomato/lin360_sweeps.bed)                                                               |

</details>

## Open CSR from the tomato page

Open the [tomato page](https://genomes.jbrowse.org/pangenomes/tomato) and pick
**CSR / FW11.3** from the examples menu beside **Show**. The panel above the map
names the CSR-D deletion, lists the assemblies with it and cites
[Mu et al. (2017)](https://doi.org/10.1371/journal.pgen.1006930), who found that
CSR-D, a 1,406 bp deletion with a 22 bp insertion at the 3' end of _CSR_,
truncates its protein and underlies the fruit weight locus FW11.3. The map's
first row holds the assemblies the same length as Micro-Tom, within 50 bp, at
every site; each row under it is a form the other assemblies fall into, with its
share of them. Pink marks sequence shorter than Micro-Tom's, purple sequence
longer.

<Figure caption="The tomato page at CSR (LOC101262990). The right-hand pink bar in the CSR-D row is the deletion, in Heinz1706, M82, TS-60, TS-9 and VF36; the boxed button opens the window in JBrowse." src="/img/pangenome/genomes_tomato_csr.png" />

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

<Figure caption="CSR in Micro-Tom, TS-623, Heinz1706 and M82, each aligned to the row below by minimap2. The white wedge between TS-623 and Heinz1706 is the CSR-D deletion at the 3' end of CSR (LOC101262990), and Liftoff's CSR on Heinz1706 and M82 is shorter than on Micro-Tom and TS-623." src="/img/multiway_synteny/tomato_csr_stack.png" />

## Count SlKLUH copies at fw3.2

_SlKLUH_ encodes a cytochrome P450 that regulates organ size, and the fruit
weight locus fw3.2 sits on it. Alonge et al. (2020) found a tandem duplication
of about 50 kb there (their Figure 5B), holding three genes including _SlKLUH_,
that raises their expression (Figure 5C) and fruit weight. We take _SlKLUH_ to
be RefSeq's LOC101258933, which RefSeq describes as cytochrome P450 78A5-like
(KLUH is CYP78A5); _ABCB21_ and LOC101258639 sit beside it.

- Type `chr3:61,640,001-61,680,000` into the location box, with the same three
  tracks on.

<Figure caption="SlKLUH (LOC101258933) on Micro-Tom. Two thin walks leave Micro-Tom's path at the left of the window and run past the pane's lower edge: sequence a few assemblies have there and Micro-Tom lacks." src="/img/pangenome/tomato_fw32_graph.png" />

The copies read best as lanes under one genome. The track **fw3.2 in wild,
cherry and cultivated tomato assemblies, each aligned to SL4.0 (minimap2)**
aligns ten assemblies' stretch at fw3.2 to Heinz 1706 (SL4.0), with each copy of
the unit chained on its own, so a lane with two copies sends two ribbons to
SL4.0's one. A box on each lane marks a copy of the unit. Open the track as
multi-way lanes under SL4.0's genes:

```json live config=https://jbrowse.org/demos/tomato/config.json
{
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "SL4.0",
      "loc": "SL4.0ch03:59,150,001-59,315,000",
      "tracks": [
        "SL4.0-ITAG4.0",
        { "trackId": "tomato_fw32_lanes", "height": 760 }
      ]
    }
  ]
}
```

The track's display sets `laneGeneTracks` to `["{assembly}-fw32_copies"]`, so
each lane draws the copies found on its own assembly as its boxes.

<Figure caption="fw3.2 on Heinz 1706 (SL4.0) above ten tomato assemblies as multi-way lanes, wild S. pimpinellifolium first and the four M82 assemblies last. Each box is a copy of the unit holding SlKLUH; ribbons fan from SL4.0's one copy to a lane's two or three." src="/img/pangenome/tomato_fw32_lanes.png" />

The wild and cherry lanes hold one copy, TS-60 and VF36 two. The four M82
assemblies hold three, two, one and one; the two one-copy lanes are Alonge et
al.'s own assemblies, though their 2020 paper reports two copies. Short-read
depth decides, [below](#turn-each-accessions-reads-into-a-depth-bigwig).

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

<Figure caption="STM3 (LOC101259089) and TM3 (LOC544075) on Micro-Tom. On the graph, two long walks leave Micro-Tom's path through sequence it lacks." src="/img/pangenome/tomato_sb1_graph.png" />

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

<Figure caption="sb1 in Micro-Tom, TS-60, M82 and Heinz1706, each aligned to the row below. Micro-Tom and TS-60 have one copy of STM3 (LOC101259089), M82 two and Heinz1706 three. Heinz1706's count is ours; Alonge et al.'s Heinz 4.0 has gaps here." src="/img/multiway_synteny/tomato_sb1_stack.png" />

## Turn each accession's reads into a depth bigWig

A homozygous line with two copies draws twice its flanks' reads over the
duplication, so each accession's depth there, over its own flanks, reads as its
copies per haplotype. Align its reads to SL4.0, keeping primary alignments at
MAPQ 20 or more:

<!-- from: scripts/build_tomato_fw32_depth.sh -->

```bash
# -q 20 drops reads that place as well elsewhere in the genome;
# -F 0x904 drops unmapped, secondary and supplementary records
minimap2 -ax sr --secondary=no SL4.0.fa reads_1.fq.gz reads_2.fq.gz |
  samtools view -u -q 20 -F 0x904 - |
  samtools sort -o sample.bam -
samtools index sample.bam
```

Count the reads starting in each 1 kb bin of the 1.06 Mb around fw3.2 and divide
by the mean bin outside the duplication, so the row reads 1 along its flanks:

```bash
# s, the stretch's start; ds and de, the duplication's ends on SL4.0
samtools view sample.bam SL4.0ch03:58700001-59760000 |
  awk -v OFS='\t' -v s=58700000 -v ds=59206418 -v de=59256861 '
    { b = int(($4 - 1 - s) / 1000); if (b >= 0) n[b]++ }
    END {
      for (b in n) { p = s + b * 1000; if (p + 1000 < ds - 20000 || p > de + 20000) { f += n[b]; k++ } }
      for (b in n) print "SL4.0ch03", s + b * 1000, s + b * 1000 + 1000, n[b] * k / f
    }' | sort -k2,2n >sample.bedGraph
```

The build script also divides each bin by what it draws of one copy across the
whole panel, which levels bins that repeats leave short, and leaves out a bin
too short to level, the blank columns in the figure below. Then write the
bigWig:

<!-- from: scripts/build_tomato_fw32_depth.sh -->

```bash
bedGraphToBigWig sample.bedGraph SL4.0.chrom.sizes sample.bw
```

M9 is SL4.0ch03:59,220,242, where A is the derived allele and G the ancestral.
Column 5 of the pileup lists the base each read carries there:

```bash
samtools mpileup -r SL4.0ch03:59220242-59220242 -Q 20 sample.bam
```

## Load the accessions as rows with a samples table

A samples table gives each bigWig its group, its copies (the depth ratio over
the duplication, rounded) and its M9 allele; the first column is the bigWig's
name without `.bw`:

```text
name	group	copies	M9
BGV006454	SP	1	ancestral
PI129033	SLC	2	derived
M82	SLL	3	derived
```

List the bigWigs wild, cherry, then big-fruited, most copies first within each,
since the rows keep the adapter's order. `rows` colors each row by its copies
and draws the group and M9 as columns beside the labels:

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "fw32_depth",
  "name": "Short-read depth at fw3.2 over each accession's flanks",
  "assemblyNames": ["SL4.0"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "bigWigs": ["BGV006454.bw", "PI129033.bw", "M82.bw"],
    "samplesTsvLocation": { "uri": "samples.tsv" }
  },
  "displayDefaults": {
    "mark": "bar",
    "encoding": {
      "y": { "scale": { "domainMin": 0, "domainMax": 4 }, "rules": [1, 2, 3] }
    },
    "rows": {
      "field": "source",
      "color": {
        "field": "copies",
        "scale": {
          "domain": ["1", "2", "3"],
          "range": ["#84b9f3", "#2370cd", "#0e3d7e"]
        }
      },
      "annotations": [
        {
          "field": "group",
          "scale": {
            "domain": ["SP", "SLC", "SLL"],
            "range": ["#1b9e77", "#e6ab02", "#8c510a"]
          },
          "legend": { "title": "Group" }
        },
        {
          "field": "M9",
          "scale": {
            "domain": ["ancestral", "derived", "both"],
            "range": ["#bdbdbd", "#d01c8b", "#f1b6da"]
          },
          "legend": { "title": "M9 promoter SNP" }
        }
      ]
    }
  }
}
```

The hosted track, **Short-read depth at fw3.2 over each accession's flanks:
copies per haplotype**, carries the same display over 67 accessions, with each
row's depth ratio and its reads over M9 per allele as a subtitle (`64A` is 64
reads of A). Open it on SL4.0 under ITAG4.0's genes and **Nucleotide diversity,
big-fruited over S. pimpinellifolium (Lin 2014, log2, 10 kb windows)**:

```json live config=https://jbrowse.org/demos/tomato/config.json
{
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "SL4.0",
      "loc": "SL4.0ch03:59,150,001-59,315,000",
      "tracks": [
        "SL4.0-ITAG4.0",
        "SL4.0-lin360_pi_ratio_10000",
        "SL4.0-fw32_depth"
      ],
      "highlight": ["SL4.0ch03:59,206,418-59,256,861"]
    }
  ]
}
```

<Figure caption="fw3.2 on Heinz 1706 in 67 accessions, one depth row each, grouped wild (SP), cherry (SLC) and big-fruited (SLL), the duplication shaded. Darker rows carry more copies; the magenta column marks the derived M9." src="/img/pangenome/tomato_fw32_depth_rows.png" />

Every carrier with an M9 call has the derived M9, and the wild rows carry
neither. Four one-copy rows have the derived M9 too, Heinz 1706 among them.
Micro-Tom's row reads Lin et al.'s accession TS-7, which holds two copies; the
SLM_r2.1 assembly holds one.

## Open the chromosome under Lin 2014's sweeps

In 360 accessions, [Lin et al. (2014)](https://doi.org/10.1038/ng.3117) found
domestication sweeps, where cherry tomatoes lost the diversity of _S.
pimpinellifolium_, and improvement sweeps, where big-fruited tomatoes lost that
of cherry ones; **Domestication and improvement sweeps (Lin 2014, Supplementary
Tables 7 and 8)** holds both, and the diversity ratio in 100 kb windows is
computed from their genotypes, each lifted from SL2.40 to SL4.0. Open them over
chromosome 3:

```json live config=https://jbrowse.org/demos/tomato/config.json
{
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "SL4.0",
      "loc": "SL4.0ch03",
      "tracks": ["SL4.0-lin360_sweeps", "SL4.0-lin360_pi_ratio_100000"],
      "highlight": ["SL4.0ch03:59,206,418-59,256,861"]
    }
  ]
}
```

<Figure caption="SL4.0 chromosome 3 under Lin 2014's sweeps, with the diversity ratio of big-fruited over wild tomato below. The shaded band is fw3.2, inside improvement sweep IS054." src="/img/pangenome/tomato_fw32_ch03_sweeps.png" />

## Compare expression in carriers and non-carriers

Alonge et al. measured the vegetative apex with 3' RNA-seq, three replicates per
accession. `build_tomato_fw32_expression.sh` aligns those reads, the depth build
counts them on _SlKLUH_ and on Solyc03g114920, the best expressed gene beside
the duplication, and a chart script draws them per accession, carriers (two
copies or more) against non-carriers:

```bash
python3 tomato_fw32_expression_chart.py tomato_fw32_depth expression_chart.png
```

<Figure caption="SlKLUH apex expression per accession, carriers of the duplication in blue and non-carriers in grey, beside the control gene Solyc03g114920. TR00019 and EA00940 are one-copy rows with the derived M9." src="/img/pangenome/tomato_fw32_expression.png" />

## Check the rows against the papers

| Result                                                       | Paper                     | The rows                                                                                          |
| ------------------------------------------------------------ | ------------------------- | ------------------------------------------------------------------------------------------------- |
| Duplication absent in wild, rising in cherry and big-fruited | Alonge 2020, Fig. 5       | absent in 8 of 8 SP, present in 5 of 21 SLC and 32 of 38 SLL, six of those outside Alonge's panel |
| Duplication called from each accession's nanopore reads      | Alonge 2020               | the same, but EA00990, TR00022 and LYC3153 read two copies where Sniffles called none             |
| The duplication and M9 highly, not completely, associated    | Alonge 2020               | no carrier with the ancestral M9; four one-copy rows with the derived                             |
| Derived M9 rises from wild to big-fruited                    | Chakrabarti 2013, Fig. 3C | across Lin's origin and category subgroups: PIM 0.00 to 0.11, CER 0.10 to 0.45, BIG 0.79 to 0.97  |
| fw3.2 in an improvement sweep                                | Lin 2014, Table S8        | inside IS054                                                                                      |
| Carriers express _SlKLUH_ about twice as high                | Alonge 2020, Fig. 5C      | median 1.67 times, the control gene's 0.75 times                                                  |
| M82 carries two copies per haplotype                         | Alonge 2020               | 2.90 by depth; GCA_057925105.1 (Shi 2026) assembles three                                         |
| Chromosome 3 diversity, big-fruited over wild                | Chakrabarti 2013: 56.9 %  | 14.0 % in Lin's 360                                                                               |

Chakrabarti's chromosome 3 diversity came from 10 accessions a side.

## Reproduce it end to end

[`build_tomato_pangenome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_tomato_pangenome.sh)
downloads the assemblies and builds the graph, and
[`build_tomato_sv_loci.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_tomato_sv_loci.sh)
builds the stacks from the assemblies the first one downloads. They run on
Linux, since they need GNU tools; the graph took 6.9 hours of `minigraph` time
on 8 threads, and `FETCH_ONLY=1` stops the first script after the download,
which keeps about 35 GB of sequence. The second script:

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

`build_tomato_fw32_depth.sh` builds the depth rows, on Linux:

- streams the first 4 million read pairs of each accession's SRA run, keeps the
  pairs that seed near fw3.2 and aligns them to all of SL4.0
- writes each row's depth bigWig and its call, and counts its reads over M9
- tallies M9 and diversity from Lin 2014's chromosome 3 genotypes, lifted to
  SL4.0, and lifts their sweeps

Given the output of `build_tomato_fw32_expression.sh`, which reads
`build_tomato_pangenome.sh`'s assemblies, it also counts the expression the
chart reads. `M9_SPOTS=20000000`, which the hosted build set, scans each run's
next 16 million spots for reads over M9, about three hours more. Then
`build_tomato_fw32_lanes.sh` fetches each lane's chromosome 3, aligns its
stretch at fw3.2 to SL4.0's, finds the copies and adds the lanes to the depth
build's `config.json`. The two builds take hours: the depth build streams some
70 SRA runs, and the expression build needs the 35 GB `FETCH_ONLY` download
above and aligns the paper's apex RNA-seq genome-wide.

```bash
for f in build_tomato_fw32_depth.sh tomato_fw32_depth_samples.tsv \
  tomato_lin360_groups.tsv tomato_lin360_ch03_sweeps.tsv \
  build_tomato_fw32_expression.sh tomato_fw32_expression_chart.py \
  build_tomato_fw32_lanes.sh; do
  curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$f
done
bash build_tomato_fw32_expression.sh tomato_pangenome tomato_fw32_expression
M9_SPOTS=20000000 bash build_tomato_fw32_depth.sh tomato_fw32_depth tomato_fw32_expression
bash build_tomato_fw32_lanes.sh tomato_fw32_depth   # writes ./tomato_fw32_depth/
```

## See also

- [](/docs/tutorials/pangenome_rice)
- [](/docs/tutorials/pangenome_hprc_repeats)
- [](/docs/tutorials/pangenome_prepare_graph)

## Citations

- Shi et al. (2026).
  [A tomato telomere-to-telomere super-pangenome empowers stress resilience breeding](https://doi.org/10.1038/s41588-026-02508-y),
  the source of most of the assemblies.
- Li et al. (2020).
  [The design and construction of reference pangenome graphs with minigraph](https://doi.org/10.1186/s13059-020-02168-z)
- Mu et al. (2017).
  [Fruit weight is controlled by Cell Size Regulator encoding a novel protein that is expressed in maturing tomato fruits](https://doi.org/10.1371/journal.pgen.1006930)
- Alonge et al. (2020).
  [Major impacts of widespread structural variation on gene expression and crop improvement in tomato](https://doi.org/10.1016/j.cell.2020.05.021)
- Chakrabarti et al. (2013).
  [A cytochrome P450 regulates a domestication trait in cultivated tomato](https://doi.org/10.1073/pnas.1307313110)
- Lin et al. (2014).
  [Genomic analyses provide insights into the history of tomato breeding](https://doi.org/10.1038/ng.3117)
