---
title: 'Build a structural-variant pangenome with minigraph (C. elegans)'
sidebar_label: Pangenome (minigraph)
description:
  Check a panel of assemblies, build a graph of their structural variants with
  minigraph, list which strain has each variant, and compare the strains as rows
  with their genes in JBrowse
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Building a graph
---

Structural variants add, remove or move 50 bp or more of sequence, and can take
whole genes with them. We find them in 39 wild strains of the nematode
_Caenorhabditis elegans_. Below are _peel-1_ and _zeel-1_, a poison and its
antidote, which the reference strain N2 has and some wild strains lack.

<Figure caption="peel-1 and zeel-1 in N2 (ce11) and three wild strains of C. elegans, one strain per row. A gray ribbon joins sequence that aligns between a row and the next." src="/img/pangenome/worm_peel1_rows.png" />

We build the pangenome with `minigraph`, which looks for structural variants
alone. It takes less computing time than Minigraph-Cactus, which also finds
single-base variants
([comparison](/docs/tutorials/pangenome_cactus#which-graph-builder)).

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- to build: [`minigraph`](https://github.com/lh3/minigraph), the `k8` JavaScript
  shell that runs minigraph's scripts, `minimap2`, bcftools, htslib (`bgzip`,
  `tabix`), samtools, [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix) and
  [`seqtk`](https://github.com/lh3/seqtk)
- for the genes: [Liftoff](https://github.com/agshumate/Liftoff) and the
  [JBrowse CLI](/docs/cli)
- to look at the graph in your own JBrowse, version 5: the GraphGenomeView
  plugin, [from the plugin store](/docs/user_guides/plugin_store)
- for the [whole build](#reproduce-it-end-to-end), also NCBI's `datasets`,
  gfatools, [`purge_dups`](https://github.com/dfguan/purge_dups) and the SRA
  toolkit

<!-- BEGIN GENERATED TUTORIAL_INSTALL minigraph,k8,bcftools,htslib,gfatools,gfa-to-tabix@6.9.0+,seqtk,datasets,minimap2,purge_dups,sra-tools,samtools,liftoff,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install bcftools tabix seqtk minimap2 sra-toolkit samtools
# or conda, which has every tool above
conda install -c bioconda -c conda-forge minigraph k8 bcftools htslib \
  gfatools seqtk ncbi-datasets-cli minimap2 purge_dups sra-tools samtools \
  liftoff
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
# gfa-to-tabix 6.9.0 or later
cargo install gfa-to-tabix
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL minigraph,k8,bcftools,htslib,gfatools,gfa-to-tabix@6.9.0+,seqtk,datasets,minimap2,purge_dups,sra-tools,samtools,liftoff,jbrowse-cli -->

## The data

The commands take FASTA files of your own, and the tracks read our finished
files by URL.

- **Reference:** ce11, the N2 genome. Unzip UCSC's
  [ce11.fa.gz](https://genome-browser.s3.amazonaws.com/goldenPath/ce11/bigZips/ce11.fa.gz)
  as `ce11.fa`.
- **Strains:** 39 long-read assemblies from GenBank, one per isotype (CaeNDR's
  grouping of strains that share a genome). They come from Lee et al. (2021),
  Konan University, the Wellcome Sanger Institute and three single submissions.
  The [README](https://jbrowse.org/demos/celegans_pangenome/README.txt) lists
  the accessions.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                             | File                                                                                                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ce11 (WBcel235), as 2bit                                               | [ce11.2bit](https://genome-browser.s3.amazonaws.com/goldenPath/ce11/bigZips/ce11.2bit)                                                                                    |
| Each strain's allele at every variant                                  | [celegans-ce11-minigraph.vcf.gz](https://jbrowse.org/demos/celegans_pangenome/celegans-ce11-minigraph.vcf.gz)                                                             |
| Each strain's route through the graph                                  | [celegans-ce11-minigraph.parted.ce11.walks.gz](https://jbrowse.org/demos/celegans_pangenome/celegans-ce11-minigraph.parted.ce11.walks.gz)                                 |
| Each strain's route without its changes under 1,000 bp, for wide views | [celegans-ce11-minigraph.parted.ce11.walks.gz.paths.events.gz](https://jbrowse.org/demos/celegans_pangenome/celegans-ce11-minigraph.parted.ce11.walks.gz.paths.events.gz) |
| ce11 and three strains, each aligned to the others                     | [celegans_rows.pif.gz](https://jbrowse.org/demos/celegans_pangenome/rows/celegans_rows.pif.gz)                                                                            |
| ce11's genes on each strain, such as DL238's                           | [DL238.liftoff.gff3.gz](https://jbrowse.org/demos/celegans_pangenome/liftoff/DL238.liftoff.gff3.gz)                                                                       |
| MY2693's Illumina reads around _plg-1_                                 | [MY2693_illumina.plg1.bam](https://jbrowse.org/demos/celegans_pangenome/plg1_reads/MY2693_illumina.plg1.bam)                                                              |
| MY2693's PacBio HiFi reads around _plg-1_                              | [MY2693_hifi.plg1.bam](https://jbrowse.org/demos/celegans_pangenome/plg1_reads/MY2693_hifi.plg1.bam)                                                                      |

</details>

## Check the assemblies before building the graph

A mistake in an assembly becomes a variant in the graph. Align each assembly to
the reference and look for three kinds of mistake:

<!-- from: scripts/build_celegans_pangenome.sh -->

```bash
# -x asm20: assembly to a reference up to about 20% divergent
# --secondary=no: each stretch of a contig at its best placement only
minimap2 -t 8 -cx asm20 --secondary=no ce11.fa asm.fa > asm.vsref.paf
```

- **Regions assembled twice.** The assembly is longer than the others, and two
  contigs cover the same part of the reference. JU310 was 114 Mb, where most of
  the panel is near 103 Mb, and covered 8 Mb twice.
  [purge_dups](https://github.com/dfguan/purge_dups) removes the copies, given
  the assembly's own reads.
- **Contigs that are no part of the genome.** Drop contigs under 5% or over 95%
  GC, and mitochondrial contigs unless every assembly has one.
- **Contigs inside other contigs.** Align the short contigs to the whole
  assembly, and drop those that lie in a longer contig at 97% identity or more.

[`build_celegans_pangenome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_celegans_pangenome.sh)
does all three, and lists each contig it dropped in
[qc.dropped.tsv](https://jbrowse.org/demos/celegans_pangenome/qc.dropped.tsv).
Neither minigraph nor these checks need masked repeats.

## Build the C. elegans graph

Name each sequence `sample#haplotype#contig`, in ce11 and in every strain, so
the graph's parts can be traced to a strain:

```bash
sed 's/^>/>CB4856#1#/' CB4856.fa > CB4856.pansn.fa
```

- The reference's names after the prefix (`chrI`) must be the ones JBrowse uses.
- Give minigraph the reference first, then the most complete assemblies, since
  it adds them to the graph in that order.

<!-- from: scripts/build_celegans_pangenome.sh -->

```bash
# -xggs: build a graph; -c: align to the base, which minigraph recommends here
minigraph -cxggs -t 8 ce11.pansn.fa CB4856.pansn.fa KR314.pansn.fa ... JU1395.pansn.fa > worm.rgfa
# -k: keep worm.rgfa beside worm.rgfa.gz
bgzip -k worm.rgfa
```

The 40 genomes took an hour on 16 threads.

## Make the callset

The graph does not say which strain has a variant. To find out, map each
assembly back to the graph, the reference too:

<!-- from: scripts/build_celegans_pangenome.sh -->

```bash
# -xasm: assembly to graph
# --call: this assembly's route through each variant, one line per variant
minigraph -cxasm --call -t 8 worm.rgfa.gz CB4856.pansn.fa > CB4856.call.bed
```

Two scripts from minigraph's repository join these files into one VCF. The
bioconda package leaves them out, so download them:

```bash
MGUTILS=https://raw.githubusercontent.com/lh3/minigraph/2f569ebe3071fcb242f1bf0eabbb917941b47239/misc
curl -fsSL -o mgutils.js "$MGUTILS/mgutils.js"
curl -fsSL -o mgutils-es6.js "$MGUTILS/mgutils-es6.js"
```

The VCF needs a header with the reference's chromosomes and two tags the scripts
don't declare:

```bash
curl -fsSL -o ref.chrom.sizes https://jbrowse.org/ucsc/ce11/ce11.chrom.sizes
```

<!-- from: scripts/build_celegans_pangenome.sh -->

```bash
{
  awk '{ printf "##contig=<ID=%s,length=%d>\n", $1, $2 }' ref.chrom.sizes
  echo '##INFO=<ID=END,Number=1,Type=Integer,Description="End of the bubble">'
  echo '##INFO=<ID=AN,Number=1,Type=Integer,Description="Number of called alleles">'
} > header.txt
```

List the samples in the order of the call files, the reference first:

```bash
printf '%s\n' ce11 CB4856 KR314 > samples.txt
```

Merge the call files, one per name in `samples.txt`:

<!-- from: scripts/build_celegans_pangenome.sh -->

```bash
# sed: drop the PanSN prefix on the graph's sequence names, so CHROM is chrI
paste ce11.call.bed CB4856.call.bed KR314.call.bed \
  | k8 mgutils.js merge -s samples.txt - \
  | sed 's/^ce11#1#//' | cat header.txt - > merged.bed
```

Convert the merged calls to VCF:

<!-- from: scripts/build_celegans_pangenome.sh -->

```bash
# -r0: the first column is the reference
# -a: the most alternate alleles a record lists, here one per assembly; a
#   smaller cap merges the rarer alleles into the last one
# annotate --set-id: the bubble's end segments as the record ID
# view -i: keep the records where the reference's own call is allele 0
# view -s ^ce11: drop the reference's own column
k8 mgutils-es6.js merge2vcf -r0 -a "$(wc -l < samples.txt)" merged.bed \
  | bcftools annotate --set-id '%INFO/VS%INFO/VE' -Ou \
  | bcftools view -i 'GT[0]="ref"' -Ou \
  | bcftools view -s ^ce11 -Ou \
  | bcftools sort -Oz -o worm.vcf.gz
tabix -p vcf worm.vcf.gz
```

A strain with no contig across a variant has no call there.

## Make the walk file

The graph track reads each strain's route through the graph from a walk file.
Map each strain once more to make it:

<!-- from: scripts/build_celegans_pangenome.sh -->

```bash
# --vc: the path as segment ids, which from-gaf reads
minigraph -cxasm --vc -t 8 worm.rgfa.gz CB4856.pansn.fa > CB4856.gaf
# the gaps in the assemblies, runs of 10 N or more
seqtk gap -l 10 CB4856.pansn.fa > gaps.bed
seqtk gap -l 10 DL238.pansn.fa >> gaps.bed
# one GAF per assembly, the reference left out: its walk comes from the
# rGFA's own tags
gfa-to-tabix from-gaf worm.rgfa.gz CB4856.gaf DL238.gaf --gaps gaps.bed -o walks.gfa.gz
# --walks: write worm.ce11.walks.gz and its index, in ce11's coordinates
gfa-to-tabix walks.gfa.gz --walks --refs ce11 --gaps gaps.bed -o worm
# events: write worm.ce11.walks.gz.events.gz and its index, each
#   assembly's route without its changes under 1,000 bp, for wide views
gfa-to-tabix events worm.ce11.walks.gz
```

A run of N is a gap in an assembly, and an insertion or deletion beside one says
nothing about the strain. With `--gaps`, a walk stops there and the walk file
marks the gap. If `gaps.bed` comes out empty, leave both `--gaps` out.

## Load the genome, the callset and the graph

We load the genome and its RefSeq genes as the
[ce11 page of genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/ce11/) does:

```json addassembly genome=ce11
{
  "name": "ce11",
  "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/ce11/bigZips/ce11.2bit",
  "refNameAliases": {
    "uri": "https://jbrowse.org/ucsc/ce11/ce11.chromAlias.txt"
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "ce11_ncbiRefSeq_ucsc",
  "name": "NCBI RefSeq genes (ce11)",
  "assemblyNames": ["ce11"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/ucsc/ce11/ncbiRefSeq.gff.gz",
    "csi": true
  },
  "displayDefaults": { "labels": { "description": { "show": false } } }
}
```

In the callset, `ALEN` lists the length of each allele, N2's first. The label
below prints them, and `encoding.color` compares them: a variant is orange, a
deletion, where no allele is longer than N2's, and purple, an insertion, where
none is shorter:

```json addtrack loc=chrI:2,334,601-2,358,800
{
  "type": "VariantTrack",
  "trackId": "celegans_pangenome_vcf",
  "name": "C. elegans pangenome callset",
  "assemblyNames": ["ce11"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/celegans_pangenome/celegans-ce11-minigraph.vcf.gz"
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "rows": { "field": "sample" },
      "encoding": {
        "color": {
          "field": "jexl:max(feature.INFO.ALEN) <= feature.INFO.ALEN[0] ? '#ff7f00' : min(feature.INFO.ALEN) >= feature.INFO.ALEN[0] ? '#800080' : ''",
          "scale": {
            "type": "identity",
            "domain": ["#ff7f00", "#800080"],
            "names": ["Deletion", "Insertion"]
          },
          "legend": { "title": "Against N2" }
        }
      },
      "records": {
        "labels": {
          "name": { "show": false },
          "description": "jexl:join(', ', feature.INFO.ALEN) + ' bp'"
        }
      }
    }
  ]
}
```

In the graph track:

- `walksUri` is the walk file's full address without `.walks.gz`. For a file
  beside `config.json`, replace it with
  `"walksLocation": { "uri": "worm.ce11.walks.gz" }` and
  `"walksIndex": { "uri": "worm.ce11.walks.gz.idx" }`.
- `eventsLocation` names a file made [from the walk file](#make-the-walk-file):
  each assembly's route without its changes under 1,000 bp. The track draws a
  view wider than 5 Mb from it, up to a whole chromosome. Yours is
  `worm.ce11.walks.gz.events.gz`.
- `assemblyNameToPanSN` gives the reference's name in the graph.

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "celegans_minigraph_graph",
  "name": "C. elegans pangenome, read from the walk file",
  "assemblyNames": ["ce11"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://jbrowse.org/demos/celegans_pangenome/celegans-ce11-minigraph.parted.ce11",
    "eventsLocation": {
      "uri": "https://jbrowse.org/demos/celegans_pangenome/celegans-ce11-minigraph.parted.ce11.walks.gz.paths.events.gz"
    },
    "assemblyNameToPanSN": { "ce11": "ce11#1" }
  }
}
```

## Find the strains without peel-1 and zeel-1 {#peel-1}

CB4856, a strain from Hawaii, lacks both genes. When it is crossed with N2, the
hybrids live, but about a quarter of the embryos die when the hybrids
self-fertilize (Seidel et al. 2008). The hybrid's sperm all carry the toxin
PEEL-1, and the embryos that die are those that inherited no copy of _zeel-1_,
the antidote (Seidel et al. 2011).

1. Click **Open or rebuild this view** under the figure at the top, then **Open
   in JBrowse Web**.
2. Open the track selector at the top left and turn off **C. elegans strains as
   rows (minimap2)**.
3. Type `chrI:2,334,601-2,358,800` in the location box.
4. Turn on **NCBI RefSeq genes (ce11)**, **C. elegans pangenome callset** and
   **C. elegans pangenome, read from the walk file**.
5. Right-click the long orange bar under the two genes and pick **Sort rows by
   genotype here**.
6. In the graph track's menu, open **Graph settings...** and set **Bubble
   spread** to **Compress lengths**, so that long and short segments both fit.

<Figure caption="The callset sorted at the variant over zeel-1 (blue) and peel-1 (red), one row per strain, above the graph. Orange rows lack the genes, and gray rows have them." src="/img/pangenome/worm_peel1.png" />

- Sixteen of the 39 strains lack the two genes. The minimap2 alignments and the
  lifted genes [below](#lane-genes) agree for every strain.
- In the graph, the genes are on ce11's gray line. The routes of the sixteen
  strains arc over it, dotted where they skip N2's 19 kb and black for the 1 to
  4 kb they have in its place.
- Every variant is relative to N2, so sequence that N2 has and others lack
  appears as a deletion, even if N2 gained it.

## Stack the strains as rows

Stacked rows show which genes a variant removes and what is in their place. Pick
a few strains, with and without the variant, and align every pair:

<!-- from: scripts/build_celegans_pangenome.sh -->

```bash
# for each pair of ce11, CB4856, CB4852 and DL238, added to one file
# .pansn.fa: JBrowse reads the strain from the name before the first #
minimap2 -t 8 -cx asm20 --secondary=no ce11.pansn.fa CB4856.pansn.fa >> celegans_rows.paf
```

<!-- from: scripts/build_celegans_pangenome.sh -->

```bash
jbrowse make-pif celegans_rows.paf --csi
```

Each pair took about two minutes on 12 threads. In the track:

- `assemblyNames` gives the order of the rows. Put a strain with the genes
  between two without them, because a ribbon compares a row with its neighbors
  only.
- Each strain must also be loaded as an assembly, as
  [the next section](#lane-genes) does.

```json addtrack loc=chrI:2,330,601-2,366,000
{
  "type": "SyntenyTrack",
  "trackId": "celegans_rows",
  "name": "C. elegans strains as rows (minimap2)",
  "assemblyNames": ["ce11", "CB4856", "CB4852", "DL238"],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "https://jbrowse.org/demos/celegans_pangenome/rows/celegans_rows.pif.gz",
    "csi": true,
    "assemblyNames": ["ce11", "CB4856", "CB4852", "DL238"]
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "height": 380,
      "laneGeneTracks": ["ce11_ncbiRefSeq_ucsc", "celegans_liftoff_{assembly}"],
      "encoding": {
        "color": {
          "field": "name",
          "scale": {
            "domain": ["zeel-1", "peel-1"],
            "range": ["#1f77b4", "#d62728"],
            "unknown": "#9a9a9a"
          },
          "legend": { "title": "Gene" }
        }
      },
      "ribbons": {
        "encoding": {
          "color": {
            "field": "strand",
            "scale": {
              "domain": ["1", "-1"],
              "range": ["#a8a8a8", "cornflowerblue"],
              "names": ["Same direction", "Opposite direction"]
            }
          }
        }
      }
    }
  ]
}
```

Turn off the callset and the graph, type `chrI:2,330,601-2,366,000`, and turn on
**C. elegans strains as rows (minimap2)**.

- CB4856 and DL238 have the genes on either side, _ugt-31_ and _nekl-1_, and a
  gap between them.
- The label at the right end of a row gives what is in the gap: 2.6 kb in CB4856
  for N2's 19 kb.
- CB4852 has both genes, as N2 does.
- The ribbons over _ugt-31_ are in pieces because the sequence there differs
  between strains with and without the genes.

The rows follow ce11 to any other location. A row that is blue from end to end
may not be an inversion, because a contig can be stored in either direction.
Look at the size of the alignment first.

### Lift ce11's genes onto each strain {#lane-genes}

NCBI has no gene annotation for these strains, so we place ce11's genes on them.
[Liftoff](https://github.com/agshumate/Liftoff) aligns each reference gene to
the strain and writes the genes it finds as GFF3. Use the FASTA without the
`DL238#1#` prefix:

<!-- from: scripts/build_celegans_pangenome.sh -->

```bash
# the reference's annotation, in the reference FASTA's sequence names
curl -fsS https://jbrowse.org/ucsc/ce11/ncbiRefSeq.gff.gz | gzip -dc > ce11.ncbiRefSeq.gff
# -g: the reference's annotation; -u: the genes Liftoff could not place
# the two FASTAs are the target, then the reference
liftoff -g ce11.ncbiRefSeq.gff -o DL238.liftoff.gff3 -u DL238.unmapped.txt \
  DL238.fa ce11.fa
jbrowse sort-gff DL238.liftoff.gff3 | bgzip > DL238.liftoff.gff3.gz
# -C: a CSI index, which the track's `csi: true` names
tabix -C -p gff DL238.liftoff.gff3.gz
```

Take the contig lengths from the index that Liftoff leaves behind, then load the
strain as an assembly and its genes as a track:

```bash
cut -f1,2 DL238.fa.fai > DL238.chrom.sizes
```

```json addassembly
{
  "name": "DL238",
  "uri": "https://jbrowse.org/demos/celegans_pangenome/liftoff/DL238.chrom.sizes"
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "celegans_liftoff_DL238",
  "name": "DL238 genes (ce11 RefSeq lifted over by Liftoff)",
  "assemblyNames": ["DL238"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/celegans_pangenome/liftoff/DL238.liftoff.gff3.gz",
    "csi": true
  }
}
```

The two other strains differ only in the name. A gene can be missing from a row
because Liftoff could not place it, so check `DL238.unmapped.txt` and the
ribbons before you say a strain lacks it.

## Check a variant against the strain's reads

An assembly can be wrong at a long repeat, so look at the reads before you rely
on one variant.

In N2, the gene _plg-1_ has an 8.9 kb retrotransposon in it, Cer1. N2 males do
not leave the plug on their mates that many wild males do (Palopoli et al.
2008). In the callset, MY2693 lacks this Cer1.

Align MY2693's reads to all of ce11, since Cer1 has other copies in the genome
that a read may belong to:

```bash
# -ax sr: paired short reads; use -ax map-hifi for HiFi reads
minimap2 -ax sr ce11.fa reads_1.fastq reads_2.fastq | samtools sort -o reads.bam
samtools index reads.bam
```

Each track shows read depth, with arcs that join the two reads of a pair, or two
parts of one read, where they align far apart:

```json addtrack loc=chrIII:8,848,501-8,865,500
{
  "type": "AlignmentsTrack",
  "trackId": "celegans_my2693_illumina",
  "name": "MY2693 Illumina reads (CaeNDR)",
  "assemblyNames": ["ce11"],
  "uri": "https://jbrowse.org/demos/celegans_pangenome/plg1_reads/MY2693_illumina.plg1.bam",
  "displayDefaults": {
    "height": 170,
    "pileup": { "show": false },
    "coverage": {
      "height": 60,
      "encoding": { "y": { "scale": { "domainMin": 0, "domainMax": 100 } } }
    },
    "readConnections": { "show": true, "mark": "link" }
  }
}
```

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "celegans_my2693_hifi",
  "name": "MY2693 PacBio HiFi reads",
  "assemblyNames": ["ce11"],
  "uri": "https://jbrowse.org/demos/celegans_pangenome/plg1_reads/MY2693_hifi.plg1.bam",
  "displayDefaults": {
    "height": 170,
    "pileup": { "show": false },
    "coverage": {
      "height": 60,
      "encoding": { "y": { "scale": { "domainMin": 0, "domainMax": 40 } } }
    },
    "readConnections": { "show": true, "mark": "link" }
  }
}
```

Turn off the rows, type `chrIII:8,848,501-8,865,500`, and turn on **MY2693
Illumina reads (CaeNDR)** and **MY2693 PacBio HiFi reads**.

<Figure caption="MY2693's Illumina and PacBio HiFi reads over N2's Cer1, which is shaded. Arcs join read pairs and split reads across it." src="/img/pangenome/worm_plg1_reads.png" />

The depth is near zero across the Cer1, and the arcs go from end to end, so the
reads agree with the callset.

## Reproduce it end to end

[`build_celegans_pangenome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_celegans_pangenome.sh)
builds everything except the read tracks. It runs on Linux in about four hours
with `THREADS=16`. It:

- downloads ce11 and the 39 assemblies from NCBI
- checks them, with 12 GB of PacBio reads for the regions assembled twice
- builds the graph, the callset and the walk file
- aligns the rows and lifts ce11's genes onto every strain

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_celegans_pangenome.sh
bash build_celegans_pangenome.sh celegans_pangenome
```

To open your own run, point each track's `uri` at the files it writes, and give
the graph track `walksLocation` and `walksIndex`.

[`build_celegans_plg1_reads.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_celegans_plg1_reads.sh)
makes the two read tracks. It:

- downloads 9 GB of MY2693's reads from the SRA
- aligns them to ce11, which takes about ten minutes with `THREADS=22`
- keeps the reads around _plg-1_

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_celegans_plg1_reads.sh
bash build_celegans_plg1_reads.sh celegans_plg1_reads
```

## See also

- [](/docs/user_guides/multiway_synteny_display)
- [](/docs/user_guides/multivariant_track)
- [](/docs/user_guides/graph_genome_view)
- [](/docs/tutorials/pangenome_cactus)
- [](/docs/tutorials/pangenome_prepare_graph)

## Citations

- Li et al. (2020).
  [The design and construction of reference pangenome graphs with minigraph](https://doi.org/10.1186/s13059-020-02168-z)
- Guan et al. (2020).
  [Identifying and removing haplotypic duplication in primary genome assemblies](https://doi.org/10.1093/bioinformatics/btaa025)
- Shumate and Salzberg (2021).
  [Liftoff: accurate mapping of gene annotations](https://doi.org/10.1093/bioinformatics/btaa1016)
- Lee et al. (2021).
  [Balancing selection maintains hyper-divergent haplotypes in Caenorhabditis elegans](https://doi.org/10.1038/s41559-021-01435-x)
- Seidel et al. (2008).
  [Widespread genetic incompatibility in C. elegans maintained by balancing selection](https://doi.org/10.1126/science.1151107)
- Seidel et al. (2011).
  [A novel sperm-delivered toxin causes late-stage embryo lethality and transmission ratio distortion in C. elegans](https://doi.org/10.1371/journal.pbio.1001115)
- Palopoli et al. (2008).
  [Molecular basis of the copulatory plug polymorphism in Caenorhabditis elegans](https://doi.org/10.1038/nature07171)
