---
title: Multi-way synteny display
description: One lane per genome under a linear genome view
guide_category: Views
---

The multi-way synteny display stacks several genomes under a linear genome view,
one lane per genome, each drawn in that genome's own coordinates. The view's
genome is the anchor on top. The display fits each lane to the stretch the
alignment matches to the anchor's window, and ribbons join the matching
stretches or genes between lanes.

A synteny track over several genomes draws this way from its track menu:
**Display types → Multi-way synteny display**.
[Three or more genomes](/docs/config_guides/synteny_track#three-or-more-genomes)
has a config for each kind of input, from an ortholog table or alignment files
of your own.

Each lane follows the anchor through a pan or zoom, and fits to the new window
once the view comes to rest.

<Video src="/media/synteny/t2t_apes_multiway_pan.mp4" caption="Six T2T ape genomes under human chr17: the human window dragged and zoomed at trackpad speed, and each ape lane following it in its own coordinates." />

## Ribbon endpoints by source

Which two lanes a ribbon connects depends on the track's source:

| Source                                                                 | A ribbon joins                                                                                    | Worked through in                                                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Pairwise alignments against one genome (`MultiPairwiseSyntenyAdapter`) | a lane to the anchor, whichever lane sits above it                                                | [](/docs/tutorials/hg38_vertebrates_synteny), [](/docs/tutorials/genomes_synteny)                                                      |
| One PAF holding many pairs (`PAFAdapter`, indexed or not)              | a lane to the lane above it, or to the anchor where the file aligns every genome to one reference | [](/docs/tutorials/hg38_vertebrates_synteny), [](/docs/tutorials/syri_synteny)                                                         |
| An ortholog table (`MCScanBlocksAdapter`)                              | one ortholog group, down adjacent lanes                                                           | [](/docs/tutorials/mcscan_synteny_grape_peach), [](/docs/tutorials/primate_orthologs_synteny), [](/docs/tutorials/orthofinder_synteny) |
| Haplotype walks through a pangenome graph (`GfaWalksSyntenyAdapter`)   | the nodes two neighbouring haplotypes share                                                       | [](/docs/tutorials/pangenome_prepare_graph)                                                                                            |

A blue ribbon means "inverted against the anchor" on a track against one genome
and "inverted against the lane above" on a neighbour-pair track. With the
genomes stacked in tree order, the second kind reads as a walk down the tree.

Between two haplotype rows read from a walk file, a ribbon joins sequence that
sits on the same graph node, and the key says so: "Same graph node as lane
above" and "Same graph node, inverted". In a tandem repeat the graph decides
which copies share a node, so a ribbon may join a different copy than a sequence
aligner would pick, and extra copies get no ribbon; a line beside the key says
so where the window holds such copies.

## Reading a lane header

Each lane is drawn at a separate scale. The anchor's header prints the window's
span, and hovering any other lane's name gives its scale in bp per pixel beside
the ruler's:

- **Left end:** the stretch of the lane's contig from the first to the last base
  matched to the window
- **Strand chip:** `reversed vs hg38` where every piece the lane draws runs
  against the anchor, or `drawn opposite to hg38` where the lane is drawn
  against the anchor's order, which says how it is drawn and nothing of its
  sequence. A reversed lane drawn opposite reads
  `reversed vs hg38, drawn opposite`. Where names print on the gene row, a lane
  drawn opposite reads `[rev]`, and hovering it gives the rest
- **Right end:** the anchor prints its window's span. A lane that holds more
  sequence across the window than the anchor, such as one with insertions, is
  drawn at more bp per pixel to fit. A stretch of the anchor the lane lacks is
  left open as a hole, which takes room too, so a lane as long as the anchor can
  still be drawn at a smaller scale
- **Changes chip:** deletions, insertions, stretches replaced
  (`122 kb replaced by 49 kb`) and inversions of 10 kb or more against the
  anchor. An inversion whose records carry a SyRI `syri` tag is named by it:
  `INVTR` reads `inverted translocation`, `INVDP` `inverted duplication`. A gap
  reaching past the window, holding a piece of the other strand, such as an
  inversion's breakpoints, or stepping back to anchor an earlier piece holds, as
  a copy does, states nothing. Walk lanes from a graph show no changes chip
- **Ticks** fall at one interval shared by every lane
- **`also at`** names a second stretch the window aligns to, a window or more
  away from the one the lane draws

With `rows.field: 'piece'` a genome draws every piece of itself the window
places, each a row of its own under the genome's name and contig: one on another
contig, or a window or more along the same one. A lane placing alignments draws
its own sequence as a grey bar under its ribbons, and a darker box across anchor
sequence the lane lacks, as a read draws a deletion; the lane's bases either
side of it are adjacent in its genome. Where none of the lanes has sequence
placed in the window, a line under the anchor says so. A track that names its
haplotypes speaks for those alone, as in "None of this track's 8 haplotypes has
sequence placed in this window", since others in the file may have sequence
there.

The marks every lane draws alike, the ribbons' orientation, a mismatch, the grey
sequence bar and its deletion box, are keyed in one row above the anchor lane,
listing only what is drawn. In a pane too narrow for one line the row takes as
many as its entries need, and a label wider than the pane wraps within it.
Colors picked by data, such as a gene's or a ribbon field's, are keyed in the
floating legend under the anchor lane. A ribbon's swatch is drawn at the
ribbons' opacity over the band, no fainter than 0.45 so its colors stay apart; a
section genes and ribbons share is drawn at full color. Either × hides both.

A pin or a hidden lane made on a piece holds after a reload, on the piece of its
contig whose start is nearest the one it was made on.

A lane with no readable gene track (GFF3, GTF, BigBed or BED) on its assembly
outlines gene spans from the table where it has them, and its lane menu says
**No gene track for this genome**. The view's gridlines stop at the anchor, the
one lane they fit.

## Ribbons

- **Color by → Strand**, under **Ribbons** in the track menu, is the default:
  red where the two lanes a ribbon joins run the same way, blue where one is
  reversed. A lane drawn reversed has straight ribbons that are still blue.
- **Hover** a ribbon to light the same alignment or ortholog group in every lane
  it reaches; the tooltip names the two lanes it joins, each with its stretch
  and length.
- **Click** a ribbon to open its details, and empty canvas to clear the outline.
  An alignment against the anchor ends its details in a **Link to view** card,
  which opens the other genome at the matching region or launches a synteny view
  of the pair.
- **Opacity** in the track menu sets how far overlapping ribbons show through
  each other.
- **Blocks:** an MCScan `.anchors` track draws each block of gene pairs as a
  pale band behind their ribbons, from one end of the block to the other on both
  lanes. A band is colored by the block's direction, `block` or `blockSpan`.
  JBrowse draws it wherever the filter leaves one of its gene pairs, and it
  answers hover and click as a ribbon does.
- **Skipped lanes:** a ribbon joins a gene to the next lane that places it when
  the lane between places nothing, so a sparse lane mid-stack cuts no chain.

## Choosing and ordering lanes

The **Lanes** submenu in the track menu holds the stack's controls:

- **Choose lanes...** picks which genomes draw, with a filter box for long
  lists.
- **Order lanes by structure** starts from the lane most like the anchor and
  stacks each lane beside the one whose insertions and deletions against the
  anchor are most alike, so a structure several lanes share draws as one block.
  Over a gene table it compares which of the anchor's genes each lane holds. The
  order stays until you reset it.
- **Reset lane order**, there once an order is pinned, drops it, yours or the
  config's `rows.sort`, leaving `rows.order`, and **Show N hidden lanes**, under
  **Show**, brings back the lanes you hid.
- **One lane per copy** draws a lane for each contig holding a copy of the
  window, such as a polyploid's homoeologs, each read against the anchor.
- **Freeze lanes** keeps every lane where it is as you pan and zoom. While
  frozen, drag or side-scroll a lane to slide it. The lanes unfreeze once the
  view leaves the window they froze on.

Drag a lane label to move that lane. Lanes stack in the order the track lists
its genomes, except haplotypes read off a graph, which stack by structure. The
display config's `rows.sort` pins lanes to the top, and `rows.order` picks
either order for the rest
([grouping and ordering](/docs/config_guides/grouping_and_ordering#multiway-synteny)).

## Stacking the lanes down a species tree

A track whose config gives a `rows.tree` stacks its lanes down that tree and
draws it on their left, each tip level with its genome's genes. The tree turns
at its nodes to keep the anchor on top, which changes nothing it says about
descent.

<Figure caption="TNNT3 on hg38 over 26 vertebrate genomes, stacked down the NCBI taxonomy. Most ribbons run unbroken from gorilla down to manatee; from armadillo on, the lanes align only in pieces." src="/img/multiway_synteny/species_tree_tnnt3.png" />

- **Click a node** and pick **Show only subtree** to keep that clade's lanes, of
  the ones drawn, under the anchor. **Show all rows**, on any node, brings back
  the lanes drawn before, until you choose others.
- **Drag a lane label** within its clade and the tree turns with it. A drag that
  splits a clade keeps your order and hides the tree, with a note saying so;
  **Reset lane order**, in the **Lanes** submenu, brings it back. A lane the
  tree does not name stays below the ones it does.
- **Drag the tree's right edge** to widen it.
- **Show → Show tree** hides it, leaving the lanes in its order, and **Show tree
  branch lengths** places the nodes by length where the tree has them.

A lane the tree does not name stacks below the ones it does.
[Grouping and ordering](/docs/config_guides/grouping_and_ordering#lanes-down-a-tree)
has the config.

## Moving a lane to another stretch

A lane draws one stretch of one chromosome at a time, the stretch holding most
of the window. Where the window aligns somewhere else too, the lane header menu
offers it:

- **Show ⟨chromosome⟩ in this lane** moves the lane onto another chromosome the
  window aligns to.
- **Show ⟨region⟩ in this lane** moves it onto the other stretch its header
  names after `also at`.
- **Flip lane** turns the lane the other way on the same chromosome, for a lane
  whose blocks split about evenly between the two orientations.
- **Unpin ⟨chromosome⟩** undoes either **Show** item, so the display chooses
  where the lane draws again.
- **Unpin orientation on ⟨chromosome⟩** undoes a flip.

## The lane header menu

The ⋮ on a lane header, or a right-click on its name, opens the lane menu. The
**Lanes** submenu in the track menu also lists every lane by name, each with the
same items.

- **Open ⟨genome⟩ at the matching region** opens that genome in a separate
  linear genome view, with its gene track.
- **Re-anchor on ⟨genome⟩** turns the track around so that genome is the anchor.
- **Re-align lane**, offered while the lanes are frozen, fits the lane to what
  the anchor shows now and keeps it frozen there.
- **Color...** picks a color for the lane, drawn as a bar beside its name, over
  any color the data source gives it; **Clear lane color** returns to the
  source's. The display config's `rows.colors` sets these by assembly name.

<Figure caption="The lane header menu." src="/img/multiway_synteny/lane_header_menu.png" />

## Opening a stacked synteny view

These open a [linear synteny view](/docs/user_guides/linear_synteny_view) with a
row per genome:

- **Advanced → Launch → Linear synteny view (visible region)...** in the track
  menu offers a row to every genome that aligns to the window.
- **Launch → Linear synteny view...** appears once you drag-select a region on
  the scale bar. The dialog lists a row per genome, with arrows to reorder them.

<Video src="/media/synteny/multiway_launch_stack.mp4" caption="Launching a stack of grass genomes from the lane track's menu." />

<Video src="/media/synteny/restack_around_locus.mp4" caption="Drag-selecting a grape locus on the scale bar and launching a stack of peach, grape and cacao around it." />

## See also

- [](/docs/user_guides/linear_synteny_view)
- [](/docs/config_guides/synteny_track)
- [](/docs/config_guides/grouping_and_ordering)
