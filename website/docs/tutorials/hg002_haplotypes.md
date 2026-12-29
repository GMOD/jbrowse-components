---
title: Synteny between two haplotypes of one genome (T2T-HG002)
sidebar_label: Synteny (haplotypes, T2T-HG002)
description:
  Plot a person's maternal chromosomes against the paternal ones, then open an
  inversion on chromosome 8 in a linear synteny view
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Whole-genome alignments
---

A person has two copies of each chromosome, one from each parent, and a complete
diploid assembly has both. We plot the maternal copy of T2T-HG002, a
telomere-to-telomere human assembly, against the paternal copy, and open a
stretch of chromosome 8 that is inverted between them.

<Figure caption="Chromosome 8 of HG002, maternal over paternal, colored by strand. The inverted block is blue, and its genes run in the opposite order on the two copies." src="/img/hg002_haplotypes_8p23_inversion.png" />

Both haplotypes load here as contigs of one assembly, from one FASTA. To load
yours as two assemblies, one FASTA each, follow
[](/docs/tutorials/synteny_visualization) instead.

## Prerequisites

- a JBrowse instance ([web quickstart](/docs/quickstart_web) or
  [desktop quickstart](/docs/quickstart_desktop))
- for two haplotypes of your own, [minimap2](https://github.com/lh3/minimap2),
  `bgzip` (htslib) and `samtools`

<!-- BEGIN GENERATED TUTORIAL_INSTALL minimap2,htslib,samtools -->

```bash
# Debian/Ubuntu
sudo apt install minimap2 tabix samtools
# or conda, which has every tool above
conda install -c bioconda -c conda-forge minimap2 htslib samtools
```

<!-- END GENERATED TUTORIAL_INSTALL minimap2,htslib,samtools -->

## The data

The track configs read copies of these files on jbrowse.org:

- **Assembly:** T2T-HG002 v1.2, the diploid assembly of the
  [Q100 project](https://github.com/marbl/HG002)
  ([Hansen et al. 2026](https://doi.org/10.1016/j.cell.2026.06.016))
- **Alignment:** the project's chain between the haplotypes, with one set of
  chains per direction
- **Genes:** JHU Liftoff v0.6 models, built on v1.1

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                                       | File                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The diploid assembly, both haplotypes in one FASTA (e.g. `chr1_MATERNAL`, `chr1_PATERNAL`)                       | [hg002v1.2.fasta.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/hg002v1.2.fasta.gz)                                                    |
| The Q100 project's chain between the haplotypes                                                                  | [hg002v1.2_to_other_haplotype.chain.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/changes/hg002v1.2_to_other_haplotype.chain.gz)      |
| The JHU Liftoff v0.6 gene models, maternal haplotype (the paternal file sits beside it, `PAT` in place of `MAT`) | [hg002v1.1.MAT.loff.v0.6.gff.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies/annotation/JHULiftoff/v0.6/hg002v1.1.MAT.loff.v0.6.gff.gz) |

</details>

## Load the assembly and the chain

JBrowse finds the `.fai` and `.gzi` beside the FASTA:

```json addassembly
{
  "name": "hg002v1.2",
  "displayName": "T2T-HG002 v1.2 (diploid)",
  "uri": "https://jbrowse.org/demos/hg002/t2t/hg002v1.2.fasta.gz"
}
```

The chain is a synteny track. Its query and target assemblies are both
`hg002v1.2`, since the two haplotypes are contigs of one assembly:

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

For two haplotypes of your own, put both in one FASTA. Their contig names must
tell them apart, as `_MATERNAL` and `_PATERNAL` do here:

```bash
# awk 1: like cat, but a file with no final newline can't run into the next
awk 1 maternal.fa paternal.fa | bgzip > hap.fa.gz
samtools faidx hap.fa.gz   # writes the .fai and .gzi JBrowse needs
```

Align one haplotype to the other:

```bash
# --eqx: split CIGAR matches (=) from mismatches (X)
minimap2 -cx asm5 --eqx paternal.fa maternal.fa > hap.paf
```

Load `hap.fa.gz` as the assembly. Then load `hap.paf` with a synteny track like
the one above, with a `PAFAdapter` in place of the `ChainAdapter` and your
assembly's name in place of each `hg002v1.2`.

## Plot maternal against paternal genome-wide

1. Open **Add → Dotplot view** and switch to **Manual**. Both axes read
   `T2T-HG002 v1.2 (diploid)`, which has both haplotypes interleaved.
2. Tick **Plot only certain chromosomes**.
3. Enter `*_MATERNAL` on the X axis and `*_PATERNAL` on the Y axis. Each box
   takes a comma-separated list of contig names, with `*` as a wildcard.

<Figure caption="The dotplot import form in Manual mode, the chromosome boxes cutting each axis down to one haplotype." src="/img/hg002_haplotypes_import_form.png" />

4. Click **Launch**, then pick **Strand** from the palette button in the view's
   header. Collinear blocks turn red and inverted ones blue.

<Video src="/media/synteny/hg002_dotplot_import.mp4" caption="Building the whole-genome dotplot from the import form and coloring it by strand." />

HG002 is male, so chrX is maternal and chrY paternal. The published chain leaves
both out, including the pseudoautosomal regions they share, so their column and
row stay empty.

An inversion of a few megabases is a pixel or two at this scale. Open a second
dotplot the same way with `chr8_MATERNAL` and `chr8_PATERNAL` in the boxes:

<Figure caption="Chromosome 8, maternal (x) against paternal (y). The blue segment is the 8p23.1 inversion." src="/img/hg002_haplotypes_chr8_dotplot.png" />

## Open the 8p23.1 inversion in a linear synteny view

HG002 is heterozygous for the 8p23.1 inversion polymorphism
([Bosch et al. 2009](https://doi.org/10.1371/journal.pone.0008269)), so this
stretch runs in opposite directions on the two copies. A linear synteny view
draws ribbons between them, with each haplotype's tracks alongside.

1. Open **Add → Linear synteny view**. **Quick start** offers
   `Maternal vs paternal (Q100 chain)` and puts `hg002v1.2` on both rows.
2. Click **Launch**. Both rows open on the whole assembly.[^from-dotplot]
3. Tick **Follow** in the header, which keeps the paternal row on the sequence
   that aligns to the maternal one.
4. Type `chr8_MATERNAL:5,250,000-14,250,000` into the top row's location box.
   The paternal row moves to the matching stretch of `chr8_PATERNAL`.
5. Pick **Strand** from the palette button.
6. Turn the chain track on in each row's track selector. The inversion is the
   long blue bar in both.

Then add the JHU Liftoff genes, one GFF per haplotype. A window this wide holds
more genes than labels fit, so `filter` keeps eight; leave it out to see every
gene.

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

For the paternal row, copy the config with `PAT` in the name and URL and a
different `trackId`.

Pick **Color by → Strand** in each gene track's menu to match the ribbons. The
genes run from _MFHAS1_ to _GATA4_ on the maternal copy and from _GATA4_ to
_MFHAS1_ on the paternal one, as in the figure at the top of the page.

## Keep the two haplotypes lined up as you move

To try the window in the figure below, type `chr8_MATERNAL:7,700,000-7,770,000`
into the top row's location box.

- **Follow on:** drag or zoom the maternal row, and the paternal one stays on
  the sequence that aligns to it.
- **Follow off:** each row pans by itself. To line them up once, right-click a
  chain block and pick **Move other panel to the matching region**.
- **Show → Show gridlines**, in the header's settings menu, draws lines through
  each ribbon from points on the top row to where they map on the bottom.

<Figure caption="Before and after ticking Follow. At the same coordinates the paternal row holds other sequence, and Follow moves it to the stretch the chain joins." src="/img/hg002_haplotypes_follow_panel.png" />

<Video src="/media/synteny/hg002_follow_panels.mp4" caption="Dragging the maternal row with Follow on." />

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
    The dotplot can open the same view on a region: in the chromosome 8 dotplot,
    drag a box around the blue segment and pick **Linear synteny view**.
