---
title:
  "Pangenome (HPRC) part 1: the graph's alleles and the haplotypes that have
  them"
sidebar_label: Pangenome (HPRC pt 1, graph alleles)
description:
  Open HPRC release 2's pangenome graph from genomes.jbrowse.org as a track of
  the linear view, open an allele on a haplotype that carries it, list every
  haplotype with it from the release's phased VCF, read the same alleles as
  aligned bases in the release's multiple alignment, and follow single
  haplotypes through the graph as colored threads
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: HPRC release 2
---

The Human Pangenome Reference Consortium's release 2 is a pangenome graph of
human haplotypes. Where the haplotypes differ, the graph forms a bubble, and
each route through a bubble is an allele. HPRC writes each haplotype's route
through every bubble as a phased VCF, so a record lists which haplotypes have
which allele. We open the graph and the VCF from the HPRC page on
genomes.jbrowse.org as tracks of a linear view of GRCh38, at the CFH gene
cluster, at the complement gene C4, and beside _HLA-DRB5_ in MHC class II. We:

- launch tracks from the HPRC page, and at CFH find a published deletion in the
  launch's tracks
- open a whole chromosome as a graph track with variants under 10 kb folded into
  the reference, and C4 as a force-directed graph track beside HPRC's
  structural-variant graph
- open a haplotype with the allele beside _HLA-DRB5_ with **Open in**
- load the phased VCF as a variant track with one row per haplotype, and cluster
  the rows
- load HPRC's multiple alignment as a MAF track at C4, and highlight three
  haplotypes' routes through C4 as colored threads on a graph track

:::caution Experimental

The graph view is a beta plugin, and the
[HPRC page](https://genomes.jbrowse.org/pangenomes/) launches it on the JBrowse
5 development build until JBrowse 5 ships. We welcome your [feedback](/contact).

The graph and the page also leave real variation out, at some of the best-known
loci in the genome. Read [what they do not show](#limits) before trusting an
empty or simple picture.

:::

## Prerequisites

- the GraphGenomeView plugin. In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store); every
  launch from the HPRC page already loads it
- for [the alignment](#the-same-alleles-as-aligned-bases) on your own data:
  [taffy](https://github.com/ComparativeGenomicsToolkit/taffy)

## The data

Nothing to download: the HPRC page's launches read the files of
[HPRC release 2](https://doi.org/10.64898/2026.07.21.739710), and our tabix
index of its graph, by URL. [Reproduce it end to end](#reproduce-it-end-to-end)
builds the same files for a graph of your own.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                       | File                                                                                                                                                                                         |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The base-level graph the walk files are cut from                                 | [hprc-v2.1-mc-grch38.gfa.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.gfa.gz)           |
| The structural-variant graph (`sv.gfa`) the coarse tier and bubbles are cut from | [hprc-v2.1-mc-grch38.sv.gfa.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.sv.gfa.gz)     |
| The phased VCF, one record per allele                                            | [hprc-v2.1-mc-grch38.pgbi.vcf.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.pgbi.vcf.gz) |
| The multiple alignment of every haplotype against GRCh38                         | [hprc-v2.1-mc-grch38.full.maf.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.full.maf.gz) |
| HG01960's 1000 Genomes high-coverage Illumina reads                              | [HG01960.final.cram](https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/additional_698_related/data/ERR3988961/HG01960.final.cram)                                                |
| HG00133's 1000 Genomes high-coverage Illumina reads                              | [HG00133.final.cram](https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/data/ERR3240141/HG00133.final.cram)                                                                       |

</details>

## Launch tracks from the HPRC page

Open the [HPRC page](https://genomes.jbrowse.org/pangenomes/hprc), type a gene
symbol or a region such as `chr6:32,655,001-32,670,000` into the **Gene or
region** box and press **Show**. The page draws a map of the window, one row per
structural form the haplotypes fall into, and keeps the window in its address
([`?region=chr6:32,655,001-32,670,000`](https://genomes.jbrowse.org/pangenomes/hprc/?region=chr6%3A32%2C655%2C001-32%2C670%2C000)).

<Figure caption="The HPRC page's map of chr6:32,655,001-32,670,000, over HLA-DQB1 in MHC class II. The boxed button opens the window in JBrowse." src="/img/pangenome/genomes_hprc_loci.png" />

- **Open in JBrowse** opens the window as a graph over a variant matrix with a
  row for every haplotype. For a window up to 150 kb it adds the
  [known alleles](#a-known-allele-cfhr3-cfhr1), the
  [GWAS Catalog](https://www.ebi.ac.uk/gwas/)'s hits and structural variants
  called outside this graph; over 150 kb it opens the graph alone
- **Multiway synteny** opens one haplotype of each row as lanes against GRCh38
  ([part 2](/docs/tutorials/pangenome_hprc_haplotypes#haplotype-genes))

## Find a published deletion at CFHR3–CFHR1 {#a-known-allele-cfhr3-cfhr1}

Some windows hold an allele described in a publication, as the page's opening
example does: pick **CFH / CFHR** in **Examples** to return to it. The panel
above the map names the **CFHR3–CFHR1 deletion**, says what it does, counts the
haplotypes with it and cites
[Hughes et al. 2006](https://doi.org/10.1038/ng1890), who tied it to a lower
risk of age-related macular degeneration. The map calls the change by the same
name.

Press **Open in JBrowse**. Under **NCBI RefSeq genes (hg38)**:

- **Known alleles** spans the deletion and names it
- **GWAS Catalog (NHGRI-EBI)** marks the trait associations in the window. Click
  a hit for its trait, paper and p-value; the two advanced age-related macular
  degeneration hits sit one on either side of the deletion
- the matrix under **HPRC release 2 graph, read from the haplotype walk files**
  marks the deletion in the row of each haplotype with it
- below the matrix, **1000 Genomes SVs, Illumina high coverage (3,202 samples)**
  and **HGSVC3 SVs, 65 phased assemblies** each call the deletion, left of where
  the graph starts it. **HPRC inversions (UCSC)** and **HPRC duplications
  (UCSC)** have nothing in this window

The same deletion shows in a sample's reads. HG01960 carries it on both
haplotypes, and the 1000 Genomes Project sequenced it to 30x with Illumina reads
aligned to GRCh38. The track reads a slice of its CRAM around the window, cut by
[`build_hprc_1000g_cram_slices.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_hprc_1000g_cram_slices.sh):

<!-- from: scripts/build_hprc_1000g_cram_slices.sh -->

```bash
# -C writes CRAM; -T is the GRCh38 reference the 1000 Genomes CRAMs use
samtools view -C -T GRCh38.fa -o HG01960.chr1_CFH.cram \
  https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/additional_698_related/data/ERR3988961/HG01960.final.cram \
  chr1:196700001-196890000
samtools index HG01960.chr1_CFH.cram
```

```json addtrack loc=chr1:196,740,001-196,850,000
{
  "trackId": "HG01960_1kg_cram",
  "name": "HG01960 Illumina reads (1000 Genomes high coverage)",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/hprc_1000g/HG01960.chr1_CFH.cram"
}
```

<Figure caption="The CFH / CFHR launch with the GWAS Catalog and the two SV callsets hidden, and HG01960's reads at the foot. The graph's 84.7 kb arc skips CFHR3 and CFHR1, the red block in the matrix is the haplotypes with the deletion, and almost none of HG01960's reads, with the deletion on both haplotypes, align across it." src="/img/pangenome/hprc_cfh_graph_launch.png" />

## Open chr1 with small variants folded {#a-chromosome-and-back}

Open
[chr1 on the HPRC page](https://genomes.jbrowse.org/pangenomes/hprc/?region=chr1)
and press **Open in JBrowse**. Zoomed out past the graph adapter's `coarse`
level, JBrowse draws the coarse tier, HPRC's structural-variant graph with every
variant under 10 kb folded into the reference, so the whole chromosome fits. A
curve of segments per bubble (how many pieces of sequence each bubble holds)
shows how much the haplotypes disagree at each locus.

<Figure caption="Segments per bubble along GRCh38 chr1, in blue: the haplotypes disagree at scattered spikes along both arms, and the graph has no bubbles across the 1q12 pericentromere. The gold coarse tier, HPRC's sv.gfa with variants under 10 kb folded into the reference, is what draws at this zoom." src="/img/pangenome/hprc_whole_chromosome.png" />

## Open C4 as a force-directed graph

Type `chr6:31,980,000-32,050,000` into the HPRC page's **Gene or region** box,
press **Show**, then **Open in JBrowse**. The launch opens genes, the GWAS
Catalog's hits, the graph in the force-directed layout, and under it a matrix of
the structural variants each haplotype has, one row per haplotype. Hide the GWAS
Catalog, the variant matrix and the tracks below it in the track selector,
leaving the genes over the graph.

<Figure caption="C4 as a force-directed graph under the hg38 genes. The haplotypes agree along the backbone and differ at bubbles; the thick charcoal loop is a 32.7–32.9 kb allele GRCh38 lacks, the length of one C4-CYP21-TNX module." src="/img/pangenome/hprc_graph_anatomy.png" />

The graph has four kinds of object, each drawn thicker the more haplotypes pass
through it:

- the **backbone** is GRCh38's path, colored red to magenta by reference
  position
- a **bubble** is a place where haplotypes disagree
- an **allele** is a haplotype's sequence in place of the reference, drawn in
  charcoal because it is off the reference path, and labelled with its length, a
  range where the track draws alleles of similar length as one
- an **edge** that skips sequence is a deletion, drawn as an arc labelled with
  the length it skips

The gold outlines and the boxed names come from the gene track above the graph:
the graph track reads the assembly's gene track, outlines each exon along the
backbone and pins each gene's name beside it, so a bubble inside an outline is
variation in an exon. **Graph settings... → Gene track** in the track menu picks
the track where an assembly has several.

The graph track reads the base-level graph HPRC publishes,
`hprc-v2.1-mc-grch38.gfa.gz`, through a walk file indexed from it, so every node
knows which haplotypes walk through it. HPRC also publishes `sv.gfa`, the
structural-variant graph that the minigraph stage builds before Cactus adds
base-level alignment. It holds each allele once, under the assembly minigraph
first took it from, and no haplotype's route, so it cannot say which haplotypes
carry an allele. Add it as a track to set the two side by side:

```json addtrack loc=chr6:31,980,000-32,050,000
{
  "type": "GraphTrack",
  "trackId": "hprc_sv_gfa",
  "name": "HPRC release 2 sv.gfa, the SV-resolution graph",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "uri": "https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.anchored",
    "format": 2,
    "assemblyNameToPanSN": { "hg38": "GRCh38" }
  }
}
```

<Figure caption="C4 drawn from the walk files, above, and from HPRC's sv.gfa, below. The walk files draw each node as thick as the haplotypes through it; sv.gfa records no haplotype routes, so every node below draws at one width and its key has no thickness." src="/img/pangenome/hprc_graph_sources.png" />

## Open a haplotype with the HLA-DRB5 allele {#opening-the-haplotype-an-allele-came-from}

Type `chr6:32,500,000-32,560,000`, a window in MHC class II, a cluster of
immune-system HLA genes. Under _HLA-DRB5_, a thin charcoal loop is an allele few
haplotypes carry. Right-click it and point at **Open in**: the submenu lists
each haplotype whose walk carries the allele, at the span the walk file gives it
on that haplotype's own contig.

A haplotype is listed when the session has an assembly named or aliased
`sample#haplotype`, the walk file's name for it. The launch's config declares
every release 2 haplotype that way. To declare one, load its contig sizes (or
FASTA) under a display name, with the walk file's name as an alias:

```json addassembly
{
  "name": "NA20809.2",
  "aliases": ["NA20809#2"],
  "uri": "https://jbrowse.org/pangenome/hprc-grch38/NA20809.2.chrom.sizes"
}
```

Take **Open in → NA20809.2**. <!-- menu-path-ok --> A second linear view opens
below the first, on that haplotype's chromosome 6, framed on the allele with its
CAT (Comparative Annotation Toolkit) gene annotation, which
[part 2](/docs/tutorials/pangenome_hprc_haplotypes#haplotype-genes) describes.
Zoom out a few steps.

<Figure caption="MHC class II with the allele circled, and below it the view Open in → NA20809.2 opens on that haplotype's chromosome 6. The boxed span is the allele on NA20809.2, and no HLA-DRB5 is annotated there." src="/img/pangenome/hprc_haplotype_launch.png" />

## List every haplotype with the HLA-DRB5 allele {#every-haplotype-with-the-allele}

**Open in** lists the haplotypes with one allele. HPRC's phased VCF lists every
haplotype's allele at every bubble: a record is one allele written against
GRCh38, and each sample's genotype holds a 1 for each of its haplotypes with
that allele. The variant matrix the launch opened reads the same callset
realigned with vcfwave, which splits each allele into the deletions and
insertions it makes against GRCh38. The phased VCF has each graph allele whole
as one record, so a record matches an allele of the graph track. The track reads
the MHC, cut from HPRC's file by
[`build_hprc_pgbi_mhc_slice.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_hprc_pgbi_mhc_slice.sh).
We'll add it to the graph launch's session:

```json addtrack loc=chr6:32,500,000-32,560,000
{
  "type": "VariantTrack",
  "trackId": "hprc2_pgbi_grch38",
  "name": "HPRC release 2 phased VCF, one record per allele (462 haplotypes)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/hprc/pgbi/hprc-v2.1-mc-grch38.pgbi.chr6_MHC.vcf.gz",
    "fetchSizeLimit": 20000000
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "rows": "haplotype",
      "filter": ["jexl:alleleLength(feature)>=50"]
    }
  ]
}
```

- `rows: "haplotype"` draws one row per haplotype, named `<sample> HP1`,
  `<sample> HP2`.
- `filter` drops records, and `alleleLength(feature)>=50` keeps alleles of 50 bp
  and up, the size of the bubbles minigraph calls. `alleleLength` is the length
  of the record's longest allele, so it counts an insertion's inserted bases.
- `fetchSizeLimit` raises the download cap past
  [its default](/docs/config/vcftabixadapter/#slot-fetchsizelimit). The VCF
  contains the bases of each inserted allele, which puts the MHC class II window
  over the default.
- **Filter by → Edit filters...** in the track menu shows the filter and changes
  it.
- **Advanced → Edit plot...** in the track menu shows `rows` and `filter` as
  text and applies edits live.

Take **Clustering → Cluster rows by genotype...** in the track menu and press
**Run clustering**. The rows reorder so haplotypes with the same alleles sit
together, with a dendrogram beside them.

<Video src="/media/pangenome/hprc_cluster_callset.mp4" caption="The VCF at MHC class II clustered from the track menu." />

Right-click the charcoal allele beside _HLA-DRB5_ in the force-directed graph
and take **Highlight in hg38**: a band marks the span of GRCh38 it replaces,
which covers most of _HLA-DRB5_. Then put a few haplotypes beside the VCF as
lanes:

- Turn on **HPRC release 2 haplotypes, read from the haplotype walk files**, a
  second track on the same walk file that draws haplotypes as lanes, in the
  track selector and pick **Display types → Multi-way synteny display** in its
  menu.
- In its track menu, pick **Lanes → Choose lanes...** and choose `HG00097.1`,
  `HG00099.1`, `HG01960.1` and `NA20809.2`.
- Drag **NCBI RefSeq genes (hg38)** down to sit over the lanes, so its genes
  line up with the lanes' own.

<Figure caption="The HLA-DRB5 allele, shaded, in the graph, in the VCF clustered by genotype, and in four haplotypes as lanes. NA20809 haplotype 2 carries it and has no DRB gene in this window, where the other three lanes carry HLA-DRB5, HLA-DRB3 or HLA-DRB4." src="/img/pangenome/hprc_graph_vs_callset.png" />

## Read C4's alleles as aligned bases {#the-same-alleles-as-aligned-bases}

HPRC also publishes its alignment as `hprc-v2.1-mc-grch38.full.maf.gz`, a
multiple alignment with one row of bases per haplotype. A `.tai` index beside
the large file makes a locus one ranged read:

```json addtrack loc=chr6:31,980,000-32,050,000
{
  "type": "MafTrack",
  "trackId": "hprc_v2_1_mc_grch38",
  "name": "HPRC release 2 pangenome alignment (464 haplotypes)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BgzipMafAdapter",
    "uri": "https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.full.maf.gz"
  }
}
```

With the `uri` shorthand, JBrowse finds the `.tai` beside the MAF. For a MAF of
your own, taffy writes the index beside it:

```bash
# writes alignment.maf.gz.tai, which the adapter finds by its name
taffy index -i alignment.maf.gz
```

Go back to the C4 window, `chr6:31,980,000-32,050,000`, with the genes, the VCF
and this alignment over the graph track. A white stretch in an alignment row is
sequence that haplotype lacks. Then:

- **Clustering → Cluster rows by genotype...** on the VCF orders its rows.
- **Clustering → Cluster rows by identity...** on the alignment clusters over
  the window in view, because HPRC's file has no guide tree.
- **Reset row order** restores the order in the file.
- To shade _CYP21A1P_ and part of _TNXA_, drag across
  `chr6:32,005,691-32,011,057` on the scale bar and pick **Highlight region**.

<Figure caption="C4 with the RefSeq genes, the VCF, alignment rows and the graph. The haplotypes with one copy of the C4-CYP21-TNX module have nothing aligned across the second copy, the white block in the lower rows, where the VCF's 32.7 kb deletion and the graph's 32.7 kb arc mark the same allele." src="/img/maf_hprc_pangenome.png" />

## Follow haplotypes through C4 {#haplotype-threads}

The graph track draws the route each haplotype takes through C4 as well as the
sequence there. A **walk** is one haplotype's path through the graph, and a
highlighted walk is a colored thread along the nodes it passes through. In the
same window:

- Take **Haplotypes → Chosen in Graph settings...** in the graph track's menu
  and choose `GRCh38`, `HG00128#1` and `HG00133#1`. With three walks loaded
  instead of every haplotype, the force layout draws each haplotype's loops
  apart.
- Press the button beside **Haplotypes** in the track's key, and check all
  three.
- Take **Track sizing → Fit whole loaded graph to track
  height** <!-- menu-path-ok --> in the track menu, which draws the whole graph
  inside the track.

To check a thread against sequencing, add HG00133's 1000 Genomes Illumina reads
under the graph, sliced to C4 by the same script:

```json addtrack loc=chr6:31,980,000-32,050,000
{
  "trackId": "HG00133_1kg_cram",
  "name": "HG00133 Illumina reads (1000 Genomes high coverage)",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/hprc_1000g/HG00133.chr6_C4.cram"
}
```

<Figure caption="C4 with three haplotypes highlighted, and HG00133's reads below. GRCh38's grey thread runs through the HERV-K in C4B, HG00133's orange thread skips it, and HG00128's blue thread alone runs the large loop. In HG00133's reads the short arc is pairs spanning the HERV-K its first haplotype lacks; the long arcs join C4A reads to mates in C4B." src="/img/pangenome/hprc_c4_threads.png" />

Each highlighted walk takes its color in the key. Read the threads this way:

- **Threads side by side pass through the same nodes.** The three highlighted
  threads run together through _C4A_ and most of the window.
- **A thread that leaves the others takes another allele.** In _C4B_, GRCh38's
  thread runs through the HERV-K insertion and HG00133's takes the link that
  skips it.
- **A loop in one color is sequence only that haplotype has here.** At the same
  place HG00128 alone runs the large loop.
- **Hover a node**, and the key gives its position on the contig of each
  highlighted haplotype.

## Check where the graph leaves out variation {#limits}

The HPRC page's examples are loci where at least one launch draws something
readable. At a locus of your own, a picture that looks simple or empty can
mislead in these cases:

- **Near-identical duplications are drawn as a single thread.** The graph puts
  the copies of SMN1 / SMN2, SRGAP2 and the 8p23.1 beta-defensin cluster on one
  path.
- **The graph does not align every haplotype everywhere.** A haplotype the graph
  does not align across a window gets no lane, and the page counts them. At FLNA
  / EMD those are the haplotypes without an X chromosome; elsewhere the sequence
  exists in the assembly and the graph leaves it out.
- **The VCF has no record for the largest events.** HPRC drops the biggest sites
  from the VCF and keeps the smaller sites nested inside them, so the variant
  matrix cannot show the UGT2B17 deletion. The page's map reads each haplotype's
  forms from the graph itself, so it draws the deletion and names it, and the
  tracks under the matrix show the deletion too.
- **The antibody loci hold the cell lines' deletions.** Many HPRC assemblies
  come from lymphoblastoid cell lines, B cells whose V(D)J recombination deletes
  hundreds of kb of IGH, IGK and IGL
  ([Rodriguez et al. 2021](https://doi.org/10.1371/journal.pone.0261374),
  [IGLoo](https://doi.org/10.1016/j.crmeth.2025.101033) for IGH). In the walk
  file the lanes read, many haplotypes jump over chunks of IGH and IGK, fewer
  over IGL, and none over the T-cell receptor loci TRA and TRB. Check a deletion
  there against the donor's germline data before reporting it.

## Reproduce it end to end

The graph track reads a walk file cut from the base-level graph (64 GB), which
[hosting your own graph](/docs/tutorials/pangenome_prepare_graph#haplotype-walks-tabix)
describes:

```bash
wget -c https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.gfa.gz
# --refs: the reference sample whose coordinates the walk file is in
gfa-to-tabix hprc-v2.1-mc-grch38.gfa.gz --walks --refs GRCh38 -o hprc-v2.1-mc-grch38
```

`gfa-to-tabix build` writes the bubbles track and the coarse tier from the SV
graph, and the segment index the `sv.gfa` track reads:

```bash
wget -c https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.sv.gfa.gz
gfa-to-tabix build hprc-v2.1-mc-grch38.sv.gfa.gz -o hprc --assembly hg38
```

[README.txt](https://jbrowse.org/demos/hprc/README.txt) beside the hosted files
gives their provenance.

## See also

- [](/docs/tutorials/pangenome_hprc_haplotypes)
- [](/docs/tutorials/pangenome_hprc_repeats)
- [](/docs/tutorials/pangenome_prepare_graph)
- [](/docs/user_guides/graph_genome_view)
- [](/docs/user_guides/multivariant_track)
- [](/docs/user_guides/maf_track)
- [](/docs/tutorials/pangenome_mouse)
- [](/docs/tutorials/pangenome_cattle)

## External links

- Li H.
  [The rGFA format](https://github.com/lh3/gfatools/blob/master/doc/rGFA.md) and
  [gfatools](https://github.com/lh3/gfatools), which define the `SN`/`SO`/`SR`
  tags of `sv.gfa`, which the coarse tier and the `sv.gfa` track read, and whose
  `bubble` subcommand calls the bubbles track.
- [taffy](https://github.com/ComparativeGenomicsToolkit/taffy), which writes the
  `.tai` index that makes the alignment addressable by locus.
- [ggbandage](https://github.com/GMOD/ggbandage), which draws
  [the C4 graph](https://gmod.org/ggbandage/articles/gallery.html#c4a-and-c4b-force-directed-with-their-genes)
  from the same hosted files as ggplot2 layers in R.
- [ggtubemap](https://github.com/GMOD/ggtubemap), which draws
  [HLA-A's haplotypes](https://github.com/GMOD/ggtubemap#from-a-walk-file) as a
  tube map in ggplot2.
- [panbandage](https://gmod.org/panbandage/)

## Citations

- [HPRC release 2](https://doi.org/10.64898/2026.07.21.739710), the release this
  page opens: the Minigraph-Cactus graph, the multiple alignment and the VCFs
  `vg deconstruct` writes from the graph.
- Hughes et al. (2006).
  [A common CFH haplotype, with deletion of CFHR1 and CFHR3, is associated with lower risk of age-related macular degeneration](https://doi.org/10.1038/ng1890)
