---
title: Pangenome (rice)
description:
  Load a rice pangenome graph and a callset with one row per assembly, then read
  the Green Revolution semi-dwarf deletion, three grain-width alleles, and the
  90 kb Pup1 insertion as lanes, one per assembly
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

Rice breeders have tracked a few structural variants for decades: the deletion
in _SD1_ that made the Green Revolution's semi-dwarf varieties, deletions
upstream of the grain-width gene _qSW5_, and the _Pup1_ insertion that lets some
varieties grow in phosphorus-poor soil. We find each one in rice assemblies,
cultivated, weedy and wild, aligned with `minigraph` into a graph on AGIS-1.0,
the telomere-to-telomere assembly of the japonica variety Nipponbare.

The graph track draws each bubble, a place where the assemblies' sequences split
and rejoin. A callset made by mapping every assembly back onto the graph lists
which allele each assembly has there, one VCF column per assembly. Nipponbare
has the derived allele at some of these loci, so the ancestral allele appears in
the callset as an insertion in the assemblies with it. We:

- open AGIS-1.0, its RefSeq genes and the graph at _SD1_ from the rice graph
  page, and add the callset as a track
- sort the callset's rows by genotype at the semi-dwarf deletion in _SD1_
- tell three grain-width alleles apart by color in the callset at _qSW5_
- open the _Pup1_ insertion as lanes, one per assembly, each with its own genes
- load the same tracks in your own JBrowse, and build them from the NCBI
  assemblies

The first four start from the rice graph page on
[genomes.jbrowse.org](https://genomes.jbrowse.org/pangenomes/rice), which
launches the JBrowse 5 development build until JBrowse 5 ships.

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- the GraphGenomeView plugin, for the `GraphTrack` below, which needs JBrowse 5;
  until JBrowse 5 ships, that is the
  [development build](https://jbrowse.org/code/jb2/main/). In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store); the
  [portal page](https://genomes.jbrowse.org/pangenomes/rice) already loads it
- to build the graph and the callset:
  [`minigraph`](https://github.com/lh3/minigraph), the `k8` JavaScript shell
  that runs minigraph's `mgutils` scripts, bcftools, htslib (`bgzip`, `tabix`),
  gfatools, [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix) and NCBI's
  `datasets`
- to build the lanes: `minimap2`,
  [Liftoff](https://github.com/agshumate/Liftoff),
  [`miniprot`](https://github.com/lh3/miniprot) and the `jbrowse` CLI

<!-- BEGIN GENERATED TUTORIAL_INSTALL minigraph,k8,bcftools,htslib,gfatools,gfa-to-tabix,datasets,minimap2,liftoff,miniprot,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install bcftools tabix minimap2 miniprot nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge minigraph k8 bcftools htslib \
  gfatools ncbi-datasets-cli minimap2 liftoff miniprot nodejs
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
# gfa-to-tabix 5.3.0 or later
cargo install gfa-to-tabix
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL minigraph,k8,bcftools,htslib,gfatools,gfa-to-tabix,datasets,minimap2,liftoff,miniprot,node,jbrowse-cli -->

## The data

The reference is AGIS-1.0 (GCF_034140825.1) from UCSC GenArk, and the assemblies
are NCBI GenBank records, listed with their accessions in the
[README](https://jbrowse.org/demos/rice_pangenome/README.txt) beside the files.

Nothing to download: the track configs below read the files by URL.
[Build the rice graph](#build-the-rice-graph),
[Make the callset](#make-the-callset) and [Make the lanes](#make-the-lanes)
build them from assemblies of your own.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                         | File                                                                                                                                      |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| AGIS-1.0, as 2bit                                                                  | [GCF_034140825.1.2bit](https://hgdownload.soe.ucsc.edu/hubs/GCF/034/140/825/GCF_034140825.1/GCF_034140825.1.2bit)                         |
| The graph, as rGFA                                                                 | [rice-agis1-minigraph.rgfa.gz](https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.rgfa.gz)                                     |
| Each assembly's walk through the graph, filed by its place on AGIS-1.0             | [rice-agis1-minigraph.Nipponbare.walks.gz](https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.Nipponbare.walks.gz)             |
| Bubbles, where the assemblies' paths split and rejoin                              | [rice-agis1-minigraph.bubbles.bed.gz](https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.bubbles.bed.gz)                       |
| The whole-chromosome overview, with variants under 10 kb folded into the reference | [rice-agis1-minigraph.fold10000.graph.bed.gz](https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.fold10000.graph.bed.gz)       |
| The callset, each assembly's allele at every bubble                                | [rice-agis1-minigraph.vcf.gz](https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.vcf.gz)                                       |
| The lanes, each assembly aligned to the one above it                               | [rice-agis1-minigraph.lanes.pif.gz](https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.lanes.pif.gz)                     |
| Kasalath's genes, lifted from AGIS-1.0, and PSTOL1                                 | [rice-agis1-minigraph.Kasalath.genes.gff3.gz](https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.Kasalath.genes.gff3.gz) |

</details>

## Open SD1 on the rice graph page

We'll start from the rice graph page, which opens AGIS-1.0 with its RefSeq genes
over the graph track, and add the callset to that session.

- Open the [rice graph page](https://genomes.jbrowse.org/pangenomes/rice/),
  which opens on its sd1 example, and press **Open in JBrowse**.
- Add the callset below to the session JBrowse opens.

The callset has a record for each bubble where AGIS-1.0's own call is the
reference allele, and one haploid genotype per assembly. Its alleles are
symbolic (`<X:1>`, `<X:2>`), and the `ALEN` field lists each allele's length,
the reference's first. The display config:

- `rows.field: "haplotype"` draws one row per assembly: blue for a site's
  commonest alternate allele and red for any other, or a color per allele where
  one multiallelic site is the only one in view
- `records.labels.name.show: false` hides each record's ID, which names the
  bubble's end segments
- `records.labels.description` writes the allele lengths on each record in the
  band above the rows, followed by the share of the assemblies with an alternate
  allele

```json addtrack loc=chr1:39,008,001-39,020,000
{
  "type": "VariantTrack",
  "trackId": "rice_pangenome_vcf",
  "name": "Rice pangenome callset",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.vcf.gz"
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "rows": { "field": "haplotype" },
      "records": {
        "labels": {
          "name": { "show": false },
          "description": "jexl:replaceAll(feature.INFO.ALEN + '', ',', ', ') + ' bp'"
        }
      }
    }
  ]
}
```

:::note What the callset leaves out

`minigraph` adds an assembly's sequence to the graph only where it departs from
the graph for 50 bp or more (`-L`), so the callset's records are structural
variants; SNPs and short indels stay in the assemblies. Each allele is the list
of segments its walk takes through the bubble, and two lists that differ by one
short segment are two alleles, as the two 39 bp alleles at _Pup1_ below are. The
graph also depends on the order the assemblies were added, since each one is
aligned to the graph built so far, so another order can split a bubble
differently.

:::

## Sort the callset by genotype at SD1

The semi-dwarf rice varieties of the Green Revolution have defective alleles of
_SD1_, which encodes an oxidase of gibberellin biosynthesis. Monna et al. (2002)
found that the allele from the Taiwanese variety Dee-geo-woo-gen, sd1-d, is a
383 bp deletion from the middle of exon 1 to upstream of exon 2, which shifts
the frame. RefSeq names _SD1_ by its gene ID, LOC4325003, and the rice graph
page's sd1 example opens on it, at `chr1:39,008,001-39,020,000`:

- Right-click the 383 bp record in the callset and pick **Sort rows by genotype
  here**, which moves the assemblies with the deletion to the top.
- In the graph track's menu, open **Graph settings...** and set **Bubble
  spread** to **Compress lengths**, so the kb and bp segments fit one pane.

<Figure caption="SD1 (LOC4325003) with the callset sorted at the 383 bp record, which runs from exon 1 into exon 2, and the assemblies with the deletion at the top; the column at the left is a commoner 237 bp deletion upstream of the gene. On the graph track, the callout marks the 383 bp segment sd1-d skips." src="/img/pangenome/rice_sd1.png" />

## Tell three grain-width alleles apart at qSW5

A deletion upstream of the grain-width gene _qSW5_ (_GW5_, LOC4338011) lowers
its expression and widens the grain. Lee et al. (2015) distinguished three
alleles: Kasalath's, with no deletion; an indica allele with a 950 bp deletion;
and Nipponbare's, with a 1,212 bp deletion. AGIS-1.0 has the 1,212 bp deletion,
so the callset records the other two as alternate alleles of one record.

- Type `chr5:5,374,001-5,390,000` into the location box.
- Right-click the record at `chr5:5,379,833` and pick **Sort rows by genotype
  here**.

<Figure caption="qSW5 (LOC4338011) with the callset sorted at the record upstream of the gene. Blue rows have the commonest allele, with no deletion; red rows have the 950 bp deletion; grey rows have AGIS-1.0's 1,212 bp deletion. On the graph track, the callout marks the 766 bp path the 950 bp deletion takes." src="/img/pangenome/rice_qsw5.png" />

## Open the Pup1 insertion as lanes

Kasalath's _Pup1_ locus, for tolerance of phosphorus-poor soil, holds the
protein kinase gene _PSTOL1_. Gamuyao et al. (2012) found that the gene is
absent from the reference genome and from other phosphorus-starvation-intolerant
modern varieties, and Vigueira et al. (2016) place it in an insertion of about
90 kb. The callset has one record at the insertion point, whose alleles are the
reference's 39 bp, a second 39 bp sequence, and insertions of 46 to 89 kb.

We'll open the insertion as lanes, one assembly per lane, each drawn in its own
coordinates with its own genes. Each lane's assembly is loaded from its
chromosome sizes, with its genes as a track: AGIS-1.0's RefSeq genes lifted over
by Liftoff, and Kasalath's PSTOL1 protein placed by `miniprot`, as
[Make the lanes](#make-the-lanes) shows:

```json addassembly
{
  "name": "IR64",
  "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.IR64.chrom.sizes"
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "rice_lane_genes_IR64",
  "name": "IR64 genes (AGIS-1.0 RefSeq lifted over by Liftoff, and PSTOL1)",
  "assemblyNames": ["IR64"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.IR64.genes.gff3.gz",
    "csi": true
  }
}
```

```json addassembly
{
  "name": "Kasalath",
  "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.Kasalath.chrom.sizes"
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "rice_lane_genes_Kasalath",
  "name": "Kasalath genes (AGIS-1.0 RefSeq lifted over by Liftoff, and PSTOL1)",
  "assemblyNames": ["Kasalath"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.Kasalath.genes.gff3.gz",
    "csi": true
  }
}
```

```json addassembly
{
  "name": "PI653432",
  "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.PI653432.chrom.sizes"
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "rice_lane_genes_PI653432",
  "name": "PI653432 genes (AGIS-1.0 RefSeq lifted over by Liftoff, and PSTOL1)",
  "assemblyNames": ["PI653432"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.PI653432.genes.gff3.gz",
    "csi": true
  }
}
```

`minimap2` aligns each assembly to AGIS-1.0, which places its lane under the
window, and to the assembly above it, so the ribbons between two lanes come from
that pair's own alignment. The `MultiGenomeIndexedPAFAdapter` reads every pair
from one indexed PAF, whose sequence names (`Kasalath#1#chr12`) name each
assembly, and `assemblyNameToPanSN` maps AGIS-1.0 to its name there,
`Nipponbare`. The first `displays` entry opens the track as lanes, in the order
`rows.sort` gives:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "rice_lanes",
  "name": "Rice assemblies as lanes, aligned to AGIS-1.0 and to the lane above",
  "assemblyNames": ["GCF_034140825.1", "IR64", "Kasalath", "PI653432"],
  "adapter": {
    "type": "MultiGenomeIndexedPAFAdapter",
    "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.lanes.pif.gz",
    "csi": true,
    "assemblyNameToPanSN": { "GCF_034140825.1": "Nipponbare" }
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "rows": { "sort": ["IR64", "Kasalath", "PI653432"] }
    }
  ]
}
```

To open the insertion:

- Type `chr12:15,760,001-15,980,000` into the location box, which holds the
  insertion point and the bubbles around it.
- Turn on **Rice assemblies as lanes, aligned to AGIS-1.0 and to the lane
  above** in the track selector.

<Figure caption="Pup1 with the graph track over the RefSeq genes and three assemblies as lanes. Kasalath's lane holds a stretch that IR64's lane has no ribbon to, with PSTOL1 inside it, and PI653432's lane, aligned to Kasalath's, has PSTOL1 too. IR64 and AGIS-1.0 have none." src="/img/pangenome/rice_pup1.png" />

## Load the genome, the graph and the bubbles in your own JBrowse

The rice graph page's session reads AGIS-1.0 from its GenArk hub, and the graph
and bubbles from the files in the data table. The hub's alias table maps the
RefSeq names (`NC_089035.1`) to `chr1` to `chr12`, the names the graph uses, and
`refNameColumnHeaderName` makes `chr1` the name the view shows:

```json
{
  "name": "GCF_034140825.1",
  "displayName": "Japanese rice (2023)",
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "GCF_034140825.1-ReferenceSequenceTrack",
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/034/140/825/GCF_034140825.1/GCF_034140825.1.2bit",
      "chromSizes": "https://hgdownload.soe.ucsc.edu/hubs/GCF/034/140/825/GCF_034140825.1/GCF_034140825.1.chrom.sizes.txt"
    }
  },
  "refNameAliases": {
    "adapter": {
      "type": "RefNameAliasAdapter",
      "refNameColumnHeaderName": "ucsc",
      "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/034/140/825/GCF_034140825.1/GCF_034140825.1.chromAlias.txt"
    }
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "GCF_034140825.1-ncbiRefSeq",
  "name": "NCBI RefSeq genes (AGIS-1.0)",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "BigBedAdapter",
    "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/034/140/825/GCF_034140825.1/bbi/GCF_034140825.1_ASM3414082v1.ncbiRefSeq.bb",
    "aggregateField": "name2"
  }
}
```

The graph track draws these genes too: it outlines each exon in gold along the
reference's path and pins each gene's name beside it.

It reads the walk file, which lists each assembly's route through the graph, as
[Make the walk file](#make-the-walk-file) shows. `walksUri` is the file's
prefix, and `coarse` names the overview the build folds at 10 kb, which the
track draws when zoomed out to a whole chromosome. The graph names the
reference's sequences `Nipponbare#1#chr1`, so `assemblyNameToPanSN` maps the
assembly to that prefix. Swap both prefixes for your own build's:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "rice_minigraph_walks",
  "name": "Rice assemblies through the pangenome, read from the walk file",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.Nipponbare",
    "coarse": {
      "uri": "https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.fold10000",
      "format": 2,
      "aboveBpPerPx": 1000
    },
    "assemblyNameToPanSN": { "GCF_034140825.1": "Nipponbare#1" }
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "rice_minigraph_bubbles",
  "name": "Rice pangenome bubbles",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "MinigraphBubbleAdapter",
    "uri": "https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.bubbles.bed.gz",
    "csi": true,
    "assemblyNameToPanSN": { "GCF_034140825.1": "Nipponbare" }
  }
}
```

## Build the rice graph

We'll first rename each assembly's sequences to PanSN,
`sample#haplotype#contig`, so the graph's segments name the assembly they came
from:

```bash
# prefix every sequence name in IR64.fa with IR64#1#
sed 's/^>/>IR64#1#/' IR64.fa > IR64.pansn.fa
```

JBrowse and the callset below strip the reference's prefix from the graph's
sequence names, and the names left (`chr1`) must be sequence names or aliases of
the JBrowse assembly. The build script renames from each assembly's NCBI
sequence report, so every assembly's chromosomes read `chr1` to `chr12`.

One `minigraph` run takes every assembly's chromosomes, the reference first so
that its segments take rank 0, the earliest build order:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# -xggs: incremental graph construction, adding each genome in turn
# -c: base-level alignment, which minigraph recommends for graph generation
minigraph -cxggs -t 8 Nipponbare.pansn.fa SL001.pansn.fa ... Wuyunjing8.pansn.fa > rice.rgfa
```

The later steps read the graph bgzipped:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# -k: keep rice.rgfa beside rice.rgfa.gz
bgzip -k rice.rgfa
```

The bubbles track reads gfatools' bubbles:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
gfatools bubble rice.rgfa | sort -k1,1 -k2,2n | bgzip > rice.bubbles.bed.gz
tabix -C -p bed rice.bubbles.bed.gz
```

The overview folds every variant under 10 kb into the reference, for whole
chromosomes:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# --below: the size to fold under; --layout contig: each segment at its SN/SO coordinate
gfa-to-tabix fold rice.rgfa.gz --below 10000 --layout contig -o rice.fold10000
```

## Make the callset

The callset comes from mapping each assembly back onto the graph, whose rGFA
holds no path lines. `minigraph --call` writes the walk one assembly takes
through every bubble. Run it once per assembly, the reference included, since
the merge below reads the reference's own call as allele 0:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# -c: base-level alignment, which --call reads
# -xasm: the assembly-to-graph preset
# --call: one line per bubble, in the same order for every assembly
minigraph -cxasm --call -t 8 rice.rgfa.gz IR64.pansn.fa > IR64.call.bed
```

Two scripts in minigraph's
[`misc/`](https://github.com/lh3/minigraph/tree/master/misc) folder, which the
bioconda package leaves out, merge the calls into a VCF. We'll fetch them at the
revision the hosted callset was built with:

```bash
MGUTILS=https://raw.githubusercontent.com/lh3/minigraph/2f569ebe3071fcb242f1bf0eabbb917941b47239/misc
curl -fsSL -o mgutils.js "$MGUTILS/mgutils.js"
curl -fsSL -o mgutils-es6.js "$MGUTILS/mgutils-es6.js"
```

`merge2vcf` copies the `##` lines of its input into the VCF header. Those lines
go in `header.txt`: a `##contig` line per reference chromosome, and the `END`
and `AN` tags `merge2vcf` writes without declaring them, which
`bcftools view -s` otherwise stops on with "Undefined tags in the header".
`ref.chrom.sizes` lists each reference chromosome's name, as the VCF spells it,
and its length:

```bash
# from the reference's FASTA before the PanSN rename
awk '/^>/ { if (n) print n "\t" len; n = substr($1, 2); len = 0; next }
  { len += length($0) } END { print n "\t" len }' Nipponbare.fa > ref.chrom.sizes
```

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
{
  awk '{ printf "##contig=<ID=%s,length=%d>\n", $1, $2 }' ref.chrom.sizes
  echo '##INFO=<ID=END,Number=1,Type=Integer,Description="End of the bubble">'
  echo '##INFO=<ID=AN,Number=1,Type=Integer,Description="Number of called alleles">'
} > header.txt
```

`mgutils.js merge` pastes the call files into one row per bubble, behind the
header:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# samples.txt: one name per line, in the order of the call files, the
#   reference's first
# sed: drop the PanSN prefix on the graph's sequence names, so CHROM is chr1
paste Nipponbare.call.bed IR64.call.bed Kasalath.call.bed \
  | k8 mgutils.js merge -s samples.txt - \
  | sed 's/^Nipponbare#1#//' | cat header.txt - > merged.bed
```

`mgutils-es6.js merge2vcf` turns that into the VCF, with the reference's column
as allele 0:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# -r0: the first column is the reference
# -a: the most alternate alleles a record lists, here one per assembly; a
#   smaller cap merges the rarer alleles into the last one
# annotate --set-id: the bubble's end segments as the record ID
# view -i: keep the records where the reference's own call is allele 0
# view -s ^Nipponbare: drop the reference's own column
k8 mgutils-es6.js merge2vcf -r0 -a "$(wc -l < samples.txt)" merged.bed \
  | bcftools annotate --set-id '%INFO/VS%INFO/VE' -Ou \
  | bcftools view -i 'GT[0]="ref"' -Ou \
  | bcftools view -s ^Nipponbare -Ou \
  | bcftools sort -Oz -o rice.vcf.gz
tabix -p vcf rice.vcf.gz
```

## Make the walk file

The walk file comes from one more mapping of each assembly onto the graph.
`--vc` writes each alignment's path as segment ids, and `gfa-to-tabix from-gaf`
turns each contig's alignments into walks. A walk starts where the alignment
puts its first node, its other nodes follow by their lengths, and it ends where
the contig and the graph part by more than 1 kb.

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# --vc: the path as segment ids, which from-gaf reads
minigraph -cxasm --vc -t 8 rice.rgfa.gz IR64.pansn.fa > IR64.gaf
# one GAF per assembly, the reference left out: its walk comes from the
# rGFA's own tags
gfa-to-tabix from-gaf rice.rgfa.gz SL001.gaf SL010.gaf -o walks.gfa.gz
# --walks: write rice.Nipponbare.walks.gz and its index, in AGIS-1.0's
#   coordinates
gfa-to-tabix walks.gfa.gz --walks --refs Nipponbare -o rice
```

## Make the lanes

Each lane's assembly is aligned to AGIS-1.0 and to the assembly above it, with
PanSN sequence names so that one indexed PAF holds every pair. Each pair is
aligned chromosome to chromosome, since a whole-genome asm20 run outgrew 24 GB:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# one FASTA per chromosome, named for the part after #1#: IR64.chr1.fa
for name in IR64 Kasalath; do
  awk -v d=$name '/^>/ { if (f) close(f); f = d "." substr($1, index($1, "#1#") + 3) ".fa" } { print > f }' \
    $name.pansn.fa
done
# --eqx: =/X CIGAR operations, which the lanes draw mismatches from
for chrom in chr{1..12}; do
  minimap2 -cx asm20 --eqx -t 8 IR64.$chrom.fa Kasalath.$chrom.fa
done > IR64.Kasalath.paf
```

`jbrowse make-pif` indexes the pairs, each one under both of its assemblies:

```bash
cat Nipponbare.IR64.paf Nipponbare.Kasalath.paf IR64.Kasalath.paf \
  Nipponbare.PI653432.paf Kasalath.PI653432.paf > lanes.paf
jbrowse make-pif lanes.paf --out rice.lanes.pif.gz --csi
```

Liftoff places AGIS-1.0's RefSeq genes on each assembly, which NCBI does not
annotate. `Nipponbare.fa` and `Kasalath.fa` are the assemblies without the PanSN
prefix, and `Nipponbare.gff` is the RefSeq GFF with its sequences renamed to
`chr1` to `chr12`, as in the script:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# -chroms: a file of chr1,chr1 lines, so each chromosome's genes are lifted onto
#   the same chromosome only
liftoff -g Nipponbare.gff -o Kasalath.liftoff.gff3 -u Kasalath.unmapped.txt \
  -p 8 -chroms chroms.txt Kasalath.fa Nipponbare.fa
```

AGIS-1.0 lacks _PSTOL1_, so Liftoff has nothing to lift there. `miniprot` aligns
Kasalath's PSTOL1 protein (GenBank BAK26566.1, named OsPupK46-2 there) to each
assembly instead, and the script keeps the hits 90% identical or more, filed
under a gene named PSTOL1:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# --gff: the hits as GFF3 mRNA and CDS lines
# --outs=0.8: only hits scoring 80% of the best
miniprot -t 8 --gff --outs=0.8 Kasalath.fa PSTOL1.faa > Kasalath.pstol1.gff3
```

The two GFF3 files, sorted and indexed, are the lane's gene track:

```bash
cat Kasalath.liftoff.gff3 Kasalath.pstol1.gff3 > Kasalath.genes.gff3
jbrowse sort-gff Kasalath.genes.gff3 | bgzip > Kasalath.genes.gff3.gz
tabix -C -p gff Kasalath.genes.gff3.gz
```

## Reproduce it end to end

[`build_rice_pangenome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_rice_pangenome.sh)
runs every step on this page. It runs on Linux, since it needs GNU tools, and
takes most of a day: the graph took 5.5 hours of `minigraph` time on 8 threads,
and each assembly's call loads the graph's index, 16 to 19 GB of RAM.
`CALL_MAX_GB` (24 by default) caps each call's memory, so a call that outgrows
it stops the script with an error. The script:

- downloads AGIS-1.0 and the assemblies from NCBI with their sequence reports,
  and keeps each assembly's chromosomes, renamed to PanSN
  (`sample#haplotype#contig`)
- builds the graph and stops if a segment has an `SN` tag naming no kept
  chromosome, if a segment id repeats, or if the rank-0 segments are not
  AGIS-1.0's chromosomes at their full length
- writes the bubbles and the overview
- maps each assembly back onto the graph and merges the calls into the callset
- maps each assembly onto the graph once more and writes the walk file
- aligns each lane's assembly to AGIS-1.0 and to the one above it, and places
  AGIS-1.0's genes and PSTOL1 on it

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_rice_pangenome.sh
bash build_rice_pangenome.sh rice_pangenome   # writes ./rice_pangenome/
```

Point each track's `uri` at the files it writes to open your own run.

## See also

- [](/docs/tutorials/pangenome_fly)
- [](/docs/tutorials/pangenome_tomato)
- [](/docs/tutorials/pangenome_cattle)
- [](/docs/tutorials/pangenome_prepare_graph)
- [](/docs/tutorials/pangenome_celegans)

## Citations

- Li et al. (2020).
  [The design and construction of reference pangenome graphs with minigraph](https://doi.org/10.1186/s13059-020-02168-z)
- Monna et al. (2002).
  [Positional cloning of rice semidwarfing gene, sd-1: rice "green revolution gene" encodes a mutant enzyme involved in gibberellin synthesis](https://doi.org/10.1093/dnares/9.1.11)
- Lee et al. (2015).
  [Influence of multi-gene allele combinations on grain size of rice and development of a regression equation model to predict grain parameters](https://doi.org/10.1186/s12284-015-0066-1)
- Gamuyao et al. (2012).
  [The protein kinase Pstol1 from traditional rice confers tolerance of phosphorus deficiency](https://doi.org/10.1038/nature11346)
- Vigueira et al. (2016).
  [Long-term balancing selection at the Phosphorus Starvation Tolerance 1 (PSTOL1) locus in wild, domesticated and weedy rice (Oryza)](https://doi.org/10.1186/s12870-016-0783-7)
