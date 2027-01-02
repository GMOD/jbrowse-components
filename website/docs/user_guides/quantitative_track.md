---
title: Quantitative track
description: BigWig/BedGraph signal tracks, one signal or a whole cohort
guide_category: Track types
search_tags: bigwig wiggle bedgraph signal
---

BigWig and BedGraph files store genome-wide quantitative signals (read depth,
ChIP-seq enrichment, conservation scores). One track draws one signal or a whole
cohort of them.

## Rendering types

The track menu's **Plot type** submenu (backed by the display's
[`mark`](/docs/config/linearwiggledisplay/#slot-mark) and its
[`interpolate`](/docs/config/wigglemark/#slot-interpolate)) offers these styles:

- **Bar plot:** filled bars
- **Heatmap:** a row colored by value, compact for many signals at once
- **Line (step):** the tops of the bars as a stepped line
- **Line (interpolated):** midpoint to midpoint, smoother for sparse signals
- **Scatter:** individual points, for sparse data

<Figure caption="One BigWig in every plot type: Bar plot, Heatmap, Line (step), Line (interpolated) and Scatter." src="/img/bigwig_line.png" />

## Score options

### The Y axis panel

**Y axis...** in the track menu opens the axis settings in the side drawer, and
the track redraws as you change them. On an alignments track the row is
**Coverage axis...**, and on a heatmap **Score range...**.

<Figure src="/img/bigwig/y_axis_panel.png" caption="A BigWig's Y axis drawer with Max pinned and one labelled reference line. Bars past the pinned Max end in a red strip." />

- **Scale:** signed log gives tall peaks room as log does, and keeps zero and
  negative scores, which log cannot draw.
- **Min** and **Max**
  ([`encoding.y.scale.domainMin`](/docs/config/yscale/#slot-domainmin)): an
  empty field follows the data in view and shows where that end lands now.
- **Include 0** ([`encoding.y.scale.zero`](/docs/config/yscale/#slot-zero)), on
  by default, extends the axis to 0. Off, coverage between 30 and 60 draws on an
  axis from 30 to 60.
- **Clip extreme outliers**
  ([`encoding.y.scale.fenceQuantile`](/docs/config/yscale/#slot-fencequantile)),
  on by default, stops the axis short of a spike that would leave the other 99%
  of values under half of it, and marks the cut bars with a red strip. On a log
  or signed log axis it measures in log units, so it cuts only a much taller
  spike; a signed log heatmap is cut as on a linear scale.
- **Share axis with** lists the other tracks in the view. Ticked ones autoscale
  over all of their data together as you pan and zoom
  ([`encoding.y.scale.share`](/docs/config/yscale/#slot-share)), alignments
  coverage and Manhattan plots included.

Include 0 and Clip extreme outliers act on an end that follows the data, so they
leave the panel once Min and Max are both set. A track of GC content, whose axis
is always 0 to 1, has neither (GC skew has both), and a log axis has no
Include 0.

### Bin summary

Zoomed out, a BigWig is read as precomputed summary bins. The track menu's
**Resolution** sets how they are read:

- **Finer** and **Coarser** set how many bins are read per pixel.
- **Bin summary** picks what each bin draws: **Minimum**, **Maximum** or
  **Mean** ([`encoding.y.field`](/docs/config/yfieldchannel/#slot-field)). A
  narrow peak averaged over a wide bin fades out, and **Maximum** keeps it
  visible.
- **Bin summary → Show min and max** adds each bin's range
  ([`mark.extent`](/docs/config/wigglemark/#slot-extent)): a lighter bar around
  the darker one, or a translucent band behind a line. A heatmap has no range to
  draw.

In a bedGraph, or a BigWig zoomed all the way in, the values are raw and the
three statistics are one number, so these change nothing.

The
[mappability tutorial](/docs/tutorials/mappability_qc#mappability-coverage-and-read-tracks-across-the-smn1-and-smn2-region)
reads a mappability track with **Minimum**, the worst position in each bin.

### Colors

**Edit colors...** in the track menu, or **Edit colors/arrangement...** on a
track with several signals, opens a drawer. The track redraws as you change it,
and Ctrl+Z undoes a change.

- **One signal** has two colors, above and below the baseline.
- **Several signals** are listed in a table. Each has a checkbox that shows or
  hides it and a swatch that picks its color, and **Color by → Subtrack** gives
  each a palette color on overlapping plots.
- **The drawer's ⋮ menu** has **Reset to defaults** once something differs from
  the track's config, and **Edit plot...** for the rest, such as a ramp
  (`{ "field": "score", "scale": "linear", "scheme": "viridis" }`), the colors a
  heatmap fades through, or cut points with a color per band.

The
[quantitative track configuration](/docs/config_guides/quantitative_track#colors)
guide writes the same object into a config file.

## Many signals in one track

A `MultiQuantitativeTrack` combines several signals, typically BigWig files, in
one track on a shared Y axis.

<Figure caption="Twelve per-cell-type BigWigs as one multi-quantitative track over CD8A and MS4A1." src="/img/scatac/pbmc5k_marker_swap.png" />

**Plot type** lists the plot styles once per layout:

- **Multi-row**, the default, draws a row per signal, in the color its config
  gives it.
- **Overlapping** draws every signal in one plot, each in a palette color.
- **Rows by group** draws a row per group with that group's signals overlaid. It
  appears where the subtracks have a `group`, or the config names another
  attribute
  ([config](/docs/config_guides/quantitative_track/#a-row-per-group-its-subtracks-overlaid)).

<Figure caption="Plot type on a multi-quantitative track, with the plot styles under each layout." src="/img/multiwig/multi_renderer_types.png" />

One signal that is loud throughout can stretch the shared axis until the others
flatten, and **Clip extreme outliers** stops only at spikes. Hide that signal in
**Edit colors/arrangement...**, or set a Max or pick **Signed log** in **Y
axis...**.

### Adding a multi-quantitative track

- **From files:** in the "Add a track" form pick **Add multi-row track** from
  the dropdown at the top, then paste one BigWig URL per line or drop files from
  your machine.
- **From tracks you have:** in the track selector, choose **Add to selection**
  in the ... menu of each track or category, then **Create multi-row track...**
  in the cart menu.
- **Config:** see
  [quantitative track configuration](/docs/config_guides/quantitative_track#many-signals-in-one-track),
  and the [single-cell pseudobulk tutorial](/docs/tutorials/scrna_pseudobulk)
  for a track of per-cell-type BigWigs.

<Figure caption="The Add a track form's dropdown, with the multi-row form below." src="/img/multiwig/addtrack.png" />
<Figure caption="The track selector's ... menu adds tracks to the selection, and the cart menu combines them." src="/img/multiwig/trackselector.png" />

### Loading bedMethyl as a multi-quantitative track

[modkit](https://github.com/nanoporetech/modkit) pileup writes a
[bedMethyl](https://www.encodeproject.org/data-standards/wgbs/) file, a BED with
the methylation fraction at one CpG for one modification type (e.g. 5mC or 5hmC)
per row. It loads as one track with a subtrack per modification type:

- [The file and its adapter config](/docs/config_guides/quantitative_track#loading-bedmethyl-as-a-multi-quantitative-track)
- [A worked run](/docs/tutorials/methylation#tally-the-calls-into-a-bedmethyl-track-with-modkit)
  in the methylation tutorial
- [The same calls per read](/docs/user_guides/alignments_track#modifications-and-methylation)
  on the alignments track

### Clustering rows by score

**Clustering → Cluster rows by score...** in the track menu reorders rows by
signal similarity over the visible region. A sample with patchy coverage
clusters by the values it has. Under a log or signed log axis, values are
compared as the axis draws them.

See [](/docs/user_guides/clustering) for the dendrogram, and how to share a
result in a session URL. The
[population CNV tutorial](/docs/tutorials/population_cnv#a-deletion-with-two-alleles-on-chr3-sorted-by-clustering)
clusters a copy-number panel.

<Figure caption="The Cluster rows by score dialog (top), and the rows reordered by signal similarity (bottom)." src="/img/multiwig/cluster_dialog.png" />

### Sorting rows by score at one position

Right-click a row at the column you want to rank on and choose **Sort rows by
score here**. The rows reorder by their score at that base, highest at the top.

- **Reset row order**, in the same right-click menu and the track menu, undoes a
  sort, a clustering run or a hand-arranged order.
- **A starting order:** the
  [`rows`](/docs/config/linearwiggledisplay/#slot-rows) slot's `sort` lists the
  sources that lead; the rest keep the adapter's order, and the reset returns to
  that order.
- **In a session:** [`sortRowsBy`](/docs/models/linearwiggledisplay) stores the
  sort, and
  [`clusterRegion`](/docs/user_guides/clustering#running-a-clustering-from-a-session)
  a clustering run.

## Viewing whole-genome coverage for CNV profiling

For a chromosome-scale view of copy-number changes:

1. Open the BigWig track.
2. Choose **Show whole genome** in the ⋮ menu beside the zoom slider.
3. Leave **Clip extreme outliers** ticked in the **Y axis...** panel, so the
   repeat spikes stay off the axis.
4. Open **Resolution** in the track menu and press **Coarser** or **Finer**
   until the steps in the profile stand clear of the noise.
5. Drag the bottom edge of the track down to make it taller.

<Figure caption="A whole-genome coverage BigWig, each chromosome a region." src="/img/bigwig/whole_genome_coverage.png" />

For tumor vs normal on one Y axis, put both signals in one track; for a whole
cohort, see the
[TCGA cohort copy number tutorial](/docs/tutorials/tcga_cohort_cnv).

Coverage is also shaped by GC content, mappability, repeats and PCR bias, so not
every dip or spike is a copy-number change.

## See also

- [](/docs/tutorials/genomes_basics), a worked example on a hosted BigWig, from
  finding the track to reading it against the gene model
- [Methylation tutorial](/docs/tutorials/methylation)
- [](/docs/tutorials/scrna_pseudobulk)
- [](/docs/user_guides/gwas_track)
- [SV visualization: working with large SVs](/docs/user_guides/sv_visualization#working-with-large-svs)
- [Quantitative track configuration](/docs/config_guides/quantitative_track)
- [LinearWiggleDisplay config schema](/docs/config/linearwiggledisplay)
