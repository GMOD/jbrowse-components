---
title: Multi-way synteny display
description: One lane per genome under a linear genome view
guide_category: Views
---

The multi-way synteny display stacks several genomes under a linear genome view,
one lane per genome, with ribbons joining the genes or stretches that match. The
view's genome is the **anchor**, on top.

Each other lane shows the part of its genome that matches the anchor's window,
in that genome's coordinates.

<Figure caption="TP53 on human chr17 with a lane per primate. Grey ribbons join matching genes, and the chip on the siamang lane says it is drawn flipped." src="/img/multiway_synteny/primate_tp53_lanes.png" />

Use it to browse one genome and see several others at the same place, with your
other tracks above. For the other ways to compare genomes:

- [](/docs/user_guides/dotplot_view) plots two whole genomes against each other.
- [](/docs/user_guides/linear_synteny_view) gives each genome a panel that holds
  its own tracks. You can
  [launch one from the lanes](#opening-a-stacked-synteny-view).

## Opening the display

Open a synteny track of several genomes, then pick **Display types → Multi-way
synteny display** in its track menu. For a track from your own ortholog table or
alignment files, see
[three or more genomes](/docs/config_guides/synteny_track#three-or-more-genomes).

As you pan or zoom, each lane follows the anchor, and refits to the new window
when the view comes to rest.

What you need: each genome as an assembly, and one file aligning the others to
the anchor. The video's is a PIF, which `jbrowse make-pif` writes from a PAF. If
someone else runs your JBrowse, look in the track selector first, since they may
have added such a track.

<Video src="/media/synteny/t2t_apes_multiway_pan.mp4" caption="Six T2T ape genomes under human chr17: the human window dragged and zoomed at trackpad speed, and each ape lane following it in its own coordinates." />

## Reading a lane header

<Figure caption="Six apes under human chr17 at the MAPT inversion. Each header has the genome and locus on the left, a chip where the lane is flipped, and the largest changes on the right." src="/img/multiway_synteny/t2t_apes_cactus_mapt.png" />

- **Name and locus:** the stretch of that genome matched to the window. Hover
  the name for the lane's scale, since each lane is drawn at a scale of its own.
- **Strand chip:**
  - `reversed vs hg38`: every match in the lane is on the other strand from the
    anchor.
  - `lane flipped`: the lane is turned around on screen, usually to keep its
    ribbons straight, so its coordinates run the other way from the anchor's. A
    lane can have both.
  - Where names print on the gene row, these shorten to `reversed` and
    `flipped`, and a lane with both reads `flipped`.
- **Changes chip:** inversions, insertions and deletions of 10 kb or more
  against the anchor. An insertion or a deletion shows only where the window
  holds all the file has of the lane and nothing there could undo it, so a track
  of whole genomes names inversions alone. Lanes read from a graph have no chip.
- **SyRI calls:** an inversion with a SyRI tag reads `inverted translocation`
  (`INVTR`) or `inverted duplication` (`INVDP`).
- **Several contigs:** where a track's lanes are haplotypes read from a graph, a
  haplotype whose chromosome is in pieces has them side by side on its row, and
  the header lists them. One that lies in a hole of another holds what that one
  skips there.
- **`also on`** names other chromosomes the window aligns to. Click it to draw a
  lane for each. **`also at`** names a second stretch of the same chromosome, a
  window or more away.

In the lanes themselves:

- A lane is blank where nothing of it is aligned to the anchor: the sequence can
  be missing, lie in a gap in the assembly, or have failed to align. Where the
  file marks a gap in the assembly, a view inside it says so:
  `gap in the assembly (100 N)`.
- In a lane with no genes, a grey bar is the lane's sequence.
- Ticks fall at one interval in every lane. The view's gridlines stop at the
  anchor, the one lane they fit.
- Genes come from the config's GFF3 track on the lane's assembly, then a GTF,
  then a BigBed or BED, whichever it lists first. With none, the lane outlines
  the table's genes where the table has them, and its menu says **No gene track
  for this genome**.
- A gene track you add in JBrowse Web is used only where the config has none. In
  JBrowse Desktop it usually joins the config, so a GFF3 you add can replace
  BigBed or BED genes. [`laneGeneTracks`](/docs/config/multiwaysyntenydisplay)
  names the track to draw.

The row above the anchor is the key to the ribbons. Colors taken from the data,
such as a gene color, have their key in a box under the anchor. Either × hides
both.

## Ribbons

- **Strand** is the color at first: red where a ribbon's two ends run the same
  way as drawn, blue where they run opposite ways, which is an inversion. A lane
  flipped to line up has red ribbons, and its header says it is flipped. **Color
  by**, under **Ribbons**, has the others.
- **Skips and additions:** in a haplotype lane read from a graph, purple
  (`Skips part of hg38`) is anchor sequence the haplotype passes over, and
  yellow (`Adds sequence`) is sequence the anchor lacks. A change stays blank
  beside an assembly gap, where the haplotype has that stretch elsewhere in the
  window, or where both have the same length there.
- **Hover** a ribbon to light the same alignment or ortholog group in every
  lane.
- **Click** a ribbon for its details, and empty space to clear the outline. An
  alignment against the anchor has a **Link to view** card there, which opens
  the other genome or a synteny view of the pair.
- **Opacity** sets how far overlapping ribbons show through each other.
- **Blocks:** a track of an MCScan `.anchors` file draws each block of gene
  pairs as a pale band behind its ribbons, colored by the block's direction.
- **Ticks on a band's edge:** a tick is something the other lane has out of
  view, such as on another chromosome. Hover it for where.
  - Ribbons colored by a category, such as SyRI's types, have ticks in the same
    colors.
  - A gene table has grey ticks, and a click moves the lane there.
  - **Show → Show off-screen mates** hides both.
- **Skipped lanes:** where a lane has no match, the ribbon goes past it to the
  next lane that has one.

### Which lanes a ribbon joins {#ribbon-endpoints-by-source}

This depends on the track's source, and changes what blue means: inverted
against the anchor, or against the lane above. Where lanes are read against the
anchor, the black line above each lane is the anchor again, and the key names
it.

| Source                                                                 | A ribbon joins                                                                                    | Worked through in                                                                                                                                                                                     |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pairwise alignments against one genome (`MultiPairwiseSyntenyAdapter`) | a lane to the anchor, whichever lane sits above it                                                | [](/docs/tutorials/hg38_vertebrates_synteny), [](/docs/tutorials/genomes_synteny)                                                                                                                     |
| One PAF holding many pairs (`PAFAdapter`, indexed or not)              | a lane to the lane above it, or to the anchor where the file aligns every genome to one reference | [](/docs/tutorials/hg38_vertebrates_synteny), [](/docs/tutorials/syri_synteny)                                                                                                                        |
| An ortholog table (`MCScanBlocksAdapter`)                              | one ortholog group, down adjacent lanes                                                           | [](/docs/tutorials/mcscan_synteny_grape_peach), [](/docs/tutorials/primate_orthologs_synteny), [](/docs/tutorials/brassica_ancestral_blocks_synteny), [](/docs/tutorials/pangenome_arabidopsis_genes) |
| Haplotype walks through a pangenome graph (`GfaWalksSyntenyAdapter`)   | the nodes two neighbouring haplotypes share                                                       | [](/docs/tutorials/pangenome_prepare_graph)                                                                                                                                                           |

In a tandem repeat, a ribbon read from haplotype walks can join a different copy
than a sequence aligner would pick, because the graph decides which copies share
a node. Extra copies get no ribbon. A line beside the key says so where the
window has such copies.

## Adding data above the genes {#strips}

Each lane can draw strips of data above its genes: GC content, repeats,
expression, coverage. Every lane's strip shares one scale, so the same height is
the same value in every genome.

<Figure caption="GC content and repeats above the genes at TP53 in human, chimp, mouse and dog. Chimp has nearly the same repeats as human, and mouse and dog have their own." src="/img/multiway_synteny/lane_strips.png" />

Open **Advanced → Edit plot...** in the track menu and click **a strip of GC
content above each lane's genes**. It needs no files, since JBrowse computes GC
from each genome's sequence.

To draw your own files, give each genome a track whose trackId has the genome's
name in it, and name them with `{assembly}`:

```json
{
  "laneTracks": [
    {
      "name": "Repeats",
      "tracks": ["{assembly}-rmsk"],
      "height": 12,
      "marks": [{ "mark": "rect", "encoding": { "color": "repClass" } }]
    },
    {
      "name": "RNA-seq",
      "tracks": ["{assembly}-rnaseq"],
      "marks": [{ "mark": "bar", "encoding": { "y": "score" } }]
    }
  ]
}
```

- **Names and ranges:** the key row lists the strips from top to bottom, each
  with the range its values draw over, and hiding the key hides the names. Hover
  a strip for its name, genome and value.
- **A blank strip** says why: no track for that genome, a genome the session
  does not have, too much data to fetch, or no feature with the field you
  plotted. Zoom in where it is too much data.
- **On a lane drawn turned around**, a stranded value such as GC skew keeps the
  sign of that genome's own forward strand, so it reads opposite to its
  neighbours.

[](/docs/config/multiwaylanetrack) has the other marks and settings.

## Choosing and ordering lanes

A track of many genomes draws only the lanes that fit, and a notice at the
bottom counts the rest. Click the notice, or **Lanes → Choose lanes...** in the
track menu, to pick others. To move a lane, drag its label.

The rest of the **Lanes** submenu:

- **Order lanes by structure** starts from the lane most like the anchor and
  puts each lane beside the one most like it in the window on screen, so a
  change several lanes share draws as one block. Over a gene table it compares
  which of the anchor's genes each lane has.
- **Reset lane order** undoes that, or your own order.
- **One lane per copy** draws a lane for each chromosome with a copy of the
  window, such as a polyploid's homoeologs, each read against the anchor.
- **Freeze lanes** holds every lane still as you pan and zoom, and lets you drag
  or side-scroll one lane to slide it. The lanes unfreeze once the view leaves
  the window they froze on.

**Show N hidden lanes**, in the **Show** submenu, brings back lanes you hid.

Lanes start in the order the track lists its genomes, except haplotypes read
from a graph, which start by structure. Those are ordered again when you move to
another locus, if another order would join more of what is on screen; dragging a
lane or **Order lanes by structure** pins them.

A config sets the order with `rows.sort` and `rows.order`
([grouping and ordering](/docs/config_guides/grouping_and_ordering#multiway-synteny)).

## Stacking the lanes down a species tree

A track whose config has a `rows.tree` stacks its lanes down that tree
([how](/docs/config_guides/grouping_and_ordering#lanes-down-a-tree)). The tree
turns at its nodes to keep the anchor on top, which changes nothing about
descent. A lane the tree does not name goes below the ones it does.

<Figure caption="TNNT3 on hg38 over 26 vertebrate genomes, stacked down the NCBI taxonomy. Most ribbons run unbroken from gorilla down to manatee; from armadillo on, the lanes align only in pieces." src="/img/multiway_synteny/species_tree_tnnt3.png" />

- **Click a node** and pick **Show only subtree** to keep that clade under the
  anchor, or **Show all rows** to bring the others back.
- **Drag a lane label** within its clade and the tree turns with it. A drag that
  splits a clade hides the tree until you pick **Reset lane order** in the
  **Lanes** submenu.
- **Drag the tree's right edge** to widen it.
- **Show → Show tree** hides it and keeps the order, and **Show tree branch
  lengths** draws it to length where the tree has lengths.

## The lane header menu

Open it with the ⋮ on a lane header or a right-click on the lane's name. The
**Lanes** submenu lists the same menu for every lane.

<Figure caption="The menu on the peach lane. Re-anchor on peach would put peach on top and line the other genomes up to it." src="/img/multiway_synteny/lane_header_menu.png" />

- **Open ⟨genome⟩ at the matching region** opens that genome in a separate
  linear genome view, with its gene track.
- **Re-anchor on ⟨genome⟩** makes that genome the anchor. A track aligned to one
  genome only does not offer it.
- **Go to** zooms to one of the changes the header names.
- **Color...** gives the lane a color, drawn as a box beside its name. **Clear
  lane color** goes back to the source's own.
- **Re-align lane**, while the lanes are frozen, fits one lane to what the
  anchor shows now.

### Moving a lane to another stretch

A lane draws the one stretch of one chromosome that holds most of the window.
Where the window aligns elsewhere too, the same menu has:

- **Show ⟨chromosome⟩ in this lane** or **Show ⟨region⟩ in this lane**, to move
  the lane there. **Unpin ⟨chromosome⟩** lets JBrowse choose again.
- **Horizontally flip lane**, for a lane split about evenly between the two
  orientations. **Unpin orientation on ⟨chromosome⟩** undoes it.

To draw every stretch at once, a row each, set `rows.field: 'piece'` in the
config.

## Opening a stacked synteny view

Either of these opens a
[linear synteny view](/docs/user_guides/linear_synteny_view) with a row per
genome:

- **Advanced → Launch → Linear synteny view (visible region)...** in the track
  menu, for the window on screen.
- **Launch → Linear synteny view...** after a drag along the scale bar, for the
  region you selected. The dialog's arrows reorder the rows.

What you need, as in the videos below:

- **The genomes**, each added to JBrowse as an assembly from its FASTA.
- **A table of matching genes**: an MCScan `.blocks` file, with a column per
  genome. The grasses' table is made
  [from OrthoFinder results](/docs/tutorials/orthofinder_synteny#producing-the-blocks-table).
- **Gene positions**: a BED file per genome, with the same gene names as the
  table.
- **Exons**, if you want them drawn: a GFF3 per genome.

Load the table and its BED files as
[one synteny track](/docs/config_guides/synteny_track#from-an-ortholog-table),
then [open the display](#opening-the-display). If someone else runs your
JBrowse, they may have added the track already, so look in the track selector
first. Whole-genome alignments (PAF or PIF)
[work too](/docs/config_guides/synteny_track#three-or-more-genomes).

<Video src="/media/synteny/multiway_launch_stack.mp4" caption="Five grasses in the multi-way display, opened as a linear synteny view from the track menu." />

<Video src="/media/synteny/restack_around_locus.mp4" caption="Drag-selecting a grape locus on the scale bar and launching a stack of peach, grape and cacao around it." />

## See also

- [](/docs/user_guides/linear_synteny_view)
- [](/docs/user_guides/dotplot_view)
- [](/docs/config_guides/synteny_track)
- [](/docs/config_guides/grouping_and_ordering)
