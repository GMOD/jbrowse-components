---
title: 'Tomato pangenome: count the gene copies behind big fruit'
sidebar_label: Pangenome (tomato)
description:
  Count copies of SlKLUH in assemblies and in the reads of 67 accessions,
  compare expression with and without the extra copies, and do the same at a
  branching gene
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

Some big tomatoes have extra copies of _SlKLUH_, a gene at the fruit weight
locus fw3.2, in a repeated stretch of about 50 kb. The copies raise the gene's
expression and the weight of the fruit
([Alonge et al. 2020](https://doi.org/10.1016/j.cell.2020.05.021)).

- A wild _Solanum pimpinellifolium_ and a cherry tomato have the stretch once.
- The big-fruited New Yorker has it twice, and M82 three times.
- A tomato can be big without extra copies: Heinz 1706 has one.

<Figure caption="SlKLUH, in red, in four tomato assemblies. An orange bar marks each copy of the repeat that holds it, and a gray ribbon joins sequence that aligns between a row and the next." src="/img/pangenome/tomato_rows_fw32.png" />

**Open or rebuild this view**, under the figure, opens it as the track **SlKLUH
at fw3.2**.

M82's assemblies disagree on the count, so we also count copies from short
reads. Alonge et al. (their Figure 5) found the duplication:

- absent in wild _S. pimpinellifolium_
- present in some cherry tomatoes and most big-fruited ones
- expressed about twice as high where it is present

We compare each accession's copies with M9, a promoter SNP once credited with
the effect. Its derived allele rises from wild to modern tomato
([Chakrabarti et al. 2013](https://doi.org/10.1073/pnas.1307313110), Fig. 3C).

Two more structural variants are on the page:

- **CSR-D**, a deletion that raises fruit weight by enlarging the fruit's cells.
- **sb1**, the single-copy allele of the branching gene _STM3_. Every jointless
  fresh-market accession has it, while processing lines split about equally
  between sb1 and a 22 kb tandem duplication (Alonge et al. 2020).

We look for each one in tomato and wild _Solanum_ assemblies, most of them from
the telomere-to-telomere super-pangenome of
[Shi et al. (2026)](https://doi.org/10.1038/s41588-026-02508-y). `minigraph`
aligned them into a graph on Micro-Tom (SLM_r2.1).

Where their sequences split and rejoin, the graph draws a bubble. An extra gene
copy is a loop, or a longer route in place of part of Micro-Tom's.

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
- for the graph and its walk file:
  [`minigraph`](https://github.com/lh3/minigraph), gfatools, htslib (`bgzip`,
  `tabix`), [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix) and
  [`seqtk`](https://github.com/lh3/seqtk)
- for the stacks: [`minimap2`](https://github.com/lh3/minimap2),
  [`samtools`](https://www.htslib.org/),
  [Liftoff](https://github.com/agshumate/Liftoff) and NCBI's `datasets`
- for depth rows from your own reads: `minimap2`, `samtools` and
  `bedGraphToBigWig`
- for the fw3.2 build scripts, also `liftOver`, sra-tools, `vcftools`,
  `bedtools`, `hisat2` and matplotlib

<!-- BEGIN GENERATED TUTORIAL_INSTALL minigraph,gfatools,htslib,gfa-to-tabix@6.9.0+,seqtk,minimap2,samtools,liftoff,datasets,bedGraphToBigWig,liftOver,sra-tools,vcftools,bedtools,hisat2,matplotlib -->

```bash
# Debian/Ubuntu
sudo apt install tabix seqtk minimap2 samtools sra-toolkit vcftools bedtools \
  hisat2 python3-matplotlib
# or conda, which has every tool above
conda install -c bioconda -c conda-forge minigraph gfatools htslib seqtk \
  minimap2 samtools liftoff ncbi-datasets-cli ucsc-bedgraphtobigwig \
  ucsc-liftover sra-tools vcftools bedtools hisat2 matplotlib
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat \
  https://genome-browser.s3.amazonaws.com/admin/exe/linux.x86_64/bedGraphToBigWig \
  https://genome-browser.s3.amazonaws.com/admin/exe/linux.x86_64/liftOver
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat ~/.local/bin/bedGraphToBigWig ~/.local/bin/liftOver
# any platform
# gfa-to-tabix 6.9.0 or later
cargo install gfa-to-tabix
```

<!-- END GENERATED TUTORIAL_INSTALL minigraph,gfatools,htslib,gfa-to-tabix@6.9.0+,seqtk,minimap2,samtools,liftoff,datasets,bedGraphToBigWig,liftOver,sra-tools,vcftools,bedtools,hisat2,matplotlib -->

## The data

The graph and stacks use Micro-Tom (GCF_036512215.1) from UCSC GenArk as the
reference. The fw3.2 lanes and depth rows use Heinz 1706 (SL4.0), as Alonge et
al. did. The [README](https://jbrowse.org/demos/tomato_pangenome/README.txt)
beside the graph lists the assemblies, all from NCBI, with their accessions.

Each step reads hosted files or files in the JBrowse repository:

- **Graph tracks** read the graph by URL.
- **Stacks** read the output of
  [`build_tomato_sv_loci.sh`](#reproduce-it-end-to-end).
- **fw3.2 lanes** read the output of
  [`build_tomato_fw32_lanes.sh`](#reproduce-it-end-to-end).
- **Depth rows** read the output of
  [`build_tomato_fw32_depth.sh`](#reproduce-it-end-to-end), built from public
  SRA runs. The steps below make the same files from your own reads.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                 | File                                                                                                                                                                                |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Micro-Tom, as 2bit                                                         | [GCF_036512215.1.2bit](https://genome-browser.s3.amazonaws.com/hubs/GCF/036/512/215/GCF_036512215.1/GCF_036512215.1.2bit)                                                           |
| The graph, as rGFA                                                         | [tomato-microtom-minigraph.rgfa.gz](https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.rgfa.gz)                                                                   |
| Each assembly's walk through the graph, filed by its place on Micro-Tom    | [tomato-microtom-minigraph.parted.MicroTom.walks.gz](https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.parted.MicroTom.walks.gz)                                 |
| Each assembly's walk without its changes under 1,000 bp, for wide views    | [tomato-microtom-minigraph.parted.MicroTom.walks.gz.paths.events.gz](https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.parted.MicroTom.walks.gz.paths.events.gz) |
| Bubbles, where the assemblies' paths split and rejoin                      | [tomato-microtom-minigraph.bubbles.bed.gz](https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.bubbles.bed.gz)                                                     |
| One accession's depth at fw3.2 over its flanks, one file per row           | [BGV006454.bw](https://jbrowse.org/demos/tomato/depth/BGV006454.bw)                                                                                                                 |
| Ten assemblies' stretch at fw3.2, each aligned to SL4.0's                  | [fw32_lanes.paf](https://jbrowse.org/demos/tomato/multiway/fw32_lanes.paf)                                                                                                          |
| Diversity ratio from Lin 2014's genotypes, big-fruited over wild, on SL4.0 | [pi_ratio_100000.bw](https://jbrowse.org/demos/tomato/pi_ratio_100000.bw)                                                                                                           |
| Lin 2014's domestication and improvement sweeps, on SL4.0                  | [lin360_sweeps.bed](https://jbrowse.org/demos/tomato/lin360_sweeps.bed)                                                                                                             |

</details>

## Open CSR from the tomato page

Open the [tomato page](https://genomes.jbrowse.org/pangenomes/tomato) and pick
**CSR / FW11.3** from the examples menu beside **Show**.

[Mu et al. (2017)](https://doi.org/10.1371/journal.pgen.1006930) found that
CSR-D underlies the fruit weight locus FW11.3. It is a 1,406 bp deletion with a
22 bp insertion at the 3' end of _CSR_, and it truncates the protein.

- In the page's map, the row under the genes holds the assemblies within 50 bp
  of Micro-Tom's length at every site.
- Each row under it is a form found in other assemblies.
- Purple marks sequence shorter than Micro-Tom's, and yellow marks longer.

<Figure caption="The tomato page at CSR (LOC101262990). The callout marks the 1.4 kb deletion in the CSR-D row, the form in Heinz1706, M82, TS-60, TS-9 and VF36. The boxed button opens the window in JBrowse." src="/img/pangenome/genomes_tomato_csr.png" />

## Draw CSR's bubble as a force-directed graph

**Open in JBrowse** opens the window in a new tab with:

- Micro-Tom's RefSeq genes
- a **Known alleles** row naming CSR-D
- the graph, as the track **Tomato pangenome, read from the walk file**
- the graph's bubbles

To open the graph in your own JBrowse, add Micro-Tom as the GenArk hub describes
it. The hub's alias table maps the RefSeq names (`NC_090810.1`) to the graph's
names (`chr1` to `chr12`):

```json
{
  "name": "GCF_036512215.1",
  "displayName": "Micro-Tom (SLM_r2.1)",
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "GCF_036512215.1-ReferenceSequenceTrack",
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://genome-browser.s3.amazonaws.com/hubs/GCF/036/512/215/GCF_036512215.1/GCF_036512215.1.2bit",
      "chromSizes": "https://genome-browser.s3.amazonaws.com/hubs/GCF/036/512/215/GCF_036512215.1/GCF_036512215.1.chrom.sizes.txt"
    }
  },
  "refNameAliases": {
    "adapter": {
      "type": "RefNameAliasAdapter",
      "refNameColumnHeaderName": "ucsc",
      "uri": "https://genome-browser.s3.amazonaws.com/hubs/GCF/036/512/215/GCF_036512215.1/GCF_036512215.1.chromAlias.txt"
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
    "uri": "https://genome-browser.s3.amazonaws.com/hubs/GCF/036/512/215/GCF_036512215.1/bbi/GCF_036512215.1_SLM_r2.1.ncbiRefSeq.bb",
    "aggregateField": "name2"
  }
}
```

The graph track reads the walk file, which lists each assembly's route through
the graph:

- `walksUri` is the file's full address without `.walks.gz`. For a file beside
  `config.json`, replace it with
  `"walksLocation": { "uri": "tomato-microtom-minigraph.parted.MicroTom.walks.gz" }`
  and
  `"walksIndex": { "uri": "tomato-microtom-minigraph.parted.MicroTom.walks.gz.idx" }`
- `eventsLocation` names a file made
  [from the walk file](#reproduce-it-end-to-end): each assembly's route without
  its changes under 1,000 bp. The track draws a view wider than 5 Mb from it, up
  to a whole chromosome. Yours is
  `tomato-microtom-minigraph.MicroTom.walks.gz.events.gz`
- `assemblyNameToPanSN` maps the assembly to its name in the graph, as in
  `MicroTom#1#chr11`

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "tomato_minigraph_walks",
  "name": "Tomato assemblies through the pangenome, read from the walk file",
  "assemblyNames": ["GCF_036512215.1"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.parted.MicroTom",
    "eventsLocation": {
      "uri": "https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph.parted.MicroTom.walks.gz.paths.events.gz"
    },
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

Type `chr11:60,714,601-60,721,000` into the location box and turn on the gene,
bubble and graph tracks. The graph opens in its force-directed layout, with
Micro-Tom as a straight line and each variant as a loop off it.

<Figure caption="CSR (LOC101262990) on the graph. The colored line is Micro-Tom's path. The dotted arc passes over the 1,464 bp at CSR's 3' end that the CSR-D assemblies skip, holding 22 bp in its place. A thicker line has more walks along it." src="/img/pangenome/tomato_csr_graph.png" />

## Stack four assemblies at CSR, each aligned to the next

A synteny view stacks the assemblies, one row each, with each row aligned to the
row under it by `minimap2`.

`build_tomato_sv_loci.sh` cuts Micro-Tom's window and the stretch of each other
assembly that aligns to it, as files such as `pieces/csr.M82.fa` (`M82.fa`
below). It then aligns each row to the next:

<!-- from: scripts/build_tomato_sv_loci.sh -->

```bash
# -c writes the CIGAR the view draws indels from, --eqx splits its matches
#   from its mismatches
# asm20 lets a chain run between the copies of a tandem duplication
# --secondary=no keeps each pair's primary chains
minimap2 -c --eqx -x asm20 --secondary=no M82.fa Heinz1706.fa > adjacent.paf
```

NCBI has no annotation for these assemblies, so
[Liftoff](https://github.com/agshumate/Liftoff) lifts Micro-Tom's RefSeq genes
onto each row. The script writes the window's genes as `lift/csr.MicroTom.gff3`
(`MicroTom.gff3` below):

<!-- from: scripts/build_tomato_sv_loci.sh omits: -u -->

```bash
# -copies -sc 0.98: also place a second copy of a gene at 98% identity or
#   more, which is what a tandem duplication holds
liftoff -copies -sc 0.98 -g MicroTom.gff3 -o M82.liftoff.gff3 M82.fa MicroTom.fa
```

The script puts both files on whole-chromosome coordinates and writes a
`config.json` with:

- an assembly and a gene track for each row
- one synteny track over every pair of neighbors

A three-line map at the top of the script names _CSR_, _SlKLUH_ and _STM3_, and
`refseq_gene` keeps the RefSeq id. The session below opens the _CSR_ stack.
Point `config=` at your copy to open yours:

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

<Figure caption="CSR in four assemblies, each aligned to the row below. The white wedge between TS-623 and Heinz1706 is the CSR-D deletion. Liftoff's CSR is shorter on Heinz1706 and M82, which have it." src="/img/multiway_synteny/tomato_csr_stack.png" />

## Count SlKLUH copies at fw3.2

_SlKLUH_ encodes a cytochrome P450 that regulates organ size. Alonge et al.
(2020) found a tandem duplication of about 50 kb at fw3.2, holding _SlKLUH_ and
two more genes, that raises their expression and fruit weight (their Figures 5B
and 5C).

We take _SlKLUH_ to be RefSeq's LOC101258933, described as cytochrome P450
78A5-like (KLUH is CYP78A5). _ABCB21_ and LOC101258639 sit beside it.

On the graph, at `chr3:61,640,001-61,680,000`, the extra copies are long routes
off Micro-Tom's path. Those routes also skip part of it, so TS-60, TS-623, TS-9
and VF36 look as if they lost LOC101259522 and LOC101259227, which their
assemblies have.

Count copies on the assemblies instead. The track **fw3.2 in wild, cherry and
cultivated tomato assemblies, each aligned to SL4.0 (minimap2)** aligns ten
assemblies to Heinz 1706 (SL4.0):

- A box marks each copy of the repeated unit.
- Each copy is aligned on its own, so a lane with two copies sends two ribbons
  to SL4.0's one.

Open the track under SL4.0's genes:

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

`laneGeneTracks`, set to `["{assembly}-fw32_copies"]` in the track's display,
draws each assembly's copies as the boxes on its lane.

<Figure caption="fw3.2 in ten assemblies, as lanes under Heinz 1706 (SL4.0). Each label starts a copy of the unit holding SlKLUH (Solyc03g114940). The wild and cherry assemblies hold one, TS-60 and VF36 two, and the four M82 assemblies three, two, one and one." src="/img/pangenome/tomato_fw32_lanes.png" />

## Count STM3 copies at sb1

_STM3_ (SISTER OF TM3) is a MADS-box gene beside _TM3_ on chromosome 1. Alonge
et al. (2020) describe two alleles:

- M82 has a 22 kb tandem duplication holding _STM3_, which raises its expression
  (their Figure 6D).
- The single-copy allele, sb1, partly suppresses the inflorescence branching of
  plants with both _j2_<sup>TE</sup> and _ej2_<sup>W</sup>.

We take _STM3_ to be RefSeq's LOC101259089, the SOC1-like MADS-box gene next to
_TM3_ (LOC544075). Its copies sit 22.5 kb apart in the M82 assembly, which
matches the paper.

On the graph, at `chr1:81,276,001-81,316,000`, the extra copies are long routes
off Micro-Tom's path, and M82 looks as if it lost most of _STM3_, which its
assembly has twice. The session below stacks Micro-Tom over TS-60, M82 and
Heinz1706, with each copy of _STM3_ as a gene model:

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
            "trackLabels": "hidden",
            "tracks": [{ "trackId": "tomato_genes_MicroTom", "height": 80 }]
          },
          {
            "assembly": "TS-60",
            "loc": "chr1:80,771,499-80,871,499",
            "trackLabels": "hidden",
            "tracks": [{ "trackId": "tomato_liftoff_TS-60", "height": 50 }]
          },
          {
            "assembly": "M82",
            "loc": "chr1:79,991,491-80,113,953",
            "trackLabels": "hidden",
            "tracks": [{ "trackId": "tomato_liftoff_M82", "height": 50 }]
          },
          {
            "assembly": "Heinz1706",
            "loc": "chr1:80,707,478-80,852,402",
            "trackLabels": "hidden",
            "tracks": [{ "trackId": "tomato_liftoff_Heinz1706", "height": 50 }]
          }
        ],
        "tracks": ["tomato_sv_loci_adjacent"],
        "encoding": { "color": "strand" },
        "mark": { "interpolate": "bump" },
        "levelHeights": [50, 50, 50]
      }
    ]
  }
}
```

<Figure caption="sb1 in four assemblies, each aligned to the row below. Micro-Tom and TS-60 have one copy of STM3 (LOC101259089), M82 two and Heinz1706 three. Heinz1706's count is ours; Alonge et al.'s Heinz 4.0 has gaps here." src="/img/multiway_synteny/tomato_sb1_stack.png" />

## Turn each accession's reads into a depth bigWig

A homozygous line with two copies has twice as many reads over the duplication
as over its flanks, so that ratio is its copies per haplotype.

Download [SL4.0.fa.gz](https://jbrowse.org/demos/tomato/SL4.0.fa.gz) (248 MB),
decompress it, and list its chromosome sizes for the bigWig step:

```bash
samtools faidx SL4.0.fa
cut -f1,2 SL4.0.fa.fai >SL4.0.chrom.sizes
```

Align the accession's reads to it, keeping primary alignments at MAPQ 20 or
more:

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
    $4 > s { n[int(($4 - 1 - s) / 1000)]++ }
    END {
      for (b in n) { p = s + b * 1000; if (p + 1000 < ds - 20000 || p > de + 20000) { f += n[b]; k++ } }
      for (b in n) print "SL4.0ch03", s + b * 1000, s + b * 1000 + 1000, n[b] * k / f
    }' | sort -k2,2n >sample.bedGraph
```

The build script also corrects each bin by its depth per copy across all the
accessions, which evens out bins that repeats leave short. It drops the bins too
short to correct, which are the blank columns in the figure below.

Write the bigWig:

<!-- from: scripts/build_tomato_fw32_depth.sh -->

```bash
bedGraphToBigWig sample.bedGraph SL4.0.chrom.sizes sample.bw
```

M9 is SL4.0ch03:59,220,242. A is the derived allele and G the ancestral. Column
5 of the pileup lists the base each read carries there:

```bash
samtools mpileup -r SL4.0ch03:59220242-59220242 -Q 20 sample.bam
```

## Load the accessions as rows with a samples table

Write a samples table, `samples.tsv`. Its first column is the bigWig's name
without `.bw`, and `copies` is the depth ratio over the duplication, rounded:

```text
name	group	copies	M9
BGV006775	SP	1	ancestral
PI129033	SLC	2	derived
M82	SLL	3	derived
```

The rows keep the order of `bigWigs`, so list wild, cherry, then big-fruited,
with the most copies first in each. `rows` colors each row by its copies and
draws the group and M9 as columns beside the labels:

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "fw32_depth",
  "name": "Short-read depth at fw3.2 over each accession's flanks",
  "assemblyNames": ["SL4.0"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "bigWigs": ["BGV006775.bw", "PI129033.bw", "M82.bw"],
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
copies per haplotype**, draws 67 accessions the same way. A subtitle gives each
row's depth ratio and its reads over M9 (`64A` is 64 reads of A):

```json live config=https://jbrowse.org/demos/tomato/config.json
{
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "SL4.0",
      "loc": "SL4.0ch03:59,150,001-59,315,000",
      "tracks": ["SL4.0-ITAG4.0", "SL4.0-fw32_depth"]
    }
  ]
}
```

<Figure caption="fw3.2 depth in 67 accessions, grouped wild (SP), cherry (SLC) and big-fruited (SLL). A darker row has more copies. The wild rows hold one, and most big-fruited rows two or three. Magenta in the third column marks the derived M9." src="/img/pangenome/tomato_fw32_depth_rows.png" />

- Every row with extra copies and an M9 call has the derived M9. The wild rows
  have neither.
- Four one-copy rows have the derived M9 too, Heinz 1706 among them.
- Micro-Tom's row uses reads from Lin et al.'s accession TS-7, which holds two
  copies. The SLM_r2.1 assembly holds one.

## Open the chromosome under Lin 2014's sweeps

[Lin et al. (2014)](https://doi.org/10.1038/ng.3117) compared 360 accessions and
found two kinds of sweep:

- **domestication**, where cherry tomatoes lost the diversity of _S.
  pimpinellifolium_
- **improvement**, where big-fruited tomatoes lost the diversity of cherry ones

Open their sweeps (Supplementary Tables 7 and 8) over chromosome 3, with a
diversity ratio we computed from their genotypes in 100 kb windows. Both are
lifted from SL2.40 to SL4.0:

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

<Figure caption="Chromosome 3 of SL4.0: Lin 2014's sweeps, over the diversity of big-fruited tomatoes relative to wild ones (log2). A bar below 0 means less diversity in the big-fruited. fw3.2, shaded, is inside improvement sweep IS054." src="/img/pangenome/tomato_fw32_ch03_sweeps.png" />

## Compare expression in carriers and non-carriers

Alonge et al. measured the vegetative apex with 3' RNA-seq, three replicates per
accession.

- `build_tomato_fw32_expression.sh` aligns those reads.
- `build_tomato_fw32_depth.sh` counts them on _SlKLUH_ and on a control,
  Solyc03g114920, the best expressed gene beside the duplication.
- The chart compares carriers (two copies or more) with non-carriers, leaving
  out replicates of under a million reads.

Draw it from the depth build's output folder, `tomato_fw32_depth`, which the
script takes as its first argument:

```bash
python3 tomato_fw32_expression_chart.py tomato_fw32_depth expression_chart.png
```

<Figure caption="SlKLUH apex expression. The 13 carriers (blue) have a median 1.67 times that of the 10 non-carriers (grey), and the control gene does not rise with them. Bars are an accession's median and dots its replicates. TR00019 and EA00940 have one copy and the derived M9." src="/img/pangenome/tomato_fw32_expression.png" />

## Reproduce it end to end

Two scripts build the graph and the stacks. They need GNU tools, so run them on
Linux.

[`build_tomato_pangenome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_tomato_pangenome.sh)
downloads the assemblies and builds the graph:

- `FETCH_ONLY=1` stops it after the download, which keeps about 35 GB of
  sequence.
- The graph took 6.9 hours of `minigraph` time on 8 threads.

[`build_tomato_sv_loci.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_tomato_sv_loci.sh)
builds the stacks from those assemblies:

- cuts each locus from Micro-Tom, and the stretch of each other assembly that
  aligns to it
- aligns each row to the row under it with `minimap2`
- lifts Micro-Tom's RefSeq genes onto every row with Liftoff
- writes a `config.json` that opens the result on whole-chromosome coordinates

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_tomato_pangenome.sh
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_tomato_sv_loci.sh
FETCH_ONLY=1 bash build_tomato_pangenome.sh tomato_pangenome
bash build_tomato_sv_loci.sh tomato_pangenome tomato_sv_loci   # writes ./tomato_sv_loci/
```

Run the first script again without `FETCH_ONLY` to build the graph, its bubbles
and the walk file. For the walk file, `minigraph --vc` maps each assembly onto
the graph again, one at a time:

- Each mapping took 16 to 32 minutes on 8 threads and peaked at 36 to 44 GB of
  RAM, since it holds the whole graph's index.
- `VC_MAX_GB` (56 by default) caps each mapping's virtual memory.

```bash
bash build_tomato_pangenome.sh tomato_pangenome   # graph, bubbles and walk file
```

Its walk step, for one assembly:

<!-- from: scripts/build_tomato_pangenome.sh -->

```bash
# --vc: the path as segment ids, which from-gaf reads
minigraph -cxasm --vc -t 8 tomato-microtom-minigraph.rgfa.gz M82.pansn.fa > M82.gaf
# the gaps in the assemblies, runs of 10 N or more
seqtk gap -l 10 M82.pansn.fa > gaps.bed
seqtk gap -l 10 VF36.pansn.fa >> gaps.bed
# one GAF per assembly, Micro-Tom left out: its walk comes from the rGFA's own
# tags
gfa-to-tabix from-gaf tomato-microtom-minigraph.rgfa.gz M82.gaf VF36.gaf --gaps gaps.bed -o walks.gfa.gz
# --walks: write tomato-microtom-minigraph.MicroTom.walks.gz and its index, in
#   Micro-Tom's coordinates
gfa-to-tabix walks.gfa.gz --walks --refs MicroTom --gaps gaps.bed -o tomato-microtom-minigraph
# events: write tomato-microtom-minigraph.MicroTom.walks.gz.events.gz and its index, each
#   assembly's route without its changes under 1,000 bp, for wide views
gfa-to-tabix events tomato-microtom-minigraph.MicroTom.walks.gz
```

For loci of your own, edit `LOCI` at the top of the second script. Each line has
a locus id, Micro-Tom's window and the rows top to bottom, Micro-Tom first.

Three more scripts build the fw3.2 tracks, also on Linux. Together they take
hours.

`build_tomato_fw32_expression.sh` aligns the paper's apex RNA-seq genome-wide.
It needs the 35 GB `FETCH_ONLY` download above.

`build_tomato_fw32_depth.sh` builds the depth rows:

- streams the first 4 million read pairs of 48 SRA runs, and only the reads near
  fw3.2 of the 22 runs SRA holds sorted by position
- keeps the reads that seed near fw3.2 and aligns them to all of SL4.0
- writes each row's bigWig, its copies and its reads over M9
- lifts Lin 2014's genotypes and sweeps to SL4.0 and computes M9 frequency and
  diversity
- counts the expression for the chart, given the expression script's output

`M9_SPOTS=20000000`, which the hosted build set, also scans the next 16 million
spots of the 48 runs for reads over M9. That adds about three hours.

`build_tomato_fw32_lanes.sh` fetches each lane's chromosome 3, aligns its
stretch at fw3.2 to SL4.0's, finds the copies and adds the lanes to the depth
build's `config.json`.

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
- [](/docs/tutorials/pangenome_hprc)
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
