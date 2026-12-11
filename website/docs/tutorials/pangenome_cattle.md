---
title: Pangenome (cattle)
description:
  Open the bovine super-pangenome and its callset, and stack its assemblies as
  lanes, each aligned to the next, at published breed and species variants
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

The bovine super-pangenome
([Leonard et al. 2023](https://doi.org/10.1186/s13059-023-02969-y)) is one graph
of assemblies of taurine and indicine cattle breeds, yak, bison and gaur, built
on the ARS-UCD1.2 cattle reference, a Hereford that is itself one of the
assemblies. Each assembly is a named path through the graph, and
`vg deconstruct` turns those paths into a VCF that lists which assemblies have
each allele. To compare the assemblies' own sequence at a locus, we align them
to each other there and stack them as lanes under the graph. We:

- open a whole chromosome of the graph, with small variants folded
- open _HSPA1A_ in the graph track, with assemblies as lanes, each aligned to
  the one above it
- open a repeat upstream of _KIT_ and a deletion of _TAS2R46_ the same way, with
  the callset at _TAS2R46_
- load the graph, the callset and the lanes in your own JBrowse
- build them from the published graphs and assemblies

The first three start from the graph's page on
[genomes.jbrowse.org](https://genomes.jbrowse.org/pangenomes/bovine), which
loads the graph, bubble and callset tracks with RefSeq genes, and launches the
JBrowse 5 development build until JBrowse 5 ships.

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- the GraphGenomeView plugin, for the `GraphTrack` below. In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store); the
  [portal page](https://genomes.jbrowse.org/pangenomes/bovine) already loads it
- [`vg`](https://github.com/vgteam/vg) and
  [`vcfbub`](https://github.com/pangenome/vcfbub), to
  [deconstruct](#deconstruct-the-callset) the graph into a callset
- [`gfatools`](https://github.com/lh3/gfatools) and
  [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix), to
  [index the graph](#build-the-bovine-graph)
- [`minimap2`](https://github.com/lh3/minimap2),
  [`samtools`](https://www.htslib.org/) and
  [`liftoff`](https://github.com/agshumate/Liftoff), to
  [align the assemblies as lanes](#align-the-assemblies-as-lanes), and
  [`agc`](https://github.com/refresh-bio/agc) to unpack the gaur assembly

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,vg,vcfbub,gfatools,gfa-to-tabix,minimap2,samtools,liftoff,agc -->

```bash
# Debian/Ubuntu
sudo apt install tabix minimap2 samtools
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib vg vcfbub gfatools minimap2 \
  samtools liftoff agc
# any platform
# gfa-to-tabix 5.3.0 or later
cargo install gfa-to-tabix
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,vg,vcfbub,gfatools,gfa-to-tabix,minimap2,samtools,liftoff,agc -->

## The data

The tracks read the hosted files by URL, so you don't need these files to follow
the page. The build scripts start from them:

| What it is                                                                          | File                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The published graphs the build starts from, 12 GB                                   | [Zenodo 7737904](https://doi.org/10.5281/zenodo.7737904)                                                                                                                                                                                                                                                                                                                                                                                              |
| The gaur assembly the lanes align, among the archive's assemblies, 1.4 GB           | [Zenodo 5906579](https://doi.org/10.5281/zenodo.5906579)                                                                                                                                                                                                                                                                                                                                                                                              |
| The Angus, Simmental, Highland, bison and yak assemblies the lanes align, from NCBI | [UOA_Angus_1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_003369685.2/), [ARS_Simm1.0](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_018282465.1/), [ARS_UNL_Btau-highland_paternal_1.0_alt](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_009493655.1/), [ARS-UCSC_bison1.0](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_018282365.1/), [ARS_UNL_BGru_maternal_1.0_p](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_009493645.1/) |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                   | File                                                                                                                                            |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Each assembly's walk through the graph, filed by its place on bosTau9                        | [bovine-arsucd12-minigraph.bosTau9.walks.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bosTau9.walks.gz)             |
| The bubble index, where assemblies' paths split and rejoin                                   | [bovine-arsucd12-minigraph.bubbles.bed.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bubbles.bed.gz)                 |
| The overview used for whole chromosomes, with variants under 10 kb folded into the reference | [bovine-arsucd12-minigraph.fold10000.graph.bed.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.fold10000.graph.bed.gz) |
| The deconstructed callset, a genotype column for each assembly but the reference             | [bovine-arsucd12-minigraph.vcf.gz](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.vcf.gz)                                 |
| The callset's sample table, each assembly's breed and lineage                                | [bovine-arsucd12-minigraph.samples.tsv](https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.samples.tsv)                       |
| Each locus's assemblies, each aligned to the next                                            | [bovine_lanes.kit.paf](https://jbrowse.org/demos/bovine_lanes/bovine_lanes.kit.paf), and `hspa1a` and `tas2r46` beside it                       |
| Each assembly's genes at the three loci, placed by Liftoff                                   | [ANG.gff3.gz](https://jbrowse.org/demos/bovine_lanes/genes/ANG.gff3.gz), and the other assemblies' beside it                                    |

</details>

## Open chr23 with small variants folded {#overview-of-chr23-with-one-node-per-variant-region}

We'll start with a whole chromosome, where the graph track reads its coarse
tier, in which every variant under 10 kb is folded into the reference. As it
draws, the graph track also folds each variant narrower than 10 pixels, which at
this zoom leaves chr23 as one line with its genes:

- Open
  [chr23 on the portal page](https://genomes.jbrowse.org/pangenomes/bovine/?region=chr23)
  and press **Open in JBrowse**.
- Turn on **Bovine super-pangenome: variability (segments per bubble)** in the
  track selector, a curve of where the assemblies differ most.

The link opens the whole chromosome, `chr23:1-52,498,615`.

<Figure caption="Chromosome 23 with RefSeq genes, segments per bubble as a curve, and the graph track." src="/img/pangenome/bovine_whole_chromosome.png" />

## Open HSPA1A with the assemblies as lanes

ARS-UCD1.2 lacks an 11 kb segment beside the heat shock gene _HSPA1A_, which
contains _HSPA1B_, its near-identical copy (Leonard et al. 2022). The graph
track draws the segment as a loop off the reference. On the portal page, type
`chr23:27,508,000-27,536,000` into the region box and press **Open in JBrowse**.

The lanes under the graph are Angus, gaur, bison and yak, each aligned to the
lane above it by minimap2, with bosTau9's RefSeq genes placed on each by
Liftoff. [Align the assemblies as lanes](#align-the-assemblies-as-lanes) builds
them and loads them as a track; the link under each figure opens them with the
graph.

<Figure caption="HSPA1A with the graph track over the RefSeq genes and four assemblies as lanes, each aligned to the one above. Every lane's header names an 11 kb insertion against ARS-UCD1.2. Yak's lane is an unplaced contig, the only place the window aligns in its assembly." src="/img/pangenome/bovine_bola.png" />

## Open published variants

Each locus below is a structural variant a paper reported in one of these breeds
or species. The assemblies without it are the control.

### Open the repeat upstream of KIT

Simmental and Hereford cattle have white heads. Milia et al. (2025) tied the
trait to a structural variant upstream of _KIT_ holding a variable number of
tandemly duplicated 14.3 kb repeats, of which the color-headed assemblies they
built have only part of one copy. On the portal page, type
`chr6:70,050,000-70,260,000` into the region box and press **Open in JBrowse**.
The lanes are Simmental and Angus.

<Figure caption="Upstream of KIT with the graph track over the RefSeq genes and two assemblies as lanes, each aligned to the one above. Across the repeat the graph draws as a 14.3 kb loop, Simmental's lane has a 14 kb insertion against ARS-UCD1.2 and Angus's a 21 kb deletion." src="/img/pangenome/bovine_kit.png" />

### Open the TAS2R46 deletion in gaur

_TAS2R46_ encodes a bitter taste receptor. Leonard et al. (2022) found a 17 kb
deletion in gaur that removes it. On the portal page, type
`chr5:98,575,000-98,615,000` into the region box and press **Open in JBrowse**,
which opens the callset under the graph. The lanes are Highland, Angus and gaur.

<Figure caption="TAS2R46 with the graph track, the callset and the RefSeq genes over three assemblies as lanes, each aligned to the one above. Gaur's lane has a 17 kb deletion across TAS2R46 and LOC782957, and the callset gives gaur alone the deletion allele (red)." src="/img/pangenome/bovine_tas2r46.png" />

## Load the graph in your own JBrowse {#load-the-graph}

The portal's launches load these tracks for you. In your own JBrowse, we'll load
the reference the graph is anchored to, then the graph track. The graph track
reads the walk file, which lists each assembly's route through the graph, as
[Make the walk file](#make-the-walk-file) shows. `walksUri` is the file's
prefix, and `coarse` names the overview the build folds at 10 kb, which the
track draws when zoomed out to a whole chromosome. The walk file names the
reference's sequences `bosTau9#0#chr23`, so `assemblyNameToPanSN` maps the
assembly to that prefix. The URLs below are our hosted copy, so swap both
prefixes for your own build's.

```json addassembly genome=bosTau9
{
  "name": "bosTau9",
  "aliases": ["ARS-UCD1.2"],
  "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/bosTau9/bigZips/bosTau9.2bit",
  "refNameAliases": {
    "uri": "https://jbrowse.org/ucsc/bosTau9/bosTau9.chromAlias.txt"
  }
}
```

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "bovine_minigraph_walks",
  "name": "Bovine assemblies through the super-pangenome, read from the walk file",
  "assemblyNames": ["bosTau9"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bosTau9",
    "coarse": {
      "uri": "https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.fold10000",
      "format": 2,
      "aboveBpPerPx": 1000
    },
    "assemblyNameToPanSN": { "bosTau9": "bosTau9#0" }
  }
}
```

The RefSeq genes and the number of segments in each bubble, as a curve, go above
the graph. The graph track draws the genes too: it outlines each exon in gold
along the reference's path and pins each gene's name beside it.

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "bosTau9_ncbiRefSeq_ucsc",
  "name": "NCBI RefSeq genes (bosTau9)",
  "assemblyNames": ["bosTau9"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/ucsc/bosTau9/ncbiRefSeq.gff.gz",
    "csi": true
  }
}
```

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "bovine_bubble_score",
  "name": "Bovine super-pangenome: variability (segments per bubble)",
  "assemblyNames": ["bosTau9"],
  "adapter": {
    "type": "MinigraphBubbleAdapter",
    "uri": "https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bubbles.bed.gz",
    "csi": true
  }
}
```

### Load the callset

The callset has a genotype for each assembly but the reference, one record per
bubble ([Deconstruct the callset](#deconstruct-the-callset)). Its sample names
are the three-letter codes on each assembly's path, and the sample table's first
column has to match them. On a mismatch JBrowse leaves the row unlabelled and
raises no error:

```text
name	breed	lineage
ANG	Angus	taurine
BIS	Bison	bison
```

The display config below gives each assembly a row, a color, a label and its
breed order:

- `rows.field: "haplotype"` draws one row per assembly: blue for a site's
  commonest alternate allele and red for any other, or a color per allele where
  one multiallelic site is the only one in view
- `rows.sort` lists the cattle breeds above the wild species, and `rows.labels`
  writes each breed beside its row
- `rows.color` is a
  [grammar-of-graphics color scale](/docs/config_guides/mark_display) on each
  row's label bar, mapping the sample table's `lineage` column through `domain`
  to `range`
- `records.labels.name.show: false` hides each record's ID, which names the
  bubble's end segments

```json addtrack loc=chr5:98,575,000-98,615,000
{
  "type": "VariantTrack",
  "trackId": "bovine_pangenome_vcf",
  "name": "Bovine super-pangenome variants (12 assemblies)",
  "assemblyNames": ["bosTau9"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.vcf.gz",
    "csi": true,
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.samples.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "rows": {
        "field": "haplotype",
        "sort": [
          "ANG",
          "BSW",
          "HIG",
          "OBV",
          "PIE",
          "SIM",
          "BRA",
          "NEL",
          "GAU",
          "BIS",
          "YAK"
        ],
        "labels": {
          "ANG": "Angus",
          "BSW": "Brown Swiss",
          "HIG": "Highland",
          "OBV": "Original Braunvieh",
          "PIE": "Piedmontese",
          "SIM": "Simmental",
          "BRA": "Brahman",
          "NEL": "Nellore",
          "GAU": "Gaur",
          "BIS": "Bison",
          "YAK": "Yak"
        },
        "color": {
          "field": "lineage",
          "scale": {
            "domain": ["taurine", "indicine", "gaur", "bison", "yak"],
            "range": ["#0072B2", "#E69F00", "#009E73", "#CC79A7", "#D55E00"]
          }
        }
      },
      "records": {
        "labels": {
          "name": { "show": false }
        }
      }
    }
  ]
}
```

## Align the assemblies as lanes

Each lane is an assembly the graph was built from, aligned to the lane above it,
so a band between two lanes is a real pairwise alignment of those two
assemblies. Most come from NCBI as FASTA. The gaur assembly is the `G_hifiasm`
sample in an AGC archive, which `agc` unpacks. No source names the graph's `GAU`
path as `G_hifiasm`; we infer it because Leonard et al. (2022) built the graph
from the hifiasm assemblies.

```bash
# getset writes one sample's sequences as FASTA; listset names the samples
agc getset assemblies.agc G_hifiasm > gaur.fa
```

For each locus,
[`build_bovine_lanes.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_bovine_lanes.sh)
finds the stretch of each assembly that the bosTau9 window aligns to and fetches
it. Then it aligns each stretch to the one stacked above it:

<!-- from: scripts/build_bovine_lanes.sh -->

```bash
# -c writes the CIGAR the lanes draw indels from, --eqx splits its matches
#   from its mismatches
# --secondary=no keeps the primary chain of each pair, so a tandem copy
#   aligns once and the extra copies are insertions
minimap2 -c --eqx -x asm20 --secondary=no lower.fa upper.fa > pair.paf
```

The script also aligns each stretch to the bosTau9 window the same way: the
display places each lane under the window by that alignment, and draws the bands
from the pair above. Each sequence name in the PAF is PanSN,
`<assembly>#0#<contig>`, so one file holds every pair at a locus. bosTau9's
RefSeq genes in the window go onto each stretch with Liftoff, and the script
shifts both the PAF and the genes back onto each assembly's own contig:

<!-- from: scripts/build_bovine_lanes.sh omits: -u -->

```bash
# -a 0.9: a gene whose exons align over less than 90% of their length is
#   marked partial_mapping=True
# -s 0.9: one whose exons align below 90% identity is marked low_identity=True
liftoff -g window.genes.gff -o stretch.liftoff.gff3 -a 0.9 -s 0.9 \
  stretch.fa window.fa
```

The script then drops every gene marked `low_identity=True`, with its
transcripts and exons, so a gene the assembly lacks is not drawn on a paralog:
gaur's _TAS2R46_ otherwise lands on another bitter taste receptor at 81%
identity. A gene marked only `partial_mapping=True` stays: it matches at 90%
identity or more over part of its length, as a gene does when the stretch ends
inside it or a deletion takes out some of its exons, and the lane draws that
part.

Each lane needs its assembly, which the track reads from a chromosome sizes
file, and the genes placed on it. Angus's are below, and every other lane's
follow the same form, with its code in place of `ANG`:

```json addassembly
{
  "name": "ANG",
  "displayName": "Angus (UOA_Angus_1)",
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "ANG-ReferenceSequenceTrack",
    "adapter": {
      "type": "ChromSizesAdapter",
      "uri": "https://jbrowse.org/demos/bovine_lanes/ANG.chrom.sizes"
    }
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "bovine_lanes_genes_ANG",
  "name": "Angus genes (bosTau9 RefSeq, placed by Liftoff)",
  "assemblyNames": ["ANG"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/bovine_lanes/genes/ANG.gff3.gz",
    "csi": true
  }
}
```

Each locus's PAF is one synteny track, which draws in a multi-way synteny
display with bosTau9 on top and a lane per assembly below, in `rows.sort` order.
The lanes draw each assembly's gene track, which they find by its assembly:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "bovine_lanes_kit",
  "name": "Bovine assemblies at KIT, each aligned to the next (minimap2)",
  "assemblyNames": ["bosTau9", "SIM", "ANG"],
  "adapter": {
    "type": "MultiGenomePAFAdapter",
    "uri": "https://jbrowse.org/demos/bovine_lanes/bovine_lanes.kit.paf",
    "assemblyNames": ["bosTau9", "SIM", "ANG"]
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "rows": { "sort": ["SIM", "ANG"] }
    }
  ]
}
```

**Bovine assemblies at HSPA1A, each aligned to the next (minimap2)** and
**Bovine assemblies at TAS2R46, each aligned to the next (minimap2)** take the
same form, with `bovine_lanes.hspa1a.paf` over `ANG`, `GAU`, `BIS` and `YAK`,
and `bovine_lanes.tas2r46.paf` over `HIG`, `ANG` and `GAU`.

## Build the bovine graph

The Zenodo archive (Leonard et al. 2023) holds one
[minigraph](https://github.com/lh3/minigraph) graph (Li et al. 2020) per
autosome, each holding every assembly's path as a P line. Each graph numbers its
segments from 1, so the build script renumbers them before joining the
autosomes.

### Make the walk file

The walk file comes straight from the P lines. The build script names each in
PanSN, `<assembly>#0#chr23` with the Hereford path renamed `bosTau9`, shifts
chromosome 23's segment ids up by 230,000,000, and joins the 29 graphs into
`walks.gfa.gz`. Then:

<!-- from: scripts/build_bovine_pangenome.sh -->

```bash
# --walks: write bovine-arsucd12-minigraph.bosTau9.walks.gz and its index, in
#   bosTau9's coordinates
gfa-to-tabix walks.gfa.gz --walks --refs bosTau9 -o bovine-arsucd12-minigraph
```

### Make the bubbles and the coarse tier

Both read an rGFA, whose `SN`/`SO`/`SR` tags give each segment's contig, offset
and rank.
[`gfa_paths_to_rgfa.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/gfa_paths_to_rgfa.py)
recovers those tags from the P lines and writes the joined graph as
`bovine-arsucd12-minigraph.rgfa.gz`.

<!-- from: scripts/build_bovine_pangenome.sh -->

```bash
# gfatools bubble writes the bubbles unsorted
gzip -dc bovine-arsucd12-minigraph.rgfa.gz | gfatools bubble - | sort -k1,1 -k2,2n |
  bgzip > bovine-arsucd12-minigraph.bubbles.bed.gz
tabix -f -C -p bed bovine-arsucd12-minigraph.bubbles.bed.gz
```

<!-- from: scripts/build_bovine_pangenome.sh -->

```bash
# --below: fold variants under 10 kb into the reference
# --layout contig: each segment under its coordinate on its source contig
gfa-to-tabix fold bovine-arsucd12-minigraph.rgfa.gz --below 10000 --layout contig -o bovine-arsucd12-minigraph.fold10000
```

### Deconstruct the callset

`vg deconstruct` runs once per chromosome over the same graph, and writes a
record per bubble at every level of nesting, so a bubble inside a bubble repeats
its parent's alleles. `vcfbub` keeps the outer record:

<!-- from: scripts/build_bovine_pangenome.sh -->

```bash
# rename the reference path (HER, Hereford) to the assembly's refName, so
# deconstruct writes CHROM as chr1
awk -F'\t' -v OFS='\t' '$1 == "P" && $2 == "HER" { $2 = "chr1" } { print }' \
  1.gfa > chr1.gfa
# -p: vg's PackedGraph format, which deconstruct reads
vg convert -g chr1.gfa -p > chr1.vg
# -p: the reference path to decompose against
# -a: nested snarls too, each with its level (LV) and parent (PS)
vg deconstruct -p chr1 -a -t 8 chr1.vg > chr1.raw.vcf
# -l 0: keep only the top level of the snarl tree
# -r 100000: replace a site whose reference allele runs past 100 kb by the
#   sites nested in it, as cactus-pangenome does by default
vcfbub --input chr1.raw.vcf -l 0 -r 100000 > chr1.vcf
```

`vg deconstruct` reads each assembly's path from a P line, which these published
graphs hold. A minigraph rGFA has no P lines, so for one of your own,
`minigraph --call` maps each assembly back through the graph and writes its
allele at every bubble. The VCF's CHROM column is the `-p` path name, which has
to equal the assembly's refName.

## Reproduce it end to end

[`build_bovine_pangenome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_bovine_pangenome.sh)
builds the graph's files on Linux, since it needs GNU tools. It downloads the 12
GB Zenodo archive, then:

- joins the autosomes' graphs and recovers their rGFA tags, and stops if the
  reference path's chromosome lengths differ from bosTau9's
- writes the walk file, the bubbles and the coarse tier with the commands above
- deconstructs the callset with the `vg deconstruct` and `vcfbub` calls above,
  one chromosome at a time

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_bovine_pangenome.sh
bash build_bovine_pangenome.sh
```

[`build_bovine_lanes.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_bovine_lanes.sh)
builds the lanes. It downloads bosTau9 and the six assemblies, then:

- finds the stretch of each assembly that each bosTau9 window aligns to
- aligns each stretch to the one stacked above it, with the `minimap2` call
  above
- places bosTau9's RefSeq genes on each stretch with Liftoff
- lifts the alignments and the genes onto each assembly's own contigs

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_bovine_lanes.sh
bash build_bovine_lanes.sh
```

A [README.txt](https://jbrowse.org/demos/bovine_pangenome/README.txt) beside the
hosted graph files lists the source and every modification.

## See also

- [](/docs/tutorials/pangenome_mouse)
- [](/docs/tutorials/pangenome_rice)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/pangenome_hprc_repeats)
- [](/docs/tutorials/pangenome_prepare_graph)
- [](/docs/user_guides/multiway_synteny_display)

## Citations

- Leonard et al. (2022).
  [Structural variant-based pangenome construction has low sensitivity to variability of haplotype-resolved bovine assemblies](https://doi.org/10.1038/s41467-022-30680-2)
- Leonard et al. (2023).
  [Graph construction method impacts variation representation and analyses in a bovine super-pangenome](https://doi.org/10.1186/s13059-023-02969-y),
  with its graphs on [Zenodo](https://doi.org/10.5281/zenodo.7737904)
- Li et al. (2020).
  [The design and construction of reference pangenome graphs with minigraph](https://doi.org/10.1186/s13059-020-02168-z)
- Milia et al. (2025).
  [Taurine pangenome uncovers a segmental duplication upstream of KIT associated with depigmentation in white-headed cattle](https://doi.org/10.1101/gr.279064.124)
