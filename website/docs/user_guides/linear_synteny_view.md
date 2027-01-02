---
title: Linear synteny view
description: Side-by-side alignment of two genomes
guide_category: Views
search_tags: paf chain delta inversion
---

The linear synteny view stacks two or more genomes, one above the other, and
joins the regions that align with ribbons. Each panel is a linear genome view,
so you can scroll it, zoom it and add tracks to it.

<Figure caption="Peach above grape, each ribbon colored by its peach chromosome." src="/img/linear_synteny.png" />

Use it to compare one locus closely, with each genome's genes and reads. For the
other ways to compare genomes:

- [](/docs/user_guides/dotplot_view) plots a whole genome against another, which
  is where to look for rearrangements first.
- [](/docs/user_guides/multiway_synteny_display) keeps you in one genome's
  linear view and draws the others as lanes under it.

An alignment on the opposite strand twists, so its ribbon crosses over itself.
An inversion shows as a twisted ribbon between straight ones.

## Opening a linear synteny view

**Add → Linear synteny view** opens the import form.

**Quick start** is for a synteny track you already have:

1. Pick the track. It fills in a row per genome, and a track of more than four
   genomes lists them for you to choose from.
2. **Reverse rows** flips the order.
3. Click **Launch**.

**Manual** picks the genomes first. Use it with a file of your own, or for a
stack whose rows come from more than one track:

1. Select each row's assembly.
2. Click the arrow between two rows, and give that pair its data: **Existing
   track**, or **New track** for a .paf, .delta (MUMmer), .out (MashMap),
   .chain, .anchors or .anchors.simple (MCScan), or .pif.gz file.
3. Click **Launch**.

<Video src="/media/synteny/three_strain_import.mp4" caption="Manual, a genome per row, a track per connector, Launch, then a gene track on each row." />

Two different genomes open with the second row's chromosomes re-ordered against
the first, as **Re-order chromosomes...** does. A longer stack keeps each
assembly's own order, and each row opens as a bare scale bar until you add a
track to it.

Worked examples of a longer stack start from an
[all-vs-all PAF](/docs/tutorials/synteny_visualization#stacking-the-genomes), an
[MCScan ortholog table](/docs/tutorials/mcscan_synteny_grape_peach) and a
[pangenome graph](/docs/tutorials/pangenome_ecoli).

### Query, target, and CIGAR

An alignment file names its two genomes the **query** and the **target**. Quick
start puts the query on the top row and the target on the bottom. A
[dotplot](/docs/user_guides/dotplot_view) puts the target on the horizontal axis
and the query on the vertical one.

A **CIGAR** says how the two line up base by base: `120M3I45M` is 120 matching
bases, 3 extra bases in one genome, then 45 more matches. A file with no CIGARs
draws only solid blocks.
[The alignment format glossary](/docs/config_guides/synteny_track#alignment-format-glossary)
covers which formats have one.

### From a locus you are already looking at

With a synteny track open in a linear genome view, open the stack from there:

- **A region:** drag along the scale bar and pick **Launch → Linear synteny
  view...**. The dialog lists a panel for every genome that aligns to the
  region.
- **The whole view:** **Launch → Linear synteny view (visible region)...** in
  the view's ⋮ menu.
- **One alignment:** right-click it and pick **Launch → Linear synteny view with
  \<assembly\>** <!-- menu-path-ok -->
  ([worked example](/docs/tutorials/genomes_synteny)). On a track of three or
  more genomes, **Linear synteny view, all assemblies here** opens them all.
- **The other genome alone:** on the same menu, **Open \<assembly\> at the
  matching region**, with that genome's gene track.
- **A row of a [](/docs/user_guides/maf_track):** drag across the rows and pick
  **Linear synteny view, \<ref\> vs**, then the sample. It needs no synteny
  file.

<Figure src="/img/multiway_synteny/ecoli_alignment_menu.png" caption="The Launch submenu of a right-clicked alignment, over an all-vs-all dataset." />

<Figure src="/img/multiway_synteny/ecoli_launch_dialog.png" caption="The Launch → Linear synteny view dialog after a drag over an all-vs-all dataset: one panel per strain, top to bottom, each with the locus it opens on." />

Ribbons join neighboring panels only, so use the arrows to put the genomes you
want to compare next to each other. In the dialog's options:

- **Use CIGAR to map the current visible region to the target** opens the panels
  on the part of the alignment in your window, not the whole alignment. With no
  CIGAR it reads **Clip the panels to the current visible region**, and the
  position is an estimate.
- **Horizontally flip inverted targets** turns an inverted panel to face the
  same way. Without it, that panel's coordinates run right to left.
- **Replace current view** puts the new stack where the old one was.

What you need, here and in the next video: each genome as an assembly, and one
PAF that aligns them all against each other, open as a synteny track in a linear
genome view.
[Aligning every strain in one run](/docs/tutorials/synteny_visualization#align-every-strain-in-one-run)
makes one with minimap2.

If someone else runs your JBrowse, look in the track selector first, since they
may have added such a track.

<Video src="/media/synteny/allvsall_launch_from_selection.mp4" caption="Drag-selecting one locus, reordering the panels in the Launch dialog, and launching the stack." />

A drag on any row of a stack offers the same dialog, and anchors the new stack
on that row's genome:

<Video src="/media/synteny/ecoli_roundtrip.mp4" caption="Launch over a K12 window opens a stack anchored on K12; a drag on the Sakai row re-anchors it on Sakai." />

## Navigating each panel

Each panel scrolls, zooms, searches and holds tracks of its own, and the ribbons
redraw to follow.

### Making the panels move together

**Follow** in the header keeps the other panels on whatever aligns to one anchor
panel. It suits two haplotypes, or two assemblies of the same genome.

- **Anchor:** the panel that leads, marked **Anchor** on its row. Click, pan,
  zoom or type in a panel to make it the anchor.
- **Dragging the ribbons** moves the two panels beside them together, or the
  anchor while following.
- **A warning icon** beside **Follow** means nothing aligns to the anchor's
  window, as in an insertion or a centromere, and the other panels are holding
  still. Hover it for the reason.

What you need: a linear synteny view of two genomes, from an alignment file such
as a PAF or a `.chain`. The video's is a chain between one person's two
haplotypes.

<Video src="/media/synteny/hg002_follow_panels.mp4" caption="Follow on the two haplotypes of T2T-HG002: the header's toggle lines the lower panel up with the upper one, and dragging the upper panel carries the lower one along." />

## Interacting with the ribbons

- **Hover** a ribbon for its coordinates on both genomes and, zoomed in, the
  CIGAR operation under the pointer.
- **Click** a ribbon to outline it and open its details.
- **Right-click** a ribbon for:
  - **Center view on**, which moves both panels to **This feature**. On an
    alignment drawn with gaps at its indels, **This stretch of matches** goes to
    the piece you clicked and **Whole alignment** to all of it. The block
    choices suit a rearrangement drawn as many ribbons
    ([below](#synteny-blocks))
  - **Move top panel to the matching region** or **Move bottom panel to the
    matching region**, which keep one panel still. They need a CIGAR, so a PAF
    made without `minimap2 -c`, a MashMap file or an MCScan file lacks them;
    **Follow** works on those, by estimating across the alignment
  - **Hide this feature**. **Show all hidden features**, in the header's ⋮ menu,
    brings it back

A synteny track opened as a track inside one panel offers **Move other panel to
the matching region**.

### Synteny blocks

A block is the run of alignments, in the same order on both genomes, that a
ribbon belongs to, such as a whole inversion. Under **Center view on**, **Whole
synteny block** shows all of it. **Left end of synteny block** and **Right end
of synteny block** open both panels on that breakpoint.

A message gives the number of alignments and the largest gap allowed between
them. An MCScan `.anchors` file states its own blocks, and other gene-pair files
lack these choices.

## Coloring the ribbons

The palette button in the header sets what the ribbon color means:

| Mode                                    | What it shows                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------------- |
| **Default**                             | every ribbon red                                                                  |
| **Solid color...**                      | every ribbon in one color you pick                                                |
| **Strand**                              | red for forward, blue for reverse, so inversions stand out                        |
| **Distinct color per track**            | a color per synteny track, where the view has more than one                       |
| **Query sequence**, **Target sequence** | a color per chromosome on that side                                               |
| **Reference**                           | in a stack of three or more, one color per reference chromosome, all the way down |

**Color by value** colors by a number the alignment has, greyed out where the
file lacks it:

| Value                 | Colors                                                                              | Needs                                                                     |
| --------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| **Identity**          | red for divergent, through grey, to blue for identical                              | an `=`/`X` CIGAR (`minimap2 --eqx`) or a `de` tag                         |
| **Mapping quality**   | dark to light, in four bins: 0, 1-9, 10-29 and 30+                                  | MAPQ                                                                      |
| **dN/dS**             | blue below 1 (purifying selection), pale at 1, red above (positive)                 | an [ortholog table](/docs/tutorials/homoeolog_synteny) with `dn` and `ds` |
| **Syntenic depth**    | grey for a one-to-one ortholog, orange where two genes share one, darker from three | an MCScan `.anchors` or `.blocks` file                                    |
| A column of the table | a ramp for numbers, a color per label for text, or the table's own `color` column   | `attributeColumns` in the track config                                    |

- dN/dS above 2 takes the color of 2.
- Syntenic depth is counted over the whole file, so a gene can be orange with
  its second ortholog off screen.
- To fix the order and colors of a text column's labels, list them in the view's
  `encoding.color.scale.domain`.
- **Track colors**, once a view has more than one track, pins a track's color
  under **Distinct color per track**.

### Pick out a chromosome

Two distant genomes, such as human and zebrafish, share tens of thousands of
short alignments, and a whole-genome view of them is a tangle. Pick out a
chromosome and its ribbons keep their color, over every other one in grey.

- Click a chromosome's name and choose **Pick out**, or tick several under
  **Pick out in** in the palette menu, which also lists those too narrow to show
  a name.
- A line in the corner names what is picked. **Color all** there undoes it.
- In a stack of three or more genomes, the picks are of the reference genome,
  and show on every level.

In a session, `domain` lists the chromosomes and `unknown` is the color of the
rest:

```json
{
  "encoding": {
    "color": {
      "field": "query",
      "scale": { "domain": ["chr14", "chr17"], "unknown": "#e0e0e0" }
    }
  }
}
```

## Display settings

The sliders button in the header holds how the ribbons look:

- **CIGAR indels**, where the file has them:
  - **Transparent indels**, the default, leaves an insertion or deletion as a
    gap, and shows the alignments behind it
  - **Colored indels** paints them, except where a deletion meets an insertion,
    which stays a gap
  - **Off - don't draw CIGAR indels** draws each alignment as one solid block,
    so a gap looks as though it matched
- **Curved lines** makes a whole-genome view easier to read, where straight
  ribbons cross into noise.
- **Level of detail**, for an indexed file with more than one tier, chooses
  between loading every indel and blocks only.
- **Identity fade** makes divergent ribbons fainter, in any color mode.
- **Filter** has a toggle and two sliders:
  - **Hide short alignments when zoomed out**, on by default, leaves out those
    under a tenth of a pixel wide on both genomes while the rest still span
    about 90% of the aligned sequence. A line in the corner counts them, and
    **Show all** there draws them, as `render: { declutter: false }` does in a
    session.
  - **Min length** clears short, spurious alignments. It measures each drawn
    block, and zoomed out, an indexed file splits a long alignment at its large
    indels, so a long alignment can disappear in pieces.
  - **Min identity** also hides alignments that report no identity.
- **Show** turns parts of the picture on and off:
  - **Show off-screen mates** is [below](#off-screen-mates)
  - **Show unplaced scaffolds** is [below](#unplaced-scaffolds)
  - **Show gridlines** continues the top panel's grid down through the ribbons
  - **Show search boxes** and **Show search boxes stacked** set the location
    boxes in the header

<Figure caption="Human against chimp across an RB1 intron, from a liftOver chain with RepeatMasker on both. A missing L1HS is a gap in the ribbon." src="/img/synteny_human_chimp_cigar_modes.png" />

A much smaller insertion shows the same way:

<Figure caption="A human-specific AluYb8 in PICALM, drawn as an indel in the ribbon." src="/img/synteny_te_picalm_alu.png" />

## Zoom and layout

The ⋮ menu in the header acts on every row:

- **Show whole genome** fits each row's genome to the window. It keeps a
  re-ordered row in its new order.
- **Square view - same bp per pixel** puts every row on one scale. After **Show
  whole genome**, it draws the genomes to scale, so a smaller genome is shorter.
  No row then zooms out past that scale until you pick **Show whole genome**
  again.
- **Re-order chromosomes...** sorts and flips one row's chromosomes to line up
  with the other. On three rows or more it asks which row to keep, which
  `diagonalizeAnchorRow` sets in a config.
- **Rows** includes **Add assembly row...**, **Remove row** and **Reverse row
  order**. Removing a middle row joins its neighbours where a synteny track
  connects them.

Each row has a ⋮ menu of its own. The view menu in the title bar holds each
synteny track's menu under **Tracks**, **Export image...**, **Open in circular
synteny view** and **Return to import form**.

## Off-screen mates

A ribbon needs both ends on screen. Where the other end is on a chromosome the
facing panel does not show, or has scrolled away from, JBrowse draws a mark at
the edge of the panel that has the alignment:

<Figure caption="Peach chrG7 over grape chr4. Past the ribbons, the marks along the top are peach genes that match grape chr7, and the marks along the bottom are grape genes that match peach chrG6." src="/img/synteny_offscreen_mates.png" />

- **Hover** a mark for the chromosome it points at and how much aligns there.
- **Color**: a mark is grey, or its ribbon's color where the ribbons are colored
  by a text column or by the name of the chromosome it points at.
- **Click** it to take the facing panel there. **Undo** in the notification puts
  the panel back. While following, the click makes that panel the anchor, and
  Undo reverses that too.
- **Show → Show off-screen mates** in the settings menu turns the marks off.
  Zoomed out, the scattered ones are left out.

## Unplaced scaffolds

Where an assembly's `refNameAliases` come from an
[NCBI sequence report](/docs/config/ncbisequencereportaliasadapter), JBrowse
knows which sequences are chromosomes. If those hold most of the genome, a row
opens on them alone.

**Show → Show unplaced scaffolds** in the settings menu adds the rest to every
such row, after the chromosomes: unplaced and unlocalized scaffolds, alts and
patches. The menu's **Help** says how many there are.

- A region whose only match is on a hidden scaffold draws no ribbon. An
  [off-screen mark](#off-screen-mates) shows it, though zoomed out, a scaffold
  with little aligned gets no mark until you zoom in.
- A row zoomed in to a region stays there. The box is greyed out while no such
  row shows its whole genome.
- **Show whole genome** goes back to the chromosomes alone.

## See also

- [](/docs/user_guides/dotplot_view)
- [](/docs/user_guides/multiway_synteny_display)
- [Synteny visualization tutorial](/docs/tutorials/synteny_visualization)
- [](/docs/tutorials/genomes_synteny) - hosted liftOver chains, nothing to set
  up
- [Synteny/dotplot configuration](/docs/config_guides/synteny_track)
- [](/docs/user_guides/maf_track)
