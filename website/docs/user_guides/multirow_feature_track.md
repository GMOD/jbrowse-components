---
title: Multi-row feature track
description:
  Paint one labeled row per sample from a single interval file, with clustering
  and per-row coloring
guide_category: Track types
---

The multi-row display draws one interval file as a stack of labelled rows, one
per value of a column, such as a row per cell type, tumor, haplotype or strain.
The whole cohort is a single track.

<Figure src="/img/chromhmm.png" caption="Roadmap 15-state ChromHMM as a multi-row track, 127 epigenomes in tissue order, each row tinted by its tissue group." />

Choose **Display types → Multi-row display** in the track menu of any BED,
bigBed, GFF3 or GTF track.

## Turning a feature track into rows

A new track gets a row per feature `type`, such as `gene`, `mRNA` and
`pseudogene` in a GFF3. A file with no `type` column opens as one row and asks
which column to use. RepeatMasker is one, and these steps give each repeat class
a row:

- open [hg38 on genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/hg38/),
  turn on **RepeatMasker** and go to `chr17:45,700,000-45,750,000`
- choose **Display types → Multi-row display** in the track menu
- in the dialog that opens, pick `repClass`; the list says how many rows each
  column would make

<Figure src="/img/multirow/rows_field_picker.png" caption="A RepeatMasker track in one row (top), and the same window split into one row per repClass (bottom)." links="One row=multirow/one_row,One row per repClass=multirow/display_types_rows" />

<Video src="/media/repeats/painting_display_switch.mp4" caption="A RepeatMasker track switched from one packed row to a labelled row per class." />

To change the column later, use **One row per** in the track menu. The **One row
per...** chip is a shortcut to the same dialog, shown while the track is split
on a column no feature in view carries, so it comes and goes with the window and
the track menu is always the way in. JBrowse keeps the order, labels and colors
you gave the rows of each column, for when you switch back.

To fix the column in config, set
[`rows`](/docs/config/linearmultirowfeaturedisplay/#slot-rows) in the track
config. `rows.sort` lists the values that come first, and `rows.colors` gives a
value its color:

```json addtrack loc=chr17:45,700,000-45,750,000
{
  "type": "FeatureTrack",
  "trackId": "rmsk_hg38_rows",
  "name": "RepeatMasker by class",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/ucsc/hg38/rmsk.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": {
        "field": "repClass",
        "sort": [
          "SINE",
          "LINE",
          "LTR",
          "DNA",
          "Simple_repeat",
          "Low_complexity"
        ],
        "axis": { "grid": true },
        "colors": {
          "SINE": "#e41a1c",
          "LINE": "#377eb8",
          "LTR": "#4daf4a",
          "DNA": "#984ea3",
          "Simple_repeat": "#ff7f00",
          "Low_complexity": "#a65628"
        }
      }
    }
  ]
}
```

- `"rows": "repClass"` is short for `"rows": { "field": "repClass" }`, and
  `"rows": ""` keeps everything in one row.
- The rows follow the features in the window, so a class with nothing in view
  has no row there.
- Hovering a feature shows its `name`, or its ID without one. Set
  [`tooltip`](/docs/config/multirowtooltip/#slot-field) to another field to show
  that, such as `"_mouseOver"` for the hover text of a UCSC track.
- **Advanced → Edit plot...** has examples that draw exons joined by a line, and
  protein domains over exons ([](/docs/tutorials/protein_domains)).

### Partitioning with a jexl expression {#when-the-category-is-not-a-column}

Sometimes the category is part of another column. UCSC's `bigRmskBed` files put
the repeat class at the end of the name, as in `L1HS#LINE/L1`. A
[jexl](/docs/config_guides/jexl) expression in `rows` can take it out:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "genark_rmsk",
  "name": "RepeatMasker by class",
  "uri": "https://genome-browser.s3.amazonaws.com/hubs/GCF/019/238/085/GCF_019238085.1/bbi/GCF_019238085.1_USGS_WTPT01.rmsk.bb",
  "assemblyNames": ["GCF_019238085.1"],
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": "jexl:split(split(feature.name,'#')[1],'/')[0]"
    }
  ]
}
```

The final `[0]` takes the class. Use `[1]` for the family.

Write the multi-row display under `displays`, as here. Settings under
`displayDefaults` would also reach the track's default display.

## Preparing the file

Put the intervals of every sample in one file, with a column naming the sample.
A BED needs a header line starting with `#` to name its columns. Sort, bgzip and
tabix it as usual:

```text
#chrom  chromStart  chromEnd  name               score  strand  thickStart  thickEnd  itemRgb      cellType
chr1    10000       10600     15_Repetitive/CNV  0      .       10000       10600     245,245,245  GM12878
chr1    10000       10600     15_Repetitive/CNV  0      .       10000       10600     245,245,245  K562
```

`rows` takes the name of any of these columns, of a GFF3 or GTF attribute, or of
a bigBed's extra field.

### Converting RepeatMasker's `.out`

RepeatMasker's `.out` file writes class and family in one field, `LINE/L1`.
These commands split it into UCSC's columns, so the first config above works on
your own genome's repeats:

<!-- from: scripts/build_repeatmasker_classes.sh -->

```bash
# the header names the columns, so `rows: "repClass"` can name a column
# outside the BED spec
{
  printf '#genoName\tgenoStart\tgenoEnd\tname\tstrand\trepFamily\trepClass\tswScore\tmilliDiv\n'
  awk 'BEGIN { OFS = "\t" }
    # a data row is the one starting with a bare integer, its SW score
    $1 ~ /^[0-9]+$/ {
      # "LINE/L1" splits; "Simple_repeat" does not, and UCSC repeats the class
      # as the family for exactly those rows. Positions are 1-based inclusive
      # and the strand column spells minus "C".
      n = split($11, cf, "/")
      print $5, $6 - 1, $7, $10, ($9 == "C") ? "-" : "+", (n > 1) ? cf[2] : cf[1], cf[1], $1, int($2 * 10 + 0.5)
    }' repeats.out
} > rmsk.bed

# `sort-bed` is `sort -k1,1 -k2,2n` under LC_ALL=C, header kept on top
jbrowse sort-bed rmsk.bed | bgzip > rmsk.bed.gz
tabix -f -C -p bed rmsk.bed.gz
```

[`build_repeatmasker_classes.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_repeatmasker_classes.sh)
runs these commands on a `genome.fa` and its `repeats.out`, and writes a JBrowse
with the track set to one row per class.

## Coloring the blocks

**Color by** in the track menu colors the blocks by strand, by a field of the
file, or in one color. A block takes the first color it finds here:

- [`encoding.color`](/docs/config/markdisplayencoding/#slot-color), which
  **Color by** writes: one color, or a field and a scale, with a key.
- The color of its row, from [`rows.colors`](/docs/config/markrows/#slot-colors)
  for one row by name, or [`rows.color`](/docs/config/markrows/#slot-color) for
  rows by group. Use it for one color per population or treatment.
- The feature's own color in the file, a BED's `itemRgb` or a bigBed's
  `reserved`. A `0` or `0,0,0` there means no color.
- The default feature color.

Colors from the file have no key until the config names them, with
`encoding.color.scale.type` set to `"identity"`, the colors in `scale.domain`
and their names in `scale.names` ([](/docs/tutorials/chromhmm) has one). `0,0,0`
then draws black.

For a number, such as the copy number of a segment, a `threshold` scale gives
each interval a color, and `scale.names` names it in the key:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "tcga_brca_cnv",
  "name": "TCGA-BRCA copy number",
  "uri": "https://jbrowse.org/demos/tcga/tcga_brca_cnv.bed.gz",
  "csi": true,
  "assemblyNames": ["hg38"],
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": "sample",
      "encoding": {
        "color": {
          "field": "segmean",
          "scale": {
            "type": "threshold",
            "domain": [-1, -0.3, 0.3, 1],
            "range": ["#2166ac", "#92c5de", "#f7f7f7", "#f4a582", "#b2182b"],
            "names": [
              "Deep loss (log2 < -1)",
              "Loss",
              "Balanced",
              "Gain",
              "Amplification (log2 > 1)"
            ]
          },
          "legend": { "title": "Copy number (log2)" }
        }
      }
    }
  ]
}
```

<Figure src="/img/tcga/cohort_cnv_genome.png" caption="TCGA-BRCA copy number, one row per tumor, colored by the interval its log2 ratio falls in." />

- **Show → Show legend** shows or hides the key.
- **Categories** in the track menu hides the blocks of one category at a time,
  where the key is short enough to list. **Filter by → Show all categories**
  brings them back.
- `encoding.color.scale.domain` sets the order of the key.
- To color one row, click its swatch in **Edit colors/arrangement...**.

## Row height

The rows share the height of the track, so drag the track taller to give each
one more room. **Row height** in the track menu fixes their height instead, and
the track scrolls. **Show → Show row separators** draws lines between rows tall
enough for one.

## Ordering and clustering rows

Rows start in the order of their names, with the row of features with no value
last. To change that:

- **Edit colors/arrangement...** opens a panel to move, rename, hide or sort
  rows.
- **Sort rows by _field_ here**, when you right-click a feature, puts rows with
  the same color at that base together, and high numbers first. At a QTL peak it
  splits the rows by allele.
- **Clustering → Cluster rows by similarity...** puts samples that look alike
  next to each other and draws a tree beside them
  ([](/docs/user_guides/clustering)). **Show → Show tree** hides the tree.
- **`rows.sort`** in config lists the rows that come first.

The session saves the order, names and colors you give the rows, and **Reset row
order** in the track menu undoes them all.

<Figure src="/img/tcga/cohort_cnv_erbb2.png" caption="A row per tumor on chromosome 17, clustered by copy number around ERBB2." />

### Rows in groups

[`rows.groups`](/docs/config/markrows/#slot-groups) puts each row in the first
group whose regular expression matches its name.
[`"facet": "group"`](/docs/config/linearmultirowfeaturedisplay/#slot-facet) then
stacks the rows in a labelled band per group, and clustering runs inside each
band. `rows.color` colors the groups:

```json
{
  "facet": "group",
  "rows": {
    "field": "sample",
    "groups": [
      { "match": "^CLUP", "group": "Wolf" },
      { "match": "^CLAT", "group": "Coyote" }
    ],
    "color": {
      "field": "group",
      "scale": {
        "domain": ["Wolf", "Coyote"],
        "range": ["rgb(27,120,55)", "rgb(224,130,20)"]
      }
    }
  }
}
```

If a table already lists the groups, with the row's name in its first column,
point a BED adapter's
[`samplesTsvLocation`](/docs/config/bedtabixadapter/#slot-samplestsvlocation) at
it. **Group by** in the track menu then offers the other columns, and `facet`
takes one of them in config ([](/docs/tutorials/scrna_pseudobulk) has one).

[`facet.shade`](/docs/config/markfacet/#slot-shade), or **Show → Shade every
other group** in the track menu, tints alternate bands so the edge between two
shows across the whole track.

With many groups, use bands first and colors second, since many colors are hard
to tell apart. A colored row has a bar of its color at the left of its label. A
row in no group gets no color, unless `rows.color` gives `""` one.

## Worked examples

Each of these builds the input file and the track config end to end:

- [](/docs/tutorials/chromhmm) - many cell types from one merged BED, colored by
  `itemRgb` and keyed by state
- [](/docs/tutorials/protein_domains) - a transcript per row, its protein
  domains over its coding exons
- [](/docs/tutorials/tcga_cohort_cnv) - a thousand tumors, colored by the
  interval a numeric column falls in
- [](/docs/tutorials/bxd_qtl) - strain genotype painting beside a QTL Manhattan
  plot, grouped by coat color
- [](/docs/tutorials/analyze_trio) - IBD blocks and local ancestry per haplotype

## See also

- [](/docs/user_guides/quantitative_track) - the same one-row-per-sample idea
  for signal data
- [](/docs/user_guides/multivariant_track)
- [LinearMultiRowFeatureDisplay config schema](/docs/config/linearmultirowfeaturedisplay)
- [](/docs/config_guides/customizing_feature_colors)
