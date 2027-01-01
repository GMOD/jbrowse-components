---
title: Graph genome view
guide_category: Views
description:
  Draw a pangenome graph as a graph, from an rGFA, a plain GFA or a gbz-base
  database, as a track of the linear genome view at any locus
---

A pangenome graph holds several genomes at once. Sequence they share is stored
once, and where they differ the graph splits into one route per version. The
graph genome view plugin draws that graph as a track of the linear genome view,
for the region on screen.

Use it to see where other genomes differ from the reference, how much sequence
they gain or lose there, and which genome to open next.

Where a gene has near-identical copies, a graph can pair the wrong ones and show
a gain or loss that isn't there. Check a gene like that against
[the assemblies aligned with `minimap2`](/docs/tutorials/pangenome_prepare_graph#assemblies-as-rows).

<Figure caption="50 kb of E. coli K12, as the reference's segments (top) and as the graph (bottom). The blue boxes mark the same stretch of K12 in both." src="/img/pangenome/rgfa_subgraph_launch.png" />

How to read the graph in the lower half:

| Mark                             | What it is                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------- |
| Rainbow bar                      | the reference genome, or **backbone**, colored by position, so red is the left of the window |
| Charcoal bar                     | sequence in another genome that the reference lacks, with its length written on it           |
| Line                             | a **link**: some genome reads straight from one end to the other                             |
| Line with no bar, such as 5.1 kb | a genome that skips that much of the reference                                               |
| Split that joins up again        | a **bubble**, one place where the genomes differ                                             |

- Each bar is a **node**, which the graph file calls a segment.
- The rainbow strip along the top is the same reference nodes at their place on
  the ruler, so a color on the strip finds its node in the drawing.
- Variants too small to see at this zoom are left out and counted in the key.
  They appear as you zoom in.

To try the plugin with no data, choose **Add → Graph genome view** and click
**Load 4-node example**, which draws a graph of one bubble.

:::info Requires the graph genome view plugin

The graph track comes from a separate plugin,
[jbrowse-plugin-graphgenomeviewer](https://github.com/GMOD/jbrowse-plugin-graphgenomeviewer),
which is in **beta** and needs JBrowse 5 (v5.0.0-rc.2 or later). JBrowse Web
leaves it out because its layout engine,
[Bandage](https://github.com/rrwick/Bandage)'s, is GPL-licensed. Install
**GraphGenomeView** from the [plugin store](/docs/user_guides/plugin_store), or
name it in a config ([configuring plugins](/docs/config_guides/plugins)):

<!-- BEGIN GENERATED GRAPH_PLUGIN_CONFIG -->

```json
{
  "plugins": [
    {
      "name": "GraphGenomeView",
      "storePlugin": "GraphGenomeView",
      "esmUrl": "https://jbrowse.org/plugins/jbrowse-plugin-graphgenomeviewer/latest/dist/jbrowse-plugin-graphgenomeviewer.esm.js"
    }
  ]
}
```

<!-- END GENERATED GRAPH_PLUGIN_CONFIG -->

:::

## Open your own graph {#quick-start}

What you can open depends on where the file says each segment sits on a
reference:

| Your file                                                     | Where positions are stored           | How to open it                                                                                            |
| ------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| **rGFA** (minigraph, the minigraph stage of Minigraph-Cactus) | `SN`/`SO`/`SR` tags on every segment | [index it](#route-1-a-graph-track-browsable-by-locus)                                                     |
| **Plain GFA** (pggb, odgi, base-level Minigraph-Cactus)       | inside the P/W path lines            | [index it](#route-1-a-graph-track-browsable-by-locus)                                                     |
| **GBZ**                                                       | in the walks                         | [make a walk file](/docs/tutorials/pangenome_prepare_graph#haplotype-walks-tabix)                         |
| A **small GFA**, or a window cut from a large graph           | as above                             | [open the file](#route-2-a-gfa-file)                                                                      |
| **Assembly graph** (SPAdes, Flye, Velvet)                     | nowhere, there is no reference       | force-directed only, with no track or locus; [Bandage](https://github.com/rrwick/Bandage) suits it better |

With no graph yet, start from
[](/docs/tutorials/pangenome_cactus#which-graph-builder).

## Route 1: a graph track, browsable by locus

[`gfa-to-tabix build`](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/subcommands.md#build)
indexes the graph once, and the track then reads the window on screen. An rGFA's
bubbles also need [`gfatools`](https://github.com/lh3/gfatools) on PATH.

```bash
# or a binary from https://github.com/GMOD/gfa-to-tabix/releases
cargo install gfa-to-tabix

# rGFA: the tags are already coordinates, so this is a projection
gfa-to-tabix build ecoli_minigraph.rgfa -o ecoli_minigraph

# plain GFA: walk the P (or W) lines to derive the same thing, with K12 as the
# backbone
gfa-to-tabix build pggb/*.smooth.final.gfa -o ecoli_pggb --reference K12
```

Then open the track, by either way:

- **In the app:** **File → Open track...**, then **Add pangenome graph track**,
  with the URL of `<prefix>.graph.bed.gz`. The files on
  [your own disk](#on-jbrowse-desktop) need JBrowse Desktop.
- **In a config:** paste the track from `<prefix>.config.json`, which the
  command also writes.

For the _E. coli_ rGFA in these figures, built by the
[pangenome tutorials](/docs/tutorials/pangenome_ecoli), that track is:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "ecoli_minigraph_segments",
  "name": "minigraph graph: rGFA segments",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "uri": "ecoli_minigraph",
    "format": 2,
    "coarse": {
      "uri": "ecoli_minigraph.fold10000",
      "format": 2,
      "foldBelowBp": 10000
    }
  },
  "displays": [
    {
      "type": "LinearGraphDisplay",
      "displayId": "ecoli_minigraph_segments-LinearGraphDisplay"
    },
    {
      "type": "LinearBasicDisplay",
      "displayId": "ecoli_minigraph_segments-LinearBasicDisplay"
    }
  ]
}
```

- **`coarse`** is a second copy of the graph with every variant under 10 kb
  folded into the reference. The track switches to it as you zoom out, so a
  whole chromosome draws. Without it, a window over 5 Mb asks you to zoom in.
- **A graph whose reference has another name**, as HPRC's `GRCh38` is `hg38` in
  JBrowse, also needs `assemblyNameToPanSN`.

[](/docs/tutorials/pangenome_prepare_graph#what-your-graph-can-produce) covers
every file `build` writes, the adapter's other keys, and walk files, which add
the haplotypes to the graph.

### How the track follows the view

- **Moving:** the track loads the window plus a window's width on each side, and
  draws again once the view leaves that stretch.
- **Best width:** a minigraph graph has nodes for structural variants only, so
  it reads best at hundreds of kb. A pggb graph has a node at every SNP, so it
  reads best at hundreds of bp.
- **Window edges:** a link draws only when both its ends are loaded, so an
  allele near the edge can show one of its two links.
- **As plain blocks:** **Track menu → Display types → Feature display** draws
  the segments as a row of blocks, and **Graph** in the same menu turns them
  back. For a whole chromosome of blocks, load `<prefix>.fold10000` as a
  separate track.

## Route 2: a GFA file

**Add → Graph genome view** opens a GFA by file or URL in a separate view and
draws the whole file, with the same layouts and its own pan and zoom. To look at
one locus of a graph too large to index, cut the window out first:

```bash
odgi extract -i graph.og -r K12#1#chr:1004500-1004900 -E -o - \
  | odgi sort -i - -o - -O | odgi view -i - -g > window.gfa
# vg equivalent, for a Minigraph-Cactus graph
vg chunk -x graph.xg -p K12#1#chr:1004500-1004900 -c 20 -O gfa > window.gfa
```

- **Reference path:** a plain GFA does not say which path is the reference. Pick
  one in the view's toolbar, under **⋮ → Graph settings... → Reference path**.
- **Coordinates** come from the path name that `odgi extract` writes, such as
  `K12#1#chr:1004500-1004961`. A path with no range in its name starts at zero.

## On JBrowse Desktop

[JBrowse Desktop](/docs/quickstart_desktop) opens either kind from your own
disk, with no server and no config file.

1. In the start screen menu, open **Global plugins...** and click **Install**
   beside GraphGenomeView under **Available plugins**. This is needed once.
2. Open a genome. For a graph track, open the graph's reference, such as K12 in
   the figures above or hg38 for HPRC. For a GFA file, any genome works.
3. For a small GFA, choose **Add → Graph genome view**, then **Choose file**.
4. For an indexed graph, choose **File → Open track...**, pick **Add pangenome
   graph track** from the dropdown at the top of the form, choose the file type,
   and pick its file:

| File type                                                    | The file to pick                                                                                                              |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| **Indexed GFA (gfa-to-tabix .segs.bed.gz or .graph.bed.gz)** | `<prefix>.graph.bed.gz`. The form reads `<prefix>.graph.json` beside it, which names the coarse tier                          |
| **Haplotype walks (.walks.gz)**                              | `<prefix>.<sample>.walks.gz`, with its `.walks.gz.idx` beside it                                                              |
| **GBZ database (.gbz.db)**                                   | the database, with the haplotype index from `gbz-haplotype-index` beside it, and optionally reads aligned to the graph as GAF |

- **Sample name in the graph** is the graph's name for the open genome where the
  two differ, `GRCh38` for an HPRC graph on hg38. Leave it blank where they
  match.
- Keep the files `gfa-to-tabix` wrote in one folder, since the track finds the
  others beside the one you pick. JBrowse Web's file picker hands over one file
  only, so there an indexed graph opens by URL.
- **Add a track from file or URL**, the general form, opens the same files, with
  no coarse tier and no sample name field.

<Video src="/media/pangenome/pggb_subgraph_launch.mp4" caption="Adding a graph track to a session with File → Open track... → Add pangenome graph track." />

Desktop autosaves the session with its file paths, so the graph reopens from the
start screen as long as the files stay where they were.

## Find a node on the reference, and the reverse {#hovering-one-panel-highlights-the-other}

Hover a node, and the tracks above highlight the stretch of reference it covers,
or the stretch it replaces if the reference lacks it. In a bubble, a dashed
outline marks the whole bubble across every track.

<Figure caption="Hovering an allele in the graph outlines its bubble's reference span across every track above. The black box on the reference strip is the part this allele replaces." src="/img/pangenome/rgfa_hover_sync.png" />

The ringed loop is 65 kb that only strain CFT073 has. The alignment track above
it has a column per K12 base, so it can show that CFT073 has a gap there but not
the 65 kb. An alignment of the two genomes shows the same insertion:

<Figure caption="The same insertion as an alignment, K12 above and CFT073 below." src="/img/pangenome/rgfa_insertion_synteny.png" />

- **From a track to the graph:** set **Show → Hover highlight → Everything**,
  and pointing at any track lights the node at that position.
- **To keep a mark:** right-click a node and choose **Highlight in
  &lt;assembly&gt;** <!-- menu-path-ok -->, which adds the stretch to the linear
  view's highlights.
- **Node details**, on the same menu or by clicking the node, lists the genomes
  that have it under `samples`. An rGFA does not store them, so there the panel
  gives `contributingAssembly`, the first genome the segment came from.

## From a node back to a genome

Right-click a node to open the genome it came from:

- **Open in &lt;strain&gt;** <!-- menu-path-ok --> opens a linear view of that
  strain at the node, with the strain's gene track. This is how to find which
  genes an insertion holds.
- **Open in &lt;reference&gt; — around this node** <!-- menu-path-ok --> moves
  the view the graph is in.

<Figure caption="Top: the menu on a node only CFT073 has. Bottom: the view it opens on CFT073, where the clb genes of the colibactin island fill the node." src="/img/pangenome/rgfa_strain_launch.png" />

The session needs that genome as an assembly. On a graph with walks, such as
HPRC's, the menu lists every haplotype that passes through the node and has one.

The HPRC page on genomes.jbrowse.org has an assembly for each haplotype. For a
graph of your own, declare them the same way, with the graph's name for the
haplotype as an alias:

```json addassembly
{
  "name": "NA20809.2",
  "aliases": ["NA20809#2"],
  "uri": "https://jbrowse.org/pangenome/hprc-grch38/NA20809.2.chrom.sizes"
}
```

To compare every strain at once:

1. Open the graph as a separate view, with **Advanced → Launch → Graph genome
   view** in the track menu.
2. In that view's menu, choose **Launch → Linear synteny view**, which opens one
   panel per strain. It needs a synteny track in the session that aligns the
   strains.

<Figure caption="Top: the graph view's Launch menu. Bottom: the synteny view it opens, one panel per strain." src="/img/pangenome/rgfa_launch_out_menu.png" />

An alignment in a
[synteny track](/docs/user_guides/linear_synteny_view#from-a-locus-you-are-already-looking-at)
offers the same jump from its right-click menu, **Open \<strain\> at the
matching region**.

## Layouts {#three-layouts}

**Layout** in the track menu, or the buttons at the top of the key, draws the
same graph another way:

| Layout                                  | What it draws                                                                                                          | Needs                     |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| **Force-directed (Reference straight)** | the reference straight and each variant as a loop off it. A track opens in this                                        | any graph                 |
| **Force-directed (Settled freely)**     | Bandage's layout, which opens out tangled repeats and can turn between windows. A graph opened as a file opens in this | any graph                 |
| **Ordered**                             | nodes in reference order, all with room, so a SNP is as easy to see as a kilobase                                      | a reference               |
| **Anchored**                            | every node at its reference position, in line with the tracks above, with a row per rank                               | a reference               |
| **Sample rows**                         | as Anchored, with a row per genome that holds that genome's differences                                                | a reference               |
| **Haplotype rows**                      | a bar per haplotype, as long as that haplotype's sequence                                                              | a reference and P/W lines |
| **Tube map**                            | a colored tube per haplotype through boxed nodes                                                                       | P/W lines                 |
| **Tube map on reference**               | the tube map at reference positions                                                                                    | a reference and P/W lines |

"A reference" is rGFA tags or a reference path, and P/W lines are the paths or
walks of a plain GFA. A layout the graph cannot draw is greyed out.

- **Lengths:** in the Force-directed, Ordered and Tube map layouts, position
  across the track is not a coordinate. Use the strip along the top, which
  **Show → Show reference strip** turns off. A triangle at either end of it
  marks reference the graph draws past the edge of the window.
- **Fit:** **Track sizing** in the track menu chooses whether the drawing fits
  the region in view or everything loaded, and whether the track grows to hold
  it. **Layout → Zoom to fit** resets a drawing you have zoomed.

<Figure caption="90 bp of the pggb graph in Sample rows, under the genes and the alignment rows for the same window." src="/img/pangenome/pggb_locus_sample_rows.png" />

- **Width:** Sample rows and Anchored draw an allele across the reference it
  replaces. An insertion replaces none, so it is a short mark where it attaches.
- **Shared nodes:** each node is drawn once, on the row of the genome that first
  contributed it (rGFA) or the first path that reaches it (plain GFA). **Node
  details** lists the others for a plain GFA.

## Bubbles, genes and walks on the drawing

### Bubbles and genes

- **Show → Show bubble halos** shades each bubble and labels it with the lengths
  of its routes and how many there are. It is off at first.
- **Click a bubble's label** to open that bubble alone, and again to close it. A
  bubble inside another opens level by level.
- **Genes** come from the session's gene track: a gold outline on each exon,
  with the gene's name. **Show → Show genes on the backbone** turns them off,
  and **Graph settings... → Gene track** picks another track.
- **Genes on a node the reference lacks** come from the genome it belongs to,
  where the session has that assembly and a gene track for it.

<Figure caption="LPA force-directed, with its bubbles shaded and labelled. Clicking a label opens its bubble." src="/img/pangenome/hprc_lpa_kiv2.png" />

### Highlight a haplotype's walk

A **walk** is one haplotype's route through the graph. A graph with walks (a
walk file, a GBZ database, or a GFA with P or W lines) draws a node thicker the
more walks pass through it, unless **Graph settings... → Node width** is
**Uniform**.

To highlight some of the walks:

- **Haplotypes** in the track menu, or **highlight haplotypes** in the key,
  picks the walks. Each takes one color, and everything else fades. One walk
  alone is shaded light to dark along its length.
- **Haplotypes → A panel per haplotype** <!-- menu-path-ok --> draws one panel
  for each.
- **Haplotypes → Color highlighted...** <!-- menu-path-ok --> colors a walk by
  progress along it, by reference position or by each pass through a repeat.

<Figure caption="The LPA kringle repeat with GRCh38, HG00097 and HG00133 highlighted. A loop in one color is sequence on that haplotype's walk alone." src="/img/pangenome/graph_kiv2_walks.png" />

With hundreds of walks loaded, a repeat tangles. To draw the figure above:

1. **Haplotypes → Chosen in Graph settings...**, then pick the walks to load
   under **Haplotypes**.
2. **highlight haplotypes** in the key, then check the same walks.
3. **Track sizing → Fit whole loaded graph to track height**
   <!-- menu-path-ok -->.

A walk file or GBZ track can also draw the haplotypes as lanes, each in its own
coordinates, with **Display types → Multi-way synteny display**
([guide](/docs/user_guides/multiway_synteny_display)). For a window too wide for
either, use a variant track over the graph's VCF.

## Color schemes and matching a linear track {#colors-that-mean-the-same-thing-in-both-panels}

**Color** in the track menu starts on **Auto**, which is Reference position
where the graph has a reference and Uniform where it has none.

- **Reference position** runs from red at the window's start to magenta at its
  end. Nodes off the reference are charcoal.
- **Depth** colors a node by how many paths pass through it, so sequence every
  genome shares stands apart from sequence few have.
- **Stable rank** is minigraph's `SR` tag: blue for the reference, then a ramp
  in the order the assemblies were added. A high rank means none of the earlier
  assemblies had the sequence. It is build order, with no biological meaning.

To give the segments' blocks the graph's colors, set the track's
`encoding.color`. This is Reference position over the 50 kb window from
4,050,000, which the first figure draws:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "ecoli_minigraph_segments",
  "name": "minigraph graph: rGFA segments",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "uri": "ecoli_minigraph",
    "format": 2,
    "coarse": {
      "uri": "ecoli_minigraph.fold10000",
      "format": 2,
      "foldBelowBp": 10000
    }
  },
  "displayDefaults": {
    "encoding": {
      "color": {
        "value": "jexl:feature.rank>0 ? 'rgb(60,65,72)' : `hsl(${min(300, max(0, ((feature.start+feature.end)/2 - 4050000) / 50000 * 300))},70%,50%)`"
      }
    }
  },
  "displays": [
    {
      "type": "LinearGraphDisplay",
      "displayId": "ecoli_minigraph_segments-LinearGraphDisplay"
    },
    {
      "type": "LinearBasicDisplay",
      "displayId": "ecoli_minigraph_segments-LinearBasicDisplay"
    }
  ]
}
```

The `rank` branch applies on a contributing assembly, the only place a segment
off the reference has coordinates. Stable rank needs no window, so one
expression serves every locus:

```jexl
jexl:feature.rank==0 ? 'rgb(52,152,219)' : 'rgb(237,137,44)'
```

## Bubble spread and graph context {#two-settings-that-decide-what-is-drawn}

**Graph settings...** in the track menu has two settings for a drawing that is
hard to read.

**Bubble spread** sets how long a node draws in a force-directed layout. An
allele of a few bases is a speck at true scale:

| Setting                            | Use it when                                                                                         |
| ---------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Proportional** (the default)     | lengths have to compare                                                                             |
| **Open bubbles**, **Wide bubbles** | small alleles need room and long nodes should stay long. The drawing grows with the number of nodes |
| **Compress lengths**               | the window holds both kilobases and single bases. Long nodes no longer look long                    |

**Hops** sets how many links past the region the track follows, 1 by default.
With **None**, an allele that leaves the reference before the window and rejoins
after it draws as two loose ends. **2 hops** suits alleles nested inside
alleles, and each hop takes more queries.

<Figure caption="The same graph cut at Hops None (left) and 1 hop (right). The blue and orange boxes mark the two ends of one detour, loose stubs on the left; the red box marks the nodes between them that the hop fetched." src="/img/pangenome/graph_context.png" links="None=pangenome/graph_context_none,1 hop=pangenome/graph_context_hop1" />

Hops does nothing on the index `gfa-to-tabix build` writes for an rGFA, which
already returns each bubble whole, and a track that reads a walk file does not
offer it.

## See also

- [](/docs/tutorials/pangenome_prepare_graph)
- [](/docs/user_guides/linear_synteny_view)
- [](/docs/user_guides/multiway_synteny_display)
- [](/docs/tutorials/pangenome_ecoli)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/pangenome_mouse)
- [](/docs/tutorials/pangenome_cactus)
- [Configuring plugins](/docs/config_guides/plugins)
