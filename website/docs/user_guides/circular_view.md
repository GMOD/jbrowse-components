---
title: Circular genome view
description:
  Whole-genome rings of quantitative tracks, with structural variants and
  synteny drawn as chords and ribbons across the interior
guide_category: Views
search_tags: circos
---

The circular genome view lays out a whole assembly as a ring, for Circos-style
figures. Three kinds of track draw on it:

- **Structural variants** draw as chords across the interior, each joining its
  two breakpoints, so an inter-chromosomal event is one curve.
- **Alignments between genomes** draw as [ribbons](#synteny-ribbons).
- **Any track the linear genome view draws**, such as a bigWig, a feature
  density or alignment coverage, draws as a [ring](#rings) inside the ideogram.

<Figure caption="A circular view of a structural-variant VCF, each chord joining the two breakpoints of one variant." src="/img/jbrowse-img/circular_chords.png" />

## Opening a circular genome view

- Launch **Circular view** from the **Add** menu in the main menu bar
- In the import form's **Manual** mode, select an assembly and click **Launch**.
  The ring appears with one segment per chromosome
- Add a variant track from the view's track selector; SV chords render
  automatically as a **Chord variant display**

Chords come from long-range records, `SVTYPE=BND` breakends and translocations.
The two ends of most deletions and duplications fall on the same point at this
scale, so they show no useful chord.

<Tour name="user_guides/circular_chords" caption="Draw a circle and its chords yourself, with each step pointed out in JBrowse." />

## Moving around the circle

- **Zoom** with the wheel or a trackpad pinch, which keep the ring or chromosome
  under the pointer in place, or with the buttons above the figure
- **Rotate** by dragging, with a sideways swipe, or with the buttons, which on a
  zoomed circle moves on to the next chromosome
- **Click a chromosome** or its label for a menu that shows only it, hides it,
  [picks its ribbons out](/docs/user_guides/linear_synteny_view#pick-out-a-chromosome)
  in color over grey, or opens it in a linear genome view with the circle's
  rings as tracks. **Show all chromosomes**, there and in the view menu, brings
  the hidden ones back
- **Reset view** undoes the zoom and the rotation; hidden chromosomes stay
  hidden
- **Export image...** draws a zoomed circle as the view shows it. Reset the view
  first for the whole circle

## Rings

A track whose display draws in the linear genome view draws on the circle as a
ring: open it from the view's track selector, or name it in the view's `tracks`.

- **Track menus:** each track's menu is under **Tracks** in the view menu
- **Legend:** **Show legend** in the same menu names each ring, chord and ribbon
  track beside the color or density ramp it draws in (a view's
  `legend: { show: true }` opens with it)
- **Stacking:** rings stack inward from the ideogram in the order the tracks
  were opened, each as tall as the display's height, and the chords and ribbons
  draw inside the innermost ring. Inner rings resolve a little coarser than
  outer ones
- **Axis:** a quantitative ring draws its score axis radially in the gap before
  the first chromosome, or where the ring comes on screen once a zoom has
  carried that gap off
- **Settings and hover:** every setting the display has on a linear view (a
  wiggle's plot type and color, a mark display's `marks`) applies on the ring,
  and the tooltip and feature details match the linear display's

<!-- include: products/jbrowse-web/src/tests/CircularViewRing.test.tsx#ringView -->

```ts
const ringView = {
  type: 'CircularView',
  assembly: 'volvox',
  tracks: ['volvox_microarray'],
}
```

<Figure src="/img/circular_view/coverage_ring_chords.png" caption="A cancer cell line's coverage as a ring on a log scale, its translocations as chords."/>

A multi-source quantitative track with its sources on rows gives each source a
band inside one ring. The bands share one score domain and draw no axis or row
labels:

- set that domain in the config where the bands are read against each other
- give each subtrack a `color` in the adapter, which **Show legend** then lists
  by name

<Figure src="/img/circular_view/tumor_normal_rings.png" caption="A tumour and its matched normal as two bands of one multi-source quantitative track, with the SV truth set as chords." />

- **Variant and synteny tracks** keep their chords and ribbons. A track with
  both a linear and a circular display takes the circular one unless the entry
  names the other, as
  `{ trackId, displaySnapshot: { type: 'LinearMarkDisplay' } }` does for a
  density ring over a variant track
- **Alignments tracks** draw coverage and pileup as a ring; for a coverage ring
  alone, open the track as a [mark display](/docs/config/linearmarkdisplay) with
  a `coverage` transform
- **Mirrored arcs** mirror their rings too, so a ring bin stays under its
  stretch of ideogram

### One ring over two genomes {#two-genome-ring}

A ring that covers both genomes of a two-genome circle comes from one track
naming both assemblies, and human `chr1` and mouse `chr1` have to stay apart in
its one file. Three steps do that:

- prefix every sequence name in the file with its genome, `hg38.chr1` and
  `mm39.chr1`
- add each prefixed name to that assembly's `refNameAliases` table, so JBrowse
  resolves it to the genome's `chr1`
- list both genomes in the track's `assemblyNames`

The track below counts genes per 100 kb in both genomes with
[`jbrowse make-density`](/docs/cli#jbrowse-make-density):

```json addtrack
{
  "trackId": "hg38ToMm39_gene_density",
  "name": "Genes per 100 kb",
  "uri": "https://jbrowse.org/demos/circular_synteny/hg38ToMm39.genes.gff.density.bw",
  "assemblyNames": ["hg38", "mm39"],
  "displayDefaults": {
    "mark": "rect",
    "encoding": {
      "color": {
        "scale": { "type": "linear", "range": ["#ffffff", "#d95f02"] }
      }
    },
    "height": 40
  }
}
```

[`build_circular_synteny.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_circular_synteny.sh)
does all of it for a pair of UCSC genomes, `TARGET` and `QUERY`, and
[`jbrowse make-density`](/docs/cli#jbrowse-make-density) writes a density ring's
file for one genome.

<Figure src="/img/circular_synteny/rings.png" caption="Human and mouse on one circle with a gene density ring inside the ideogram and liftOver blocks as ribbons." />

## Synteny ribbons

A `SyntenyTrack` draws each alignment as a ribbon between the spans it covers on
the two sides, so an inversion reads as a twist. An indexed alignment (PIF)
serves the whole circle quickest; [](/docs/tutorials/hg38_vertebrates_synteny)
makes one from a chain, and [](/docs/tutorials/synteny_visualization) from two
assemblies.

- **Two genomes:** a track aligning two genomes needs both on the circle, set
  with `assembly: ['hg38', 'mm39']`; each lays its chromosomes out in turn.
  `regions` matches against each genome separately, so one list of names keeps
  the unplaced contigs of both off the circle
- **Import form:** as in the dotplot, **Quick start** picks a synteny track and
  opens its two genomes, and **Manual** takes **Add a second assembly** and a
  track for the pair, with a chromosome box per genome
- **Chromosome order:** a two-genome circle opens with the second genome's
  chromosomes in the order of the first's by shared aligned bases, laid out
  mirrored, so the ribbons form a band of parallel arcs. **Re-order
  chromosomes...** in the view's menu does it again on demand, and
  `autoDiagonalize: false` on the view keeps each genome's contig order
- **Color:** ribbons open in the ideogram color of the first genome's chromosome
  they leave. **Color by** in the view's menu offers what the linear synteny
  view's palette offers: either genome's chromosome, strand, identity or another
  measurement, a column the track declares, or one color per track when several
  overlay
- **Second genome's ideogram:** each stretch is painted the color of the
  first-genome chromosome aligned to it, and grey where nothing is. Hovering a
  chromosome dims the ribbons that miss it and lists the chromosomes aligned to
  it, with the share each covers
- **Opacity**, **Identity fade** and **Filter**, which holds **Hide short
  alignments when zoomed out**, **Min length** and **Min identity**, sit beside
  it. In a session they are `encoding.color`, `encoding.opacity` and `filter`;
  the identity fade is `encoding: { opacity: { field: 'identity' } }`
- **Short alignments**, under a tenth of a pixel at both ends, are hidden while
  the rest still span about 90% of the aligned sequence, and a line in the
  corner counts them. **Show all** there, or `render: { declutter: false }`,
  draws them
- **Sub-pixel alignments**, where none are hidden, fade by the share of the
  pixel they cover once they dominate the circle, so it shows where short
  alignments pile up; `render: { antialias: false }` on the view keeps every
  ribbon at full opacity
- **Hover** a ribbon or chord to highlight and name it; **click** to open its
  details

<Figure src="/img/circular_synteny/color_by_strand.png" caption="Color by → Strand on the human and mouse circle." />

A circle of a few chromosomes shows each ribbon more clearly. The session below
has the same strand coloring on three from each genome:

```json session config=https://jbrowse.org/demos/circular_synteny/config.json
{
  "defaultSession": {
    "name": "Human and mouse by strand",
    "views": [
      {
        "type": "CircularView",
        "assembly": ["hg38", "mm39"],
        "regions": ["chr1", "chr2", "chrX"],
        "filter": [{ "field": "length", "gte": 100000 }],
        "encoding": { "color": "strand" },
        "height": 780,
        "tracks": ["hg38ToMm39_liftover"]
      }
    ]
  }
}
```

### Karyotype changes on other pairs

Each circle below opens from a separate demo config.

The human and chimpanzee circle shows the human chr2 fusion and the pericentric
inversions between the two (Yunis and Prakash 1982). It reads the hosted UCSC
liftOver chain, built by `scripts/build_circular_synteny.sh` with
`QUERY=panTro6`.

<Figure src="/img/circular_synteny/chimp_strand.png" caption="Human and chimpanzee colored by strand." />

The next two pairs start from nothing but two FASTA files.
`scripts/build_circular_synteny_fasta.sh` aligns them with minimap2 and indexes
the result with `jbrowse make-pif`. They show the rearrangements between two
_Yersinia pestis_ strains (Deng et al. 2002) and the _Brassica rapa_
triplication (Wang et al. 2011).

<Figure src="/img/circular_synteny/yersinia.png" caption="Two Yersinia pestis strains, their chromosomes and plasmids, colored by strand." />

<Figure src="/img/circular_synteny/brassica_triplication.png" caption="Arabidopsis chromosome 4 against the whole Brassica rapa genome. The B. rapa ideogram is painted only where blocks land." />

<Figure src="/img/circular_synteny/brassica_mosaic.png" caption="Both whole genomes, the B. rapa ideogram painted in the five Arabidopsis chromosomes' colors." />

Citations:

- Yunis and Prakash (1982).
  [The origin of man: a chromosomal pictorial legacy](https://doi.org/10.1126/science.7063861)
- Deng et al. (2002).
  [Genome sequence of _Yersinia pestis_ KIM](https://doi.org/10.1128/JB.184.16.4601-4611.2002)
- Wang et al. (2011).
  [The genome of the mesopolyploid crop species _Brassica rapa_](https://doi.org/10.1038/ng.919)

## Interacting with chords

- **Hover** a chord to highlight it and see the variant it represents
- **Click** a chord to open that variant's feature details
- From the feature details, use **Show both breakends** to open the event's two
  breakpoints
  [in one row or stacked](/docs/user_guides/sv_visualization#one-row-or-stacked-panels)

The circle fetches every chromosome it shows at once. A VCF whose fetch would
pass the track's
[`fetchSizeLimit`](/docs/config/chordvariantdisplay/#slot-fetchsizelimit) shows
a message instead of chords. Then either:

- show fewer chromosomes
- draw the track as a ring, from **Display types** in its menu under **Tracks**
- press **Force load**, or set `forceLoad: true` in the display's config
  (`force:true` on a `jb2export circular` track)

To triage many variants at once, use the
[SV inspector](/docs/user_guides/sv_inspector_view), which pairs this circle
with a filterable variant table.

## See also

- [](/docs/user_guides/sv_inspector_view)
- [Structural variant visualization](/docs/user_guides/sv_visualization)
- [Cancer SVs (C-GIAB) tutorial](/docs/tutorials/sv_visualization_cgiab)
- [](/docs/tutorials/hg38_vertebrates_synteny)
- [](/docs/tutorials/organelle_map)
- [ChordVariantDisplay config schema](/docs/config/chordvariantdisplay)
- [ChordSyntenyDisplay config schema](/docs/config/chordsyntenydisplay)
- [LinearMarkDisplay config schema](/docs/config/linearmarkdisplay), for a
  density or coverage ring
