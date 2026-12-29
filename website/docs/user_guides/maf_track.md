---
title: MAF track
description: Viewing multiple alignment format (MAF) data
guide_category: Track types
---

A MAF track shows a multiple sequence alignment of several species or samples
against a reference genome, one row each, with a coverage band on top.

Use it to compare a region across many genomes at once, as in the alignments
UCSC publishes, such as the human 470-way and the _C. elegans_ 26-way.

<Figure src="/img/maf_track.png" caption="The UCSC ce11 26-way alignment under the ce11 genes: the coverage band, then one row per species with its differences from the reference."/>

- **Grey** is aligned sequence that matches the reference. Each colored mark is
  a base that differs, and blank space is where that species does not align.
- **Zoomed in**, the marks become single bases with their letters, in lower case
  where the file marks a repeat, as UCSC's do.

## Open a track

Use **File → Open track...** with a tabix-indexed MAF, a BigMaf, a bgzipped MAF
or a bgzipped TAF. The [configuration guide](/docs/config_guides/maf_track)
covers converting a plain MAF, naming the species and adding a tree.

## Zooming out past the alignment

Each block of the file holds every species' sequence, so zoomed out on a deep
alignment the track stops with a "requested too much data" prompt. A track with
a summary file ([how](/docs/config_guides/maf_track#the-zoom-out-tier)) draws a
bar per species there instead:

<Figure src="/img/maf_summary_tier.png" caption="The hg38 470-way narrowed to ~30 mammals over GAPDH. At 180 kb (left) the track reads its summary file; at 200 bp (right) it draws the alignment."/>

- Each bar is an aligned region, darker for a higher score. Hover it for the
  species, the block and the score.
- The coverage and conservation bands come back as you zoom in.

The summary draws even a whole chromosome. For example,
[open chr6 of the HPRC pangenome](https://jbrowse.org/code/jb2/main/?config=test_data/hprc_maf_summary.json&session=spec-%7B%22views%22%3A%5B%7B%22type%22%3A%22LinearGenomeView%22%2C%22assembly%22%3A%22hg38%22%2C%22loc%22%3A%22chr6%22%2C%22tracks%22%3A%5B%22hprc_v2_1_mc_grch38_summary%22%5D%7D%5D%7D).

## Conservation and per-row identity

To see how conserved a region is, over all species or for each:

- **Show → Show conservation** plots, at each reference base, the fraction of
  the aligned species that match it. It needs no extra file.
- **Color by → Identity to reference** colors each row from red (divergent)
  through grey to blue (conserved). **Color scheme**, in the same menu, picks
  another ramp.
- **Plot type → Identity bar plot** draws identity as the height of each row.

Identity by color or by bar draws only zoomed out past single bases.

<Figure src="/img/maf_470way.png" caption="The hg38 470-way over GAPDH colored by identity to the reference, every species at once."/>

The rest of **Color by** and **Show**:

- **Every base**, under **Per-base coloring**, colors the matching bases too, so
  the whole alignment reads as sequence.
- **Solid color...** fills the rows in one color.
- **Show mismatches** turns the differing bases, insertion markers and deletion
  counts off.

To set these in a config:

| Setting           | Slot                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Row color         | [`encoding.color`](/docs/config/mafcolor): `identity`, `refNameRank`, or a constant `value`                                           |
| Per-base coloring | [`alignments.bases`](/docs/config/mafbases)                                                                                           |
| Mismatches        | [`alignments.mismatches`](/docs/config/mafmismatches)                                                                                 |
| Bar plot          | `encoding.y: "identity"`                                                                                                              |
| Color ramp        | `scale` under `encoding.color`: `scheme`, `reverse`, `domainMin`, `domainMid`, or for source sequence a `range` of one color per rank |

The ramp runs from 0 to 100% identity, and close relatives all sit near its blue
end. `"color": { "field": "identity", "scale": { "domainMin": 0.7 } }` spreads
it over 70 to 100%.

## Color by source sequence

**Color by → Source sequence** colors each block by the chromosome it comes from
in that species' own genome. A row that changes color along its length draws
from more than one chromosome, which can mean a translocation or rearrangement.

<Figure src="/img/maf_color_by_chromosome.png" caption="The ce11 26-way colored by source chromosome, a row switching color where its blocks come from another chromosome."/>

- The colors rank each row's chromosomes by how much they cover, so the same
  color in two rows is not the same chromosome.
- The figure has **Show → Show mismatches** off, since the marks would cover
  most of the color at this zoom.

## Inversions (strand flips)

**Show → Show inversions (strand flips)** hatches each block that aligns
inverted. A scaffold that is reversed as a whole is not marked, because the
direction is taken against most of its blocks.

## Codon (amino-acid) view

A track with a UCSC `mafFrames` file
([how](/docs/config_guides/maf_track#cds-frames)) can show how each species'
protein differs:

- **Color by → Codon changes (amino acids)**, under **Per-base coloring**,
  translates each species in the reference's reading frame and colors the codons
  that changed. It draws once you zoom in to single bases.
- **Show → Show CDS frames** draws a thin strip on each row, colored by reading
  frame, where the coding exons fall. It is off at first.
- **Conservation resolution → Per-codon (amino-acid identity)** makes the
  conservation band count amino acids.

<Figure src="/img/maf_470way_codon.png" caption="The hg38 470-way narrowed to representative mammals, with the codon layer on."/>

<!-- BEGIN GENERATED COLOR_TABLE maf -->

<!-- prettier-ignore -->
| Color | Name | Value | Description |
| --- | --- | --- | --- |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#e8930c;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#e8930c"></span> | Nonsynonymous codon | `#e8930c` | MAF codon view: the species' amino acid differs from the reference (nonsynonymous) |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#3a7bd5;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#3a7bd5"></span> | Synonymous codon | `#3a7bd5` | MAF codon view: the codon differs from the reference but the amino acid is unchanged (silent) |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#cc2222;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#cc2222"></span> | Stop gained | `#cc2222` | MAF codon view: a stop the reference codon is not |

<!-- END GENERATED COLOR_TABLE maf -->

A conserved codon, the gene's stop included, keeps the row's color. On a large
alignment, [select a subtree](#selecting-a-subtree) first so the rows are tall
enough to read.

### Genetic code

Every species is read with the reference contig's genetic code, which is the
standard one unless the assembly's
[`geneticCodes`](/docs/config_guides/assemblies#configuring-alternative-genetic-codes-translation-tables)
names another, as for a mitochondrial contig. A species with a different code is
misread.

For example, over an _S. cerevisiae_ reference, CTG in _Candida albicans_ reads
as leucine, though that yeast translates it as serine. The tooltip names a code
other than the standard one.

## Tooltips

Hover a base for the species, the base and its place in that species' own
genome, and whether the alignment continues into the next block. With the codon
layer on, the tooltip has the codon and amino acid beside the reference's.

<Figure src="/img/maf_codon_tooltip.png" caption="The codon-view tooltip, naming the substitution against the reference."/>

## From the alignment to another genome or a file

Drag across the rows, and the menu that opens has three ways out:

<Figure caption="The menu a drag across the rows raises, listing each strain the drag covers." src="/img/maf_row_menu.png" />

The same entries are in the track menu under **Advanced → Launch**, for the
window on screen.

### Getting the alignment out as FASTA

**View subsequences → All rows**, or **Selected rows** for the ones the drag
covered, opens the aligned columns, one sequence per species. Its menu has:

- **Download as FASTA** and **Copy to clipboard**
- **Show only differences**, which blanks each base that matches the reference
- **Include insertions**, **Single line format**, **Color background** and
  **Show sample names**

A drag that crosses a region boundary is cut to the region it began in. **View
subsequences (visible region)**, in the track menu, takes every region in the
window, joined in screen order and read along the reference's forward strand.

### Jumping to a species' own genome

**Open aligned genome at the matching region** lists each species the drag
covers, with its locus. Click one to open a view there.

A species is listed when it aligns in the selection and JBrowse knows its
genome: its sample has an
[`assemblyName`](/docs/config_guides/maf_track#the-samples-array), or its id is
an assembly in the session, as the strains of a
[pangenome alignment](/docs/tutorials/pangenome_ecoli#whole-genome-alignment-maf-projection)
are.

### Comparing a species against the reference

**Linear synteny view, \<ref\> vs** lists the same species, and opens the
reference over the one you pick as a
[linear synteny view](/docs/user_guides/linear_synteny_view). The ribbons come
from the MAF, so it needs no synteny file.

What you need: a [MAF track](#open-a-track), and the second species' genome in
JBrowse as an assembly.

<Video src="/media/synteny/maf_row_synteny.mp4" caption="A drag across the MAF rows, the menu listing the strains it covers, and the synteny view one entry opens." />

From the track menu, this and the jump above use the window's leftmost region.

## Row layout and the species tree

The species names are on the left, with a tree where the track's config has one.

- **Edit colors/arrangement...** opens a drawer to reorder, rename, recolor and
  hide rows. The changes stay when you close the track.
- **Species attributes**, such as a clade, are columns in the drawer where the
  config has them ([how](/docs/config_guides/maf_track#species-attributes)).
  Sort by one, color the bar beside each name by one with the drawer's **Color
  by**, or hide every species with a value from the column's ▾ menu.
- **Hidden species** also leave the coverage and conservation bands. To hide
  only the reference's row, turn off **Show → Show reference row**.
- **Order with a tree:** the tree turns so the species you put first come as
  early as it allows, with their relatives. An order that splits a clade hides
  the tree until **Reset row order**.
- **Row height:** the rows share the track's height, so drag the track taller,
  or select a subtree, for taller rows.
- **Show → Show tree**, **Show row labels** and **Show tree branch lengths**
  control the sidebar.

### Selecting a subtree

Click a node of the tree to keep only that clade, or pick **Show only this row**
from a species' ⋮ in **Edit colors/arrangement...**. **Show → Show all rows**
brings the rest back. The choice is stored in `rows.kept`.[^kept]

### Clustering rows by identity

**Clustering → Cluster rows by identity...** orders the rows by how much of the
window each aligns and matches, and draws a tree of it. It suits an alignment
with no tree of its own, such as one species' haplotypes.

- It reads the region in view, which the submenu names, and only the rows shown.
- **Reset row order** goes back to the original order and tree.

## See also

- [MAF track configuration](/docs/config_guides/maf_track)
- [A row per species, as a mark display](/docs/config_guides/mark_display_examples#a-row-per-species-over-a-maf)
  marks, off a `flatten` over each block's `alignments`
- [](/docs/user_guides/linear_synteny_view)
- [](/docs/user_guides/gene_track)
- [](/docs/user_guides/quantitative_track) - phyloP/phastCons conservation
  scores as a signal track
- [](/docs/tutorials/genomes_basics)

[^kept]:
    A focus naming no species the track has shows no rows, and a notice says so;
    where the config lists the species, by a `samples` array, a samples table or
    a Newick tree, the notice names the ones it missed.
