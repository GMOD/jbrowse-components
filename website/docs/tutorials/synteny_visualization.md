---
title: Synteny from pairwise minimap2 alignments (H. pylori strains)
sidebar_label: Synteny (pairwise minimap2)
description:
  Align two assemblies with minimap2 and compare them in the dotplot and linear
  synteny views
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Whole-genome alignments
---

Two assemblies of one species share most of their sequence, and an alignment
between them shows where the order breaks: an inversion, a moved block, a gene
only one strain has. We align three _Helicobacter pylori_ strains (26695, CHC155
and J99) with minimap2, one pair at a time, and the steps work the same on any
pair of assemblies of your own.
[Which tutorial fits your file](/docs/config_guides/synteny_track#tutorial-by-file)
lists the page for other inputs. We:

- load the assemblies, and the minimap2 PAF as a synteny track, indexed as PIF
  when it is large
- open the whole-genome alignment in a dotplot view
- stack the strains in a linear synteny view, with a gene track on each row
- color the gene tracks by gene symbol, so an ortholog is one color down the
  stack

## Prerequisites

- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- [minimap2](https://github.com/lh3/minimap2)
- htslib (`bgzip`, `tabix`), which `jbrowse make-pif` calls
- `python3`, which the build script uses to copy the hub configs
- `node`, for the [JBrowse CLI](/docs/cli)

<!-- BEGIN GENERATED TUTORIAL_INSTALL minimap2,htslib,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install minimap2 tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge minimap2 htslib nodejs
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL minimap2,htslib,node,jbrowse-cli -->

## The data

Three _H. pylori_ RefSeq assemblies and their genome hubs on genomes.jbrowse.org
([26695](https://genomes.jbrowse.org/accession/GCF_000307795.1/),
[CHC155](https://genomes.jbrowse.org/accession/GCF_025998455.1/),
[J99](https://genomes.jbrowse.org/accession/GCF_000982695.1/)). Each hub serves
the sequence minimap2 aligns and a config holding the assembly and its NCBI
RefSeq genes.

The tracks below read local files that the
[build script](#reproduce-it-end-to-end) writes from these, so run it first (it
fetches everything itself), or follow
[Align the assemblies](#align-the-assemblies) on any pair of assemblies of your
own.

| What it is                      | File                                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 26695 GCF_000307795.1 sequence  | [GCF_000307795.1.fa.gz](https://hgdownload.soe.ucsc.edu/hubs/GCF/000/307/795/GCF_000307795.1/GCF_000307795.1.fa.gz) |
| CHC155 GCF_025998455.1 sequence | [GCF_025998455.1.fa.gz](https://hgdownload.soe.ucsc.edu/hubs/GCF/025/998/455/GCF_025998455.1/GCF_025998455.1.fa.gz) |
| J99 GCF_000982695.1 sequence    | [GCF_000982695.1.fa.gz](https://hgdownload.soe.ucsc.edu/hubs/GCF/000/982/695/GCF_000982695.1/GCF_000982695.1.fa.gz) |

## Align the assemblies

minimap2 takes the target genome first and the query second, and writes one PAF
row per aligned block:

<!-- from: scripts/build_hpylori_synteny.sh -->

```bash
# -x asm20: the assembly preset for strains this diverged
# -c: emit the base-level CIGAR the linear synteny view draws from
# --eqx: split CIGAR matches (=) from mismatches (X)
minimap2 -c -x asm20 --eqx hpylori_26695.fa.gz hpylori_j99.fa.gz > 26695_vs_j99.paf
```

[Color by value → Identity](/docs/user_guides/linear_synteny_view#coloring-the-ribbons)
reads the PAF's divergence tag or match counts.

JBrowse also loads [MUMmer](https://github.com/mummer4/mummer) `.delta` and UCSC
`.chain` files directly. To convert them to PAF instead,
[paftools.js](https://github.com/lh3/minimap2/blob/master/misc/paftools.js)
`delta2paf` reads a `.delta`, and
[chain2paf](https://github.com/AndreaGuarracino/chain2paf) reads a `.chain`.

## Set up the assemblies and the alignment

We'll load each strain's assembly from its hub. Each strain's hub `config.json`
holds a whole JBrowse assembly: the 2bit sequence, an alias table and the NCBI
RefSeq gene track. The build adds the old short name as an alias, so a session
can still say `hpylori_26695`:

```json
{
  "name": "GCF_000307795.1",
  "displayName": "H. pylori 26695",
  "aliases": ["hpylori_26695"],
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "GCF_000307795.1-ReferenceSequenceTrack",
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/000/307/795/GCF_000307795.1/GCF_000307795.1.2bit",
      "chromSizes": "https://hgdownload.soe.ucsc.edu/hubs/GCF/000/307/795/GCF_000307795.1/GCF_000307795.1.chrom.sizes.txt"
    }
  },
  "refNameAliases": {
    "adapter": {
      "type": "RefNameAliasAdapter",
      "refNameColumnHeaderName": "ucsc",
      "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/000/307/795/GCF_000307795.1/GCF_000307795.1.chromAlias.txt"
    }
  }
}
```

`refNameColumnHeaderName` makes the UCSC name canonical, so the views show
`NC_018939v1` where the FASTA and the PAF have `NC_018939.1`; the alias table
maps one to the other. CHC155 (`GCF_025998455.1`) and J99 (`GCF_000982695.1`)
load the same way from their hubs.

For your own genomes, the FASTA is the assembly. The `.fai` and `.gzi` sit
beside a bgzipped FASTA, and its sequence names are the ones your PAF uses, so
no alias table is needed:

```json addassembly
{
  "name": "strainA",
  "uri": "strainA.fa.gz"
}
```

The alignment then goes on under the assembly names. `assemblyNames` runs
`query,target`, the reverse of the minimap2 argument order:
`minimap2 target.fa query.fa` becomes `["query", "target"]`. The adapter names
the same pair as `queryAssembly` and `targetAssembly`, since it reads them off
its own config. A PAF that is not indexed needs no index beside its `uri`; swap
in your own file.

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "26695_vs_j99",
  "name": "26695 vs J99",
  "assemblyNames": ["GCF_000982695.1", "GCF_000307795.1"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "26695_vs_j99.paf",
    "queryAssembly": "GCF_000982695.1",
    "targetAssembly": "GCF_000307795.1"
  }
}
```

When a track's `assemblyNames` are in the wrong order, JBrowse draws an empty
band and shows a warning in the view header:

<Figure caption="A synteny track whose assemblyNames are reversed draws an empty band, and the warning icon in its header opens a dialog reporting the reversal." src="/img/sv_synteny/assembly_order_warning.png" />

A bacterial PAF is small enough to load whole. For a large whole-genome
alignment, convert the PAF to [](/docs/developer_guides/pif_format) so JBrowse
fetches only the alignments in the current viewport:

```bash
jbrowse make-pif alignment.paf
jbrowse add-track alignment.pif.gz -a query,target --load copy
```

## Read the whole genome in a dotplot

**Add → Dotplot view** opens the import form in **Quick start**: pick the track
just added and click **Launch**. **Swap** transposes the axes. **Manual** picks
each axis and a synteny file by hand.

<Figure caption="26695 (x) against J99 (y). The backbone runs anti-diagonal, so the two strains share most of their gene order, as Alm et al. (1999) found; it jumps from the bottom edge to the top because the two circular chromosomes start at different bases." src="/img/sv_synteny/dotplot.png" />

To open any part of the dotplot at base resolution, drag a box across it, then
right-click inside the box and choose **Linear synteny view**.

## Stack the strains

A synteny band joins matching regions of two adjacent rows only, so a 26695 /
CHC155 / J99 stack needs the two adjacent alignments:

<!-- from: scripts/build_hpylori_synteny.sh -->

```bash
minimap2 -c -x asm20 --eqx hpylori_26695.fa.gz hpylori_chc155.fa.gz > 26695_vs_chc155.paf
minimap2 -c -x asm20 --eqx hpylori_chc155.fa.gz hpylori_j99.fa.gz > chc155_vs_j99.paf
```

With one file per pair, the pairs you aligned fix the row order.

Take the third assembly from its hub and add both alignments the same way as
above, then:

- **Add → Linear synteny view**, then switch to **Manual**.
- Pick an assembly per row, with **Add row** for the third.
- Click the arrow between each adjacent pair to choose that band's synteny
  track: 26695 against CHC155, then CHC155 against J99.
- Click **Launch**, and all the strains stack in one view.

Zoom each row in once with its magnifier, then open each strain's gene track,
**NCBI RefSeq - RefSeq All (GFF)**, from the track selector for that row.

J99 has a short inversion that 26695 and CHC155 lack. To frame it, type one
window into each row's search box, top to bottom; `[rev]` flips the 26695 row,
which runs opposite to the other two strains here:

```text
NC_018939v1:1,489,400-1,509,400[rev]
NZ_AP026446v1:99,000-119,000
NZ_CP011330v1:1,238,100-1,258,100
```

<Video src="/media/synteny/three_strain_import.mp4" caption="The four steps above and the gene tracks after them: Manual, a genome per row with Add row for the third, each connector showing the alignment it resolved for that pair, Launch, a zoom in on each row, and each strain's gene track from the track selector for that row." />

<Figure caption="Three H. pylori strains stacked with a gene track on each. The ribbons into J99 cross over its inverted block." src="/img/sv_synteny/linear_synteny_genes.png" />

## Color genes by ortholog

Most genes here share a `gene` attribute, so it works as an ortholog id. In
[grammar-of-graphics](/docs/config_guides/mark_display) terms, a track's
`encoding.color` is a color scale, a `field` mapped to colors. On each gene
track's menu:

- pick **Color by → Attribute...** and enter `gene` as the field
- open **Advanced → Edit plot...** to see the setting as text, where an edit
  applies live

An ortholog is then one color down all the rows, and a gene with no `gene` value
(most genes here have only a locus tag) stays grey.

<Figure caption="The strains after Color by → Attribute... with gene: a shared symbol takes one color down all three rows, and genes with only a locus tag stay grey." src="/img/sv_synteny/ortholog_colors.png" />

The config below is the same setting on the hub's gene track:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "GCF_000307795.1-ncbiGff",
  "name": "NCBI RefSeq - RefSeq All (GFF)",
  "assemblyNames": ["GCF_000307795.1"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/hubs/genark/GCF/000/307/795/GCF_000307795.1/GCF_000307795.1_ASM30779v1_genomic.gff.gz",
    "index": {
      "location": {
        "uri": "https://jbrowse.org/hubs/genark/GCF/000/307/795/GCF_000307795.1/GCF_000307795.1_ASM30779v1_genomic.gff.gz.csi"
      },
      "indexType": "CSI"
    }
  },
  "displayDefaults": {
    "filter": ["geneLike"],
    "encoding": { "color": "gene" }
  }
}
```

## Reproduce it end to end

One script builds everything above,
[`build_hpylori_synteny.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_hpylori_synteny.sh),
in three steps:

- Download each strain's sequence and config from its genome hub, so the
  alignments and the assemblies come from the same files.
- Align CHC155 to 26695, J99 to CHC155 and J99 to 26695 with
  `minimap2 -x asm20 --eqx`, and index each alignment as PIF.
- Write the config with the hub assemblies and gene tracks, the pairwise synteny
  tracks, and a default session stacking all the strains.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_hpylori_synteny.sh
bash build_hpylori_synteny.sh          # builds ./hpylori_synteny_build/jbrowse2
npx --yes serve hpylori_synteny_build/jbrowse2 # then open the printed URL
```

## See also

- [](/docs/config_guides/synteny_track)
- [](/docs/user_guides/dotplot_view)
- [](/docs/user_guides/linear_synteny_view)
- [](/docs/tutorials/genomes_synteny)
- [](/docs/tutorials/hg002_haplotypes)
- [](/docs/tutorials/allvsall_synteny)
- [](/docs/tutorials/multiway_synteny_grape_peach_cacao)
- [](/docs/tutorials/syri_synteny)
- [](/docs/tutorials/circular_synteny)
- [](/docs/config_guides/maf_track)

## Citations

- Alm et al. (1999).
  [Genomic-sequence comparison of two unrelated isolates of the human gastric pathogen _Helicobacter pylori_](https://doi.org/10.1038/16495)
- Diesh et al. (2024).
  [Setting Up the JBrowse 2 Genome Browser](https://doi.org/10.1002/cpz1.1120)
- Diesh et al. (2023).
  [JBrowse 2: A Modular Genome Browser with Views of Synteny and Structural Variation](https://doi.org/10.1186/s13059-023-02914-z)
