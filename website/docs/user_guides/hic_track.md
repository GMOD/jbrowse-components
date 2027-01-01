---
title: Hi-C track
description: Contact matrix display
guide_category: Track types
---

Hi-C measures how often pairs of genomic loci contact each other in the nucleus.
JBrowse draws it as a triangular contact matrix, brighter where contacts are
more frequent.

<Figure caption="A Hi-C contact matrix for hg19 chr8:50.4–61.3Mb with a gene track above. The diagonal runs along the top edge." src="/img/hic_track.png" />

## Loading a Hi-C track

In the "Add a track" form, paste the URL to a `.hic` file from Juicer or a
compatible pipeline, or open one from disk. A public file to try:

```text
https://jbrowse.org/genomes/hg19/intra_nofrag_30.hic
```

For a Cooler file (`.cool`, `.mcool`),
[hictk](https://github.com/paulsengroup/hictk) converts it to `.hic`, then adds
a normalization JBrowse picks by default:

```bash
hictk convert matrix.mcool matrix.hic
hictk balance scale matrix.hic --mode cis
```

Without the second command the file may hold only Cooler's own weights, and
opens on raw counts. The [Normalization](#normalization) menu lists those
weights as `ICE`; their values are tiny fractions of a contact, too small for a
log scale or for observed/expected.

HiCExplorer's `hicConvertFormat` also writes `.hic`, from version 4.0.

## Reading the contact matrix

Hover a bin for a V-shaped guide to the two positions it pairs, and a tooltip
with both loci, the distance between them on one chromosome, and the contact
score. The guide follows the cursor over empty bins too.

**Show → Show legend** adds the color scale.

<Figure caption="Show → Show legend adds the color scale, its title naming the normalization and the binsize on screen." src="/img/hic/overlay_controls.png" />

## Adjusting resolution

JBrowse picks a binsize to fit the zoom. **Resolution** in the track menu steps
**Finer** or **Coarser** through the binsizes stored in the file. A step is
relative to the automatic binsize, so the resolution still follows your zoom,
and the reset button returns to automatic.

## Adjusting the color scale

**Color scheme** in the track menu picks the ramp:

- **Juicebox**, the default, runs from transparent to red.
- **Fall** runs from white through yellow and red to black.
- **Reds** and **Blues** run from white to red and to blue.
- **Red-blue**, **Purple-orange**, **Red-grey-blue** and **Red-yellow-blue** run
  from one color through a pale or grey middle to another.
- **Viridis**, **Magma**, **Inferno** and **Cividis** are perceptually uniform,
  and cividis is the safest choice for readers with color vision deficiency.
  They run light to dark here, so a sparse long-range bin draws close to the
  background of an empty one. Set
  [`encoding.color.scale.reverse`](/docs/config/hiccolor/#slot-scalereverse) to
  `false` to turn them back.

**Color scheme → Emphasize faint contacts (95th percentile)**, on by
default, <!-- menu-path-ok --> stops the scale at the 95th percentile of the
counts, so TADs separate from the background. Off, the scale follows the
diagonal and everything below it washes out.

<Figure caption="Emphasize faint contacts off and on, each frame labeled with its setting." src="/img/hic/faint_contacts.png" links="Emphasize faint contacts off=hic/percentile_off,Emphasize faint contacts on=hic/percentile_on" />

**Color scheme → Log scale** maps counts to color through log(1 + count), which
compresses the diagonal further.

The top of the scale follows the loaded counts, so it moves as you zoom and
differs between tracks. To compare two tracks, or one region at two zooms, pin
it as
[`encoding.color.scale.domainMax`](/docs/config/hiccolor/#slot-scaledomainmax)
in [**Advanced → Edit plot...**](/docs/user_guides/edit_plot), or in each
track's config:

```json
"displayDefaults": { "encoding": { "color": { "scale": { "domainMax": 500 } } } }
```

## Normalization

Raw contact counts have coverage biases from restriction-site density,
mappability and GC content. `.hic` files come with precomputed balancing
vectors, and the track menu's **Normalization** lists the ones the file has:

| Scheme                  | What it does                                                   |
| ----------------------- | -------------------------------------------------------------- |
| **KR**                  | Knight-Ruiz balancing, the default                             |
| **SCALE**               | A faster approximation to KR, used where the file has no KR    |
| **VC**                  | Vanilla coverage: each cell divided by its row and column sums |
| **VC_SQRT**             | Vanilla coverage with the square roots of those sums           |
| **GW_KR**, **GW_SCALE** | The same balancing over the whole genome at once               |
| **NONE**                | Raw observed counts                                            |

A file can lack a scheme at the binsize on screen. The menu then ticks the one
the matrix has, and the entry you asked for names the substitute. Stepping to
another resolution usually resolves it. A chromosome whose balancing failed also
draws raw counts.

## Comparing two regions

Open a second region in the same view, and the contacts between the two fill the
space between their triangles. A translocation's partner loci draw a bright
block there. The
[Hi-C structural variants tutorial](/docs/tutorials/hic_structural_variants)
shows it for chr9 against chr22 in K562.

For every chromosome at once, choose **Show whole genome** in the ⋮ menu beside
the zoom slider. Each chromosome draws a triangle along the top edge, and each
pair the block between their triangles.

<Figure caption="GM12878 Hi-C at its coarsest binsize, hg38 chr1 to chrY in one view." src="/img/hic/whole_genome.png" />

If a block between two triangles is missing or faint:

- **Step the resolution coarser.** Files often store contacts between
  chromosomes only at coarse binsizes.
- **Check the file.** One with only intra-chromosomal contacts leaves every
  block empty.
- **Try Log scale.** A sparse file needs it to show its long-range bins, while a
  dense one comes out solid.
- **Make the track taller.** The drawing is as tall as half the view at
  whole-genome zoom, so a short track shows only a slice at the top.

## Comparing two conditions

**Compare with** opens a new track of one map over another, the view Juicebox
calls Observed/Control. Use it for two cell types, or a treatment and its
control.

It lists the other Hi-C tracks on the same assembly, and is in the track's ...
menu in the track selector, or under **Track actions** in the menu of an open
track.

- **Color:** red where this map gained contacts, blue where it lost them. Hover
  for the ratio and both counts.
- **Depth:** both maps are scaled to one library depth first. A contact that
  either map lacks still draws.
- **Normalization** and resolution come from this track. A balanced map (`KR`,
  `SCALE`) divides out copy number, so a translocation stands apart from an
  amplified region, and `NONE` shows both.
- **What the files must share:** JBrowse refuses a control whose chromosome
  lengths differ, and offers only the binsizes and normalizations both files
  have. Where the two fall back to different normalizations, both draw raw
  counts.

<Figure src="/img/hic/observed_control.png" caption="K562 over GM12878 at the BCR and ABL1 loci. The block between the two regions is K562's translocation." links="Open this view=hic/observed_control" />

For a treatment, open the menu on the treated map and pick its control.
[Rao et al. 2017](https://doi.org/10.1016/j.cell.2017.09.026) tagged RAD21, a
subunit of the cohesin ring that holds loops together, so that auxin degrades it
in HCT116 cells:

<Figure src="/img/hic/cohesin_loss.png" caption="HCT116 around MYC, untreated, after six hours of auxin, and the second over the first. The loops and domains fade once cohesin is gone, and the ratio draws them blue." links="Open this view=hic/cohesin_loss" />

## Contacts of one locus

A virtual 4C plots one row of the matrix: how often one locus, the viewpoint,
touches every other bin. It opens as an ordinary
[quantitative track](/docs/user_guides/quantitative_track), so two conditions
overlap on one axis. The
[config guide](/docs/config_guides/hic_track#contacts-of-one-locus) has the
track to paste.

<Figure src="/img/hic/myc_viewpoint.png" caption="Contacts of the MYC promoter in HCT116, untreated and after six hours of auxin, above the untreated map. The peak at 127.2 Mb is a loop to MYC, which the map draws as the dot midway between the two, and auxin flattens it." links="Open this view=hic/myc_viewpoint" />

## Fitting the triangle to the track height

The triangle is half as tall as the view is wide, so on a wide view the track
cuts off its lower part. **Layout → Fit to track height** squashes it to the
height you drag the track to.

## Overlaying loops and interactions as arcs

Loop and interaction calls, such as HiCCUPS loops and ABC enhancer–gene links,
come as [BEDPE](/docs/config_guides/file_types/) files with two endpoints per
line.

1. Add the BEDPE file from **Add a track**.
2. Pick **Display types → Custom marks display** in its track menu. Each call
   draws as an arc between its ends.
3. Add the `.hic` file as a separate track and drag the arcs above it.

<Figure src="/img/config_guides/hic_loops_arcs.png" caption="GM12878 loop calls over EBF1 as arcs. The top track draws every call, and the one below keeps the calls with the most contacts." />

The [config guide](/docs/config_guides/hic_track#loops-and-interactions-as-arcs)
has both tracks, and sets the arcs' width and color.

## Compartments and subcompartments

At tens of megabases the matrix separates into two interleaved sets of regions
that prefer to contact their own set: the A compartment, which is gene-rich and
active, and the B compartment, which is not. In the raw counts this is a faint
texture under the decay of contact with distance.

**Values → Observed/expected** divides each count by the file's expected count
at its distance, as Juicebox's Log[Observed/Expected] view does. Two regions of
one compartment draw a red block and two of opposite compartments a blue one.
Step to a coarse [resolution](#adjusting-resolution) to see them.

<Figure src="/img/hic/observed_expected.png" caption="Observed/expected over hg19 chr8, red where two regions contact more than their distance predicts." links="Open this view=hic/observed_expected" />

- The colors run from a quarter to fourfold around 1 on every track, so two
  tracks set to it share one scale. Hover a bin for the ratio, the count and the
  expected count.
- Between chromosomes the expected count is the map's average contact.
- Where the file has no expected values at the binsize on screen, the track
  draws the counts and the key says **Contacts**.
- At a fine binsize far from the diagonal, a pair of bins expects less than one
  contact. Most cells are then empty, and the few with a contact read high.

What you need for your own map: a `.hic` file with expected values, as Juicer
Tools writes.

<Tour name="user_guides/hic_observed_expected" caption="Switch the counts to observed/expected yourself, with each menu pointed out in JBrowse." />

### Compartment calls

JBrowse does not call compartments itself. ENCODE publishes two files per Hi-C
experiment, both derived from the matrix:

- **Compartment eigenvector:** a BigWig whose sign is the compartment and whose
  magnitude is how strongly a bin belongs. It loads as a
  [quantitative track](/docs/user_guides/quantitative_track), a two-color plot
  around zero.
- **Subcompartments:** a BED splitting A and B further, colored from its
  `itemRgb` column with no configuration.

For a `.hic` of your own, Juicer tools' `eigenvector` command computes the
vector one chromosome at a time, at a binsize of 250 kb or coarser. Convert it
to a BigWig and it loads the same way.

<Figure src="/img/hic/compartment_switch.png" caption="GM12878 and K562 eigenvector tracks over one window. At the EBF1 band they take opposite signs." links="Open this view=hic/compartment_switch" />

To compare compartments between samples, set the tracks up as in that figure:

- **One scale:** tick the other sample under **Share axis with** in the **Y
  axis...** panel, or give both tracks the same Min and Max.
- **One sign:** an eigenvector is equally valid negated. Check over a whole
  chromosome that the A side is the gene-rich one. In both files above, positive
  is A.
- **Subcompartment labels:** a caller's cluster numbers are arbitrary, not the
  published A1/A2/B1/B2/B3 names, so two files compare only when one pipeline
  assigned them. A class number that changes while the eigenvector does not is a
  relabelling.

## See also

- [Hi-C track configuration](/docs/config_guides/hic_track)
- [LinearHicDisplay config schema](/docs/config/linearhicdisplay)
- [](/docs/tutorials/hic_structural_variants)
- [](/docs/user_guides/sv_visualization)
- [Basic usage: opening tracks](/docs/user_guides/basic_usage#opening-tracks)
