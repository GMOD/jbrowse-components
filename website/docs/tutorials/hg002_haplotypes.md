---
title: Comparing one genome's two haplotypes (T2T-HG002)
sidebar_label: Synteny (haplotypes, T2T-HG002)
description:
  Load T2T-HG002 v1.2 and the Q100 project's own chain between the haplotypes,
  plot one haplotype against the other genome-wide, and look at the 8p23.1
  inversion in a linear synteny view
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Whole-genome alignments
---

A person has two copies of each chromosome, one from each parent, and a complete
diploid assembly lets us lay them against each other. We use T2T-HG002 v1.2, the
Q100 project's telomere-to-telomere assembly of the HG002 reference individual,
and:

- load the diploid assembly, and the chain between the haplotypes as a synteny
  track
- open a dotplot of the mother's copy of every chromosome against the father's
- open the 8p23.1 inversion in a linear synteny view, with **Follow** keeping
  the two haplotypes in register

## Prerequisites

- a JBrowse instance to load the config into (the
  [web quickstart](/docs/quickstart_web), or the
  [desktop quickstart](/docs/quickstart_desktop))
- for two haplotypes of your own, [minimap2](https://github.com/lh3/minimap2) to
  align them, and `bgzip` (htslib) and `samtools` to compress and index the
  FASTA

<!-- BEGIN GENERATED TUTORIAL_INSTALL minimap2,htslib,samtools -->

```bash
# Debian/Ubuntu
sudo apt install minimap2 tabix samtools
# or conda, which has every tool above
conda install -c bioconda -c conda-forge minimap2 htslib samtools
```

<!-- END GENERATED TUTORIAL_INSTALL minimap2,htslib,samtools -->

## The data

T2T-HG002 v1.2, the [Q100 project](https://github.com/marbl/HG002)'s diploid
assembly, and the chain between its haplotypes the project publishes, with one
set of chains per direction
([Hansen et al. 2026](https://doi.org/10.1016/j.cell.2026.06.016)), plus JHU
Liftoff v0.6 gene models built on v1.1.

Nothing to download: the track configs below read these files by URL. Two
haplotypes of your own go in one FASTA, as _Load the assembly and the chain_
describes.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                                       | File                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The diploid assembly, both haplotypes in one FASTA (e.g. `chr1_MATERNAL`, `chr1_PATERNAL`)                       | [hg002v1.2.fasta.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/hg002v1.2.fasta.gz)                                                    |
| The Q100 project's chain between the haplotypes                                                                  | [hg002v1.2_to_other_haplotype.chain.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/changes/hg002v1.2_to_other_haplotype.chain.gz)      |
| The JHU Liftoff v0.6 gene models, maternal haplotype (the paternal file sits beside it, `PAT` in place of `MAT`) | [hg002v1.1.MAT.loff.v0.6.gff.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/annotation/JHULiftoff/v0.6/hg002v1.1.MAT.loff.v0.6.gff.gz) |

</details>

## Load the assembly and the chain

JBrowse reads the assembly and the chain from their published URLs, picking the
adapter from the extension and finding the `.fai` and `.gzi` beside the FASTA.

```json addassembly
{
  "name": "hg002v1.2",
  "displayName": "T2T-HG002 v1.2 (diploid)",
  "uri": "https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/hg002v1.2.fasta.gz"
}
```

The alignment is a synteny track over the Q100 chain. Its query and target
assemblies are both `hg002v1.2`, since the two haplotypes are contigs of one:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "hg002v1.2_mat_vs_pat",
  "name": "Maternal vs paternal (Q100 chain)",
  "assemblyNames": ["hg002v1.2", "hg002v1.2"],
  "adapter": {
    "type": "ChainAdapter",
    "uri": "https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/changes/hg002v1.2_to_other_haplotype.chain.gz",
    "queryAssembly": "hg002v1.2",
    "targetAssembly": "hg002v1.2"
  }
}
```

Two haplotypes of your own need:

- **One FASTA** holds both, with contig names that tell them apart (`_MATERNAL`
  and `_PATERNAL`, as above), compressed with `bgzip` and indexed with
  `samtools faidx` so the `.fai` and `.gzi` sit beside it
- **One alignment** of the file against itself, as below, where `-X` leaves out
  the self-alignments
- **One synteny track** over it, with a `PAFAdapter` in place of the
  `ChainAdapter` and `assemblyNames` naming that one assembly twice

```bash
minimap2 -cx asm5 --eqx -X hap.fa.gz hap.fa.gz > hap.paf
```

## Plot maternal against paternal genome-wide

We'll set up the dotplot in the import form:

- **Add → Dotplot view** opens it with both axes reading
  `T2T-HG002 v1.2 (diploid)`, which has both haplotypes interleaved.
- Switch to **Manual** and tick **Plot only certain chromosomes**.
- Enter `*_MATERNAL` on the X axis and `*_PATERNAL` on the Y axis. Each box
  takes a comma-separated list of contig names with `*` as a wildcard, so each
  axis gets one haplotype.

<Figure caption="The dotplot import form in Manual mode, the chromosome boxes cutting each axis down to one haplotype." src="/img/hg002_haplotypes_import_form.png" />

Press **Launch**, then click the palette icon in the view's header and pick
**Strand**, which colors the collinear blocks red and the inverted ones blue.

<Video src="/media/synteny/hg002_dotplot_import.mp4" caption="Building the whole-genome dotplot from the import form and coloring it by strand." />

HG002 is male, so `chrX_MATERNAL` and `chrY_PATERNAL` have nothing to chain to
on the other haplotype, and their column and row stay empty.

Genome-wide, an inversion of a few megabases is a pixel or two of the line, so
open a second dotplot the same way with `chr8_MATERNAL` and `chr8_PATERNAL` in
the boxes, colored by strand.

<Figure caption="The Q100 chain as dotplots, collinear blocks red and inverted ones blue. Genome-wide the two haplotypes align end to end and inversions are specks on the line (top); chr8 alone shows the 3.9 Mb 8p23.1 inversion as a blue segment (bottom)." src="/img/hg002_haplotypes_wholegenome.png" />

## Open the 8p23.1 inversion in a linear synteny view

HG002 is heterozygous for the 8p23.1 inversion polymorphism
([Bosch et al. 2009](https://doi.org/10.1371/journal.pone.0008269)), so the
maternal and paternal copies of that arm run in opposite directions. A linear
synteny view lays the two copies against each other, with each haplotype's
tracks beside the ribbons.

Open **Add → Linear synteny view**. In **Quick start**, choose `hg002v1.2` for
both rows and `Maternal vs paternal (Q100 chain)` as the track. Press
**Launch**, and both panels open on the whole assembly.[^from-dotplot]

Tick **Follow** in the header. With follow on, the view places the panel below
on the sequence that aligns to the top panel through the chain, so navigate the
top panel only. Type `chr8_MATERNAL:5,250,000-14,250,000` into its search box,
and the view moves the paternal panel to the matching stretch of
`chr8_PATERNAL`. Then:

- pick **Strand** from the palette icon, matching the plot's coloring: collinear
  red, inverted blue
- turn the chain track on in each panel's track selector, where it shows as
  blocks on that panel's ruler. The inverted block is the long blue bar in both

Add the JHU Liftoff gene annotation, published beside the assembly as one GFF
per haplotype, on matching contig names:

- the files annotate v1.1
- the gene symbol is in `gene_name`, so the label points there
- the paternal panel's gene track uses the same config with `PAT` in the name
  and URL, under a different `trackId`

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "hg002_genes_mat",
  "name": "Genes (JHU Liftoff v0.6, HG002 v1.1 MAT)",
  "assemblyNames": ["hg002v1.2"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/annotation/JHULiftoff/v0.6/hg002v1.1.MAT.loff.v0.6.gff.gz"
  },
  "displayDefaults": {
    "transcripts": { "mode": "representative" },
    "labels": { "name": "jexl:feature.gene_name || feature.name || feature.id" }
  }
}
```

Set these on each gene track:

- with `transcripts.mode`, JBrowse draws one representative transcript per gene,
  the RefSeq or MANE Select one where the file tags it and the longest coding
  one otherwise, so the track is one row deep
- **Color by → Strand** colors forward genes red and reverse genes blue,
  matching the ribbons

At this zoom the labels come from a second track over the same GFF under a
separate `trackId`, whose `filter` keeps a few genes:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "hg002_gene_labels_mat",
  "name": "Gene labels (JHU Liftoff v0.6, HG002 v1.1 MAT)",
  "assemblyNames": ["hg002v1.2"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/annotation/JHULiftoff/v0.6/hg002v1.1.MAT.loff.v0.6.gff.gz"
  },
  "displayDefaults": {
    "transcripts": { "mode": "representative" },
    "labels": {
      "name": "jexl:feature.gene_name || feature.name || feature.id"
    },
    "filter": [
      "jexl:feature.gene_name == 'MFHAS1' || feature.gene_name == 'ERI1' || feature.gene_name == 'TNKS' || feature.gene_name == 'MSRA' || feature.gene_name == 'PINX1' || feature.gene_name == 'XKR6' || feature.gene_name == 'BLK' || feature.gene_name == 'GATA4'"
    ]
  }
}
```

**Advanced → Edit plot...** in a gene track's menu shows its `encoding.color` (a
color scale) and `filter` (drops records) as text and applies edits live.

<Figure caption="HG002 maternal (top) against paternal (bottom) at 8p23.1, colored by strand. The inverted block is the blue bar in each chain lane and the blue ribbon between them, and the landmark genes run MFHAS1 to GATA4 on the maternal copy and GATA4 to MFHAS1 on the paternal. The full gene lanes color each gene by its own strand, so their red and blue is gene orientation, not more inversions." src="/img/hg002_haplotypes_8p23_inversion.png" />

Turn follow off to pan the paternal panel by hand, or right-click a chain block
for **Move other panel to the matching region**, which does the follow move
once. With **Gridlines** on, in the header's settings menu, the view draws a
line through each ribbon from a point on the top row to where it maps on the
bottom.

<Figure caption="Before and after ticking Follow, maternal over paternal. Typed to the same coordinates, the paternal panel holds other sequence; Follow moves it about 150 kb left, onto the stretch the chain joins. The white wedge is a 5,975 bp stretch with no counterpart on the other haplotype." src="/img/hg002_haplotypes_follow_panel.png" />

<Video src="/media/synteny/hg002_follow_panels.mp4" caption="Follow places the paternal panel from the maternal one through the chain, so the location markers stay vertical as the top panel is dragged." />

## See also

- [](/docs/tutorials/homoeolog_synteny)
- [](/docs/tutorials/methylation)
- [](/docs/tutorials/synteny_visualization)
- [](/docs/tutorials/syri_synteny)
- [](/docs/user_guides/linear_synteny_view)
- [](/docs/user_guides/dotplot_view)

## External links

- The Q100 / T2T-HG002 assembly releases, including v1.2 and the chains between
  the haplotypes. https://github.com/marbl/HG002

## Citations

- Hansen et al. (2026).
  [A complete diploid human genome benchmark for personalized genomics](https://doi.org/10.1016/j.cell.2026.06.016)
- Bosch et al. (2009).
  [Nucleotide, cytogenetic and expression impact of the human chromosome 8p23.1 inversion polymorphism](https://doi.org/10.1371/journal.pone.0008269)

[^from-dotplot]:
    The dotplot opens the same view framed on a region. Drag a box around the
    cell where `chr8_MATERNAL` meets `chr8_PATERNAL` and pick **Zoom in**; near
    the start of the short arm the diagonal breaks into a blue block running the
    other way. A box dragged around that block offers **Linear synteny view**.
