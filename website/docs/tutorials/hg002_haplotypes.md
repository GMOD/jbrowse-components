---
title: Synteny between two haplotypes of one genome (T2T-HG002)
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
diploid assembly has both, so we can lay one against the other. We use
T2T-HG002, the telomere-to-telomere assembly of a reference individual, plot the
mother's copy of the genome against the father's, and open a stretch of
chromosome 8 that is inverted between them.

<Figure caption="Chromosome 8 of HG002, maternal over paternal, colored by strand. The inverted block is blue, and its genes run in the opposite order on the two copies." src="/img/hg002_haplotypes_8p23_inversion.png" />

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

There is nothing to download, because the track configs read these files by URL.
Two haplotypes of your own go in one FASTA, as
[Load the assembly and the chain](#load-the-assembly-and-the-chain) describes.
If each is a separate FASTA with its own assembly, follow
[](/docs/tutorials/synteny_visualization) instead.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                                       | File                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The diploid assembly, both haplotypes in one FASTA (e.g. `chr1_MATERNAL`, `chr1_PATERNAL`)                       | [hg002v1.2.fasta.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/hg002v1.2.fasta.gz)                                                    |
| The Q100 project's chain between the haplotypes                                                                  | [hg002v1.2_to_other_haplotype.chain.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/changes/hg002v1.2_to_other_haplotype.chain.gz)      |
| The JHU Liftoff v0.6 gene models, maternal haplotype (the paternal file sits beside it, `PAT` in place of `MAT`) | [hg002v1.1.MAT.loff.v0.6.gff.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/annotation/JHULiftoff/v0.6/hg002v1.1.MAT.loff.v0.6.gff.gz) |

</details>

## Load the assembly and the chain

JBrowse reads the assembly and the chain from copies of the published files on
jbrowse.org, picking the adapter from the extension and finding the `.fai` and
`.gzi` beside the FASTA.

```json addassembly
{
  "name": "hg002v1.2",
  "displayName": "T2T-HG002 v1.2 (diploid)",
  "uri": "https://jbrowse.org/demos/hg002/t2t/hg002v1.2.fasta.gz"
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
    "uri": "https://jbrowse.org/demos/hg002/t2t/hg002v1.2_to_other_haplotype.chain.gz",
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
  the match of each contig to itself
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

HG002 is male, so chrX is maternal and chrY paternal. The published chain leaves
both out, the pseudoautosomal regions they share included, so their column and
row stay empty.

Genome-wide, an inversion of a few megabases is a pixel or two of the line. Open
a second dotplot the same way with `chr8_MATERNAL` and `chr8_PATERNAL` in the
boxes, colored by strand:

<Figure caption="Chromosome 8, maternal (x) against paternal (y). The blue segment is the 8p23.1 inversion." src="/img/hg002_haplotypes_chr8_dotplot.png" />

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

Add the JHU Liftoff gene annotation, one GFF per haplotype. A window this wide
holds more genes than labels fit, so `filter` keeps eight of them; leave it out
to see every gene. The paternal panel's track is the same config with `PAT` in
the name and URL, under a different `trackId`:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "hg002_gene_labels_mat",
  "name": "Gene labels (JHU Liftoff v0.6, HG002 v1.1 MAT)",
  "assemblyNames": ["hg002v1.2"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/hg002/t2t/hg002v1.1.MAT.loff.v0.6.gff.gz"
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

Pick **Color by → Strand** in each gene track's menu, which matches the genes'
colors to the ribbons. The view now holds the figure at the top of the page: the
genes run from _MFHAS1_ to _GATA4_ on the maternal copy and from _GATA4_ to
_MFHAS1_ on the paternal one.

## Keep the two haplotypes lined up as you move

While **Follow** is on, drag or zoom the maternal panel and the paternal one
stays on the sequence that aligns to it. Turn it off to pan the paternal panel
by hand, or right-click a chain block for **Move other panel to the matching
region**, which lines the panels up once. **Gridlines**, in the header's
settings menu, draws a line through each ribbon from a point on the top row to
where it maps on the bottom.

<Figure caption="Before and after ticking Follow. At the same coordinates the paternal panel holds other sequence, and Follow moves it to the stretch the chain joins." src="/img/hg002_haplotypes_follow_panel.png" />

<Video src="/media/synteny/hg002_follow_panels.mp4" caption="Dragging the maternal panel with Follow on." />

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
