---
title: Dotplot view
description: Whole-genome synteny dotplot
guide_category: Views
---

The dotplot view plots one genome against another, with a line wherever the two
align. Use it first, to see which chromosomes correspond and where the genomes
are rearranged.

<Figure caption="Two yeast assemblies, S288C on x against YJM1447 on y." src="/img/gallery/yeast_dotplot.png" />

- **Rising line:** the two genomes have the same sequence in the same order.
- **Falling line:** an inversion.
- **Line away from the diagonal:** sequence that moved, or a second copy.

For the other ways to compare genomes:

- [](/docs/user_guides/linear_synteny_view) shows one locus closely, with each
  genome's genes. You can
  [open one from a plot](#opening-a-synteny-view-from-a-dotplot-view).
- [](/docs/user_guides/multiway_synteny_display) draws several genomes as lanes
  under a linear genome view.

A dotplot can also plot a read against the reference
([how](/docs/user_guides/alignments_track#one-read-against-the-reference)).

## Opening a dotplot view

**Add → Dotplot view** opens the import form, which works as
[the linear synteny view's](/docs/user_guides/linear_synteny_view#opening-a-linear-synteny-view)
does, with an axis in place of each row:

- **Quick start** plots a synteny track's first two assemblies, with the
  [query](/docs/user_guides/linear_synteny_view#query-target-and-cigar) on the
  vertical axis and the target on the horizontal one. For another pair, use
  **Manual**.
- **Swap axes** transposes the plot.

<Figure caption="Launching a dotplot from the Add menu (top), and the import form's Manual mode (bottom)." src="/img/dotplot_add.png" />

Two different genomes open with the vertical axis's chromosomes re-ordered so
the alignments fall along the diagonal. After you change the regions shown, sort
them again with **Re-order chromosomes...** in the header's ⋮ menu, then
**Start**.

What you need: a dotplot of two genomes, from any
[synteny file](/docs/config_guides/synteny_track). The video's is an MCScan
`.anchors` file with a BED of gene positions per genome.

<Video src="/media/synteny/dotplot_reorder.mp4" caption="Dotplot axes in index order, then re-sorted from the header's ⋮ menu." />

## Navigation and interaction

- **Zoom** with the mouse wheel or the header's buttons. Both axes zoom
  together.
- **Drag** to draw a box, then pick **Zoom in**, **Linear synteny view** or
  **Highlight region**.
- **Pan** by holding `Ctrl`/`Cmd` while you drag. The pointer button in the
  header swaps the two, so a plain drag pans and `Ctrl`/`Cmd` draws the box.
- **Show whole genome** in the ⋮ menu zooms back out.
- **Lock aspect ratio (same bp/px)** in the settings menu keeps both axes at one
  scale as you zoom.

## Opening a synteny view from a dotplot view

Draw a box around a region and choose **Linear synteny view**. It opens on that
region, with a row per genome.

<Figure caption="Top: a drag selection on the dotplot and its menu. Bottom: the linear synteny view it opens." src="/img/synteny_from_dotplot_view.png" />

## Cutting clutter on a busy plot

Divergent genomes align in many short fragments, which draw as specks:

<Figure caption="Grape (y) against peach (x) with no minimum length. The longer runs are the syntenic blocks." src="/img/dotplot.png" />

- **Filter → Min length** in the settings menu (the sliders button) hides
  alignments shorter than its value. Raise it slowly, since the blocks are made
  of short alignments too in a pair this divergent.
- **Filter → Min identity** hides the less similar ones.
- Where a plot still reads as specks, zoom to a smaller window.

## Colors and other settings

The palette button's menu sets what the color means:

- **X-axis sequence** and **Y-axis sequence** give each chromosome on that axis
  a color, and **Strand** separates forward from inverted.
- **Color by value** has identity, mapping quality, dN/dS, syntenic depth and
  the table's own columns. They read as
  [the linear synteny view's](/docs/user_guides/linear_synteny_view#coloring-the-ribbons)
  do. [](/docs/tutorials/odp_linkage_groups_synteny) colors by a text column.
- **Distinct color per track** and **Track colors** appear once the plot has
  more than one track.

In the settings menu:

- **Opacity**, **Line width** and **Identity fade**, which makes divergent
  alignments fainter, change how each one draws.
- **CIGAR indels** draws the insertions and deletions inside an alignment. A
  deletion that meets an insertion aligns nothing on either axis, so it is left
  as a gap.
- **Show → Show gridlines** extends the axis ticks across the plot. The row
  reads **none at this zoom** where neither axis has room for ticks.
- **Level of detail** sets how much of an indexed file is loaded.

## A genome against itself

Aligning a sequence to itself shows the repeats inside it. A tandem array draws
as a filled wedge on the diagonal, and an inverted repeat as a line crossing it.

<Figure caption="T2T-CHM13 chrY against itself at a 25 kb minimum length, with the TSPY array and the P1 to P5 palindromes boxed." src="/img/dotplot_self_chry.png" />

Zoomed to the boxed 4.8 Mb, each palindrome is a separate crossing. A box around
one opens it in a [linear synteny view](/docs/user_guides/linear_synteny_view),
where the arms draw as one reverse-strand ribbon over the match of the sequence
to itself:

<Figure caption="Top: the boxed span replotted at a 100 kb minimum length. Bottom: one crossing in a linear synteny view, colored by strand." src="/img/synteny_self_chry_palindromes.png" />

Open one structure at a time. Over the whole 4.8 Mb the ribbons stack into a
solid block. The boxes' coordinates come from the T2T-CHM13 Y chromosome paper
([Rhie et al. 2023](https://www.nature.com/articles/s41586-023-06457-y)).

To make a plot like this from your own sequence:

```bash
minimap2 -x asm20 -P chrY.fa chrY.fa > chrY_self.paf
jbrowse make-pif chrY_self.paf --csi
```

- **`-P` is required.** Without it minimap2 returns the diagonal and little
  else. With it every dispersed repeat is kept too, so set **Filter → Min
  length** afterwards.
- **Name the assembly twice**, in the track and again in its `adapter`:
  `"assemblyNames": ["chrY", "chrY"]`. With the names on the track alone, the
  plot loses its diagonal.

## See also

- [](/docs/user_guides/linear_synteny_view)
- [](/docs/user_guides/multiway_synteny_display)
- [Synteny visualization tutorial](/docs/tutorials/synteny_visualization)
- [](/docs/tutorials/genomes_synteny)
- [Synteny/dotplot configuration](/docs/config_guides/synteny_track)
- [DotplotDisplay config schema](/docs/config/dotplotdisplay)
