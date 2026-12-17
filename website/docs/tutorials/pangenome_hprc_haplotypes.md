---
title: 'Pangenome (HPRC) part 2: haplotypes against each other'
sidebar_label: Pangenome (HPRC pt 2, haplotype lanes)
description:
  Draw HPRC haplotypes as lanes in assembly coordinates, aligned to each other
  by the release's pangenome graph, at a CFH deletion, the GSTT1 gene GRCh38
  lacks and the FLNA / EMD inversion
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: HPRC release 2
---

We draw human haplotypes from the Human Pangenome Reference Consortium's release
2 side by side, one lane per haplotype drawn in that haplotype's assembly
coordinates, and use the pangenome graph to show where neighbouring lanes match.
We look at _CFH_, where some haplotypes lack two genes; _GSTT1_, a gene GRCh38's
chromosome lacks; _FLNA_ / _EMD_, two genes some haplotypes have in the opposite
order; and IGL, where we pick lanes by name. We:

- open saved lanes at _CFH_ and _GSTT1_, stacked by structure, and read each
  lane's genes from the annotation of that haplotype's assembly
- read the graph's bubbles at _FLNA_ / _EMD_, filtered to inversions
- choose lanes by name from the **Lanes** menu at IGL
- configure the haplotype lanes track, and each lane's genes, for a graph of
  your own

:::caution Experimental

The graph view is a beta plugin, and the
[HPRC page](https://genomes.jbrowse.org/pangenomes/) launches it on the JBrowse
5 development build until JBrowse 5 ships. We welcome your [feedback](/contact).

A lane shows only what the graph aligned, and some haplotypes get no lane at
all. Read [what the lanes leave out](#limits) before reading an absent or empty
lane as a deletion.

:::

## Prerequisites

- the GraphGenomeView plugin, for the `GraphTrack` below. In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store); the hosted
  config and the figures' live links already load it

## The data

You don't need these files to follow the page: the figures' live links read the
hosted tabix indexes, built from these files of
[HPRC release 2](https://doi.org/10.64898/2026.07.21.739710).
[Reproduce it end to end](#reproduce-it-end-to-end) names the build, and
[Configure the haplotype lanes track](#configure-the-haplotype-lanes-track) has
the config to adapt for your own graph.

| What it is                                            | File                                                                                                                                                                                |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The release's minigraph-cactus graph as a GFA         | [hprc-v2.1-mc-grch38.gfa.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.gfa.gz)  |
| The assemblies                                        | [assemblies_release2_v1.0.index.csv](https://raw.githubusercontent.com/human-pangenomics/hprc_intermediate_assembly/main/data_tables/assemblies_release2_v1.0.index.csv)            |
| The CAT gene annotation index, one GFF3 per haplotype | [cat_genes_hprc_r2_v1.3.index.csv](https://raw.githubusercontent.com/human-pangenomics/hprc_intermediate_assembly/main/data_tables/annotation/cat/cat_genes_hprc_r2_v1.3.index.csv) |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                              | File                                                    |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Our indexed files of the graph's haplotype walks and bubbles, with the exact build recorded beside them | [README.txt](https://jbrowse.org/demos/hprc/README.txt) |

</details>

## Open the CFH lanes

Open the live link of the figure below, at the complement factor H gene cluster.
It opens the lanes under the NCBI RefSeq genes (hg38), **Known alleles** and
**GWAS Catalog (NHGRI-EBI)** tracks:

- **Each structural form gets up to three lanes**, and each lane's header shows
  the number of haplotypes that share its form.
- **A lane missing _CFHR3_ and _CFHR1_** (Hughes et al. 2006) has a gap across
  both, under the **Known alleles** row naming the deletion.

<Figure caption="The CFH cluster in haplotype lanes. The lanes missing CFHR3 and CFHR1 have a gap across both." src="/img/pangenome/hprc_cfhr_lanes.png" />

Each lane draws the protein-coding genes annotated on that haplotype's assembly,
and the GRCh38 lane draws GENCODE's by the same rules
([where they come from](#haplotype-genes)). Compare a lane's genes with the
GRCh38 lane's rather than with the RefSeq row above, which comes from another
annotation. A coding gene missing from a lane is missing from that haplotype's
annotation, through a deletion, a copy CAT did not project, or a gene our
hosting rules dropped.

## Find GSTT1 in the lanes that have it

GRCh38's chromosome 22 has the common _GSTT1_ deletion, so the gene sits on an
alternate contig and no chr22 track draws it. Open the figure's live link:

- **The lanes stack by structure**, each beside the one whose deletions and
  insertions against GRCh38 are most alike, so the lanes of one form sit
  together.
- **The band between two lanes** connects the two haplotypes at the nodes both
  walks share, and widens where the lower lane has sequence the upper lacks.

<Figure caption="GSTT1 in haplotype lanes stacked by structure. GRCh38 and the top six lanes lack it; from HG00097 haplotype 2 down, every lane carries it." src="/img/multiway_synteny/hprc_gstt1_lanes.png" />

## Filter the bubbles to inversions at FLNA / EMD {#inversions}

_FLNA_ and _EMD_ sit between two inverted repeats on Xq28, and the block between
them is inverted on many X chromosomes (Small et al. 1997). Open the figure's
live link, whose bubbles track is already added and filtered:

- **The band between two lanes** crosses itself, in blue, where the lower lane
  runs the block in the other direction.
- **HPRC release 2 bubbles** draws the graph's bubbles. `gfatools bubble` flags
  one as `inversion` when its paths disagree about orientation.
- **Filter by → Edit filters...** on that track holds the filter that keeps the
  flagged ones:

  ```jexl
  jexl:feature.inversion
  ```

<Figure caption="FLNA / EMD in haplotype lanes, three of each orientation, with the bubbles track filtered to inversions. The band crosses in blue where the inverted lanes, below, meet the lanes in GRCh38's orientation." src="/img/pangenome/hprc_inversion.png" />

## Choose lanes by name at IGL

**Lanes → Choose lanes...** picks lanes by name, for a haplotype the saved lanes
leave out. In any of the sessions above, type `chr22:22,800,001-22,850,000` and
choose `HG00099.1`, `HG002.1`, `HG00097.1`, `HG002.2` and `HG01074.1`, which
puts two rows with no ribbons at the foot.

<Figure caption="IGL in five lanes. HG002 haplotype 2 and HG01074 haplotype 1 have no step on the reference across the window, so their rows at the foot draw no ribbons and are headed with the length of the stretch." src="/img/pangenome/hprc_igl_deletion_lanes.png" />

## Check where lanes mislead {#limits}

Rows like those are one of several cases where the lanes are easy to misread:

- **A haplotype the graph does not align has no lane.** Picked by hand, it gets
  an empty row at the foot headed "no alignment in this window".
- **A stretch the haplotype skips across the window is a row with no ribbons**,
  as at IGL above. A haplotype with no step on the reference across the whole
  window shows as a row at the foot of the lanes, headed with the stretch's
  length, such as "no step on the reference across 150 kb".
- **The antibody loci hold the cell lines' deletions.** Many HPRC assemblies
  come from lymphoblastoid cell lines, whose V(D)J recombination deletes parts
  of IGH, IGK and IGL ([part 1](/docs/tutorials/pangenome_hprc#limits)), so the
  two rows at IGL above can be the cell line's deletion and not the donor's.
- **A lane can stop partway**, at the end of the graph's alignment of that
  haplotype; its sequence can run on past it.
- **One lane covers many haplotypes.** The page groups haplotypes into
  structural forms by their changes of the size its map draws (50 bp or more in
  a narrow window, larger in a wider one, as the map's first row states), so two
  haplotypes in one form can still differ in everything smaller.
- **Near-identical gene copies share one path**, so where the graph merges the
  copies, as at SMN1 / SMN2, a lane cannot show how many copies a haplotype has.

## Configure the haplotype lanes track

One track draws the lanes, reading each haplotype's walk from indexed files we
built from the release's graph. The hosted config holds it, and the config below
is the one to adapt for your own graph:

- **A walk** lists in order the nodes one haplotype passes through.
- **`assemblyNames`** on the track starts with the anchor, the assembly the walk
  file's reference is loaded as, and the haplotypes after it are the lanes the
  track opens with. The adapter's `assemblyNames` lists the anchor alone.
- **A lane** draws on the assembly whose `sample#haplotype` alias matches its
  haplotype (`HG00097.1` is aliased `HG00097#1`), which
  [one assembly entry](/docs/tutorials/pangenome_hprc#opening-the-haplotype-an-allele-came-from)
  declares. The lane picker used [at IGL](#choose-lanes-by-name-at-igl) offers
  every other haplotype in the walk file, with or without an assembly.
- **`assemblyNameToPanSN`** names the walk of an assembly with no such alias,
  here GRCh38's.
- The walk files for a graph of your own come from the
  [build below](#reproduce-it-end-to-end).

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "hprc_v2_1_walk_lanes",
  "name": "HPRC release 2 haplotypes, read from the haplotype walk files",
  "assemblyNames": ["hg38", "HG00097.1", "HG00099.1"],
  "adapter": {
    "type": "GfaWalksSyntenyAdapter",
    "walksUri": "https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.GRCh38",
    "assemblyNames": ["hg38"],
    "assemblyNameToPanSN": { "hg38": "GRCh38#0" }
  },
  "displays": [
    { "type": "MultiWaySyntenyDisplay", "height": 600 },
    { "type": "LinearGraphDisplay" }
  ]
}
```

### Where each haplotype's genes come from {#haplotype-genes}

JBrowse draws each lane with the genes annotated on that haplotype's assembly,
at that assembly's coordinates. HPRC annotated each release 2 assembly but
HG002's with CAT (the Comparative Annotation Toolkit), which projects GENCODE's
GRCh38 genes onto it. HG002's gene track is **RefSeq genes via JHU Liftoff
v0.6**.

Each haplotype is an assembly, such as `HG00097.1` aliased `HG00097#1`, holding
one gene track, **CAT genes (HG00097 haplotype 1, HPRC release 2)**. JBrowse
draws that track in the haplotype's lane. The GRCh38 lane draws **GENCODE v48
genes, Ensembl canonical transcript (GRCh38, as the CAT haplotype tracks)**,
which we reduced from GENCODE v48 by the rules the CAT tracks follow, so the
GRCh38 lane and a haplotype's lane name and draw a gene alike. **NCBI RefSeq
genes (hg38)** is a separate annotation and names some genes differently: RefSeq
calls _STK19_ _WHR1_.

The CAT tracks, HG002's Liftoff tracks and the GENCODE track keep protein-coding
transcripts only, with a filter on each track:

```json
"displayDefaults": {
  "filter": [{ "field": "jexl:feature.type=='mRNA'", "equal": true }]
}
```

Without the filter, a lncRNA or pseudogene that CAT projected onto one haplotype
and not another would read as a gain or a loss between lanes. The hosting rules
for the gene models, and what CAT still misses, are in the
[README.txt](https://jbrowse.org/pangenome/hprc-grch38/genes/README.txt) beside
the files, which also hold the non-coding models.

For a graph of your own, declare each haplotype you have an annotation for as an
assembly, and add the annotation as a gene track on it. The file is a GFF3 or
BED12 in that assembly's contig names, sorted and indexed with tabix, as
[Liftoff](https://github.com/agshumate/Liftoff) or
[CAT](https://github.com/ComparativeGenomicsToolkit/Comparative-Annotation-Toolkit)
writes from the reference's annotation; the
[C. elegans page](/docs/tutorials/pangenome_celegans#lane-genes) runs Liftoff
end to end. HG00097 haplotype 1's entries:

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
  },
  "displayDefaults": {
    "filter": [{ "field": "jexl:feature.type=='mRNA'", "equal": true }]
  }
}
```

Where an assembly has several annotation tracks, the lane takes a GFF3 before a
BED, and
[`laneGeneTracks`](/docs/config/multiwaysyntenydisplay/#slot-lanegenetracks) on
the display names one. GRCh38 has both in the hosted config, so the lanes
track's `MultiWaySyntenyDisplay` sets
`"laneGeneTracks": ["hg38_gencode_canonical"]` to draw the GENCODE BED in place
of the RefSeq GFF3.

## Reproduce it end to end

`gfa-to-tabix` builds the walk files the lanes read, with one command on the
release's GFA:

```bash
# the base-level GFA, 64 GB
wget -c https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.gfa.gz
# --refs: the reference sample whose coordinates the walk file is in
gfa-to-tabix hprc-v2.1-mc-grch38.gfa.gz --walks --refs GRCh38 \
  -o hprc-v2.1-mc-grch38
```

[README.txt](https://jbrowse.org/demos/hprc/README.txt) beside the hosted files
gives their provenance.

## See also

- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/pangenome_hprc_repeats)
- [](/docs/tutorials/pangenome_prepare_graph)
- [](/docs/tutorials/hg002_haplotypes)
- [](/docs/tutorials/allvsall_synteny)
- [](/docs/config_guides/grouping_and_ordering)

## External links

- Li H. [gfatools](https://github.com/lh3/gfatools), whose `bubble` subcommand
  flags the inversion.
- [gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/walks-format.md),
  which files each haplotype's walk under the reference so a window is one range
  request.
- [ggbandage](https://github.com/GMOD/ggbandage), which draws
  [a CYP2D6 deletion](https://gmod.org/ggbandage/articles/gallery.html#cyp2d6-deletion-as-a-dashed-edge-past-the-gene)
  as an edge past the gene in ggplot2.
- [ggtubemap](https://github.com/GMOD/ggtubemap), which draws haplotypes against
  each other as a tube map in ggplot2,
  [colored by phase](https://github.com/GMOD/ggtubemap#colour-by-anything).
- [panbandage](https://gmod.org/panbandage/)

## Citations

- [HPRC release 2](https://doi.org/10.64898/2026.07.21.739710), the release
  whose graph, assemblies and CAT annotations this page reads.
- Hughes et al. (2006).
  [A common CFH haplotype, with deletion of CFHR1 and CFHR3, is associated with lower risk of age-related macular degeneration](https://doi.org/10.1038/ng1890)
- Small et al. (1997).
  [Emerin deletion reveals a common X-chromosome inversion mediated by inverted repeats](https://doi.org/10.1038/ng0597-96)
