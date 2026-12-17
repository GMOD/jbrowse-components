---
title: RepeatMasker as one row per class
sidebar_label: genomes.jbrowse.org (RepeatMasker rows)
description:
  Split a hub's RepeatMasker track into a labelled row per repeat class, without
  preparing any data
guide_category: Tutorials
tutorial_category: genomes.jbrowse.org
---

RepeatMasker annotates a genome's repeats and names each copy's class (SINE,
LINE, LTR, DNA transposon, simple repeat). A RepeatMasker track draws every
class in one packed row of colored blocks, which makes the classes hard to tell
apart over a window such as 17q21. We:

- switch hg38's RepeatMasker track to a
  [multi-row feature display](/docs/user_guides/multirow_feature_track), one
  labelled row per class, from the track menu
- pin the row order and colors in a track config
- convert your own RepeatMasker `.out` into the BED the display reads, sort it
  with the JBrowse CLI and point the track config at it

A genome at [genomes.jbrowse.org](https://genomes.jbrowse.org), or any UCSC or
GenArk hub config, that has a RepeatMasker track can try the first step.

## Prerequisites

- a JBrowse to paste the tracks into ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop))
- htslib (`bgzip`, `tabix`), for indexing your own output
- `samtools`, for the build script in
  [Reproduce it end to end](#reproduce-it-end-to-end)
- `node`, for the [JBrowse CLI](/docs/cli), which
  [converting your own RepeatMasker output](#serving-your-own-repeatmasker-output)
  and the build script need

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib nodejs
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli -->

## The data

The figures read UCSC's RepeatMasker track for hg38, rehosted on jbrowse.org.

Nothing to download: the track configs read their files by URL. The
[build script](#reproduce-it-end-to-end) takes a genome of your own, as its
FASTA and RepeatMasker's `.out`.

## Switch hg38's RepeatMasker track to one row per class

We'll open hg38 on [genomes.jbrowse.org](https://genomes.jbrowse.org) and switch
the track:

- Turn on **RepeatMasker** and type `chr17:45,700,000-45,750,000` into the
  location box.
- Choose **Display types → Multi-row display** in the track menu. By default the
  display makes one row per value of the features' `type`, and RepeatMasker's
  table has no `type`, so it draws every repeat in one row and opens **One row
  per**.
- Pick `repClass` in the box. If you dismiss the picker, reopen it from the
  **One row per...** chip at the head of the track, or from **One row per →
  Attribute...** in the track menu.

The picker lists every attribute the features in view have, with how many rows
each would make, `repFamily` among them. <!-- menu-path-ok -->

<Figure src="/img/multirow/display_types_pick.png" caption="The track menu's Display types → Multi-row display on the UCSC RepeatMasker track; any feature track offers the multi-row display beside its default one." />

<Video src="/media/repeats/painting_display_switch.mp4" caption="The RepeatMasker track from one packed row to a labelled row per class: the track menu's Display types, and the multi-row display with one row per repeat class." />

<Figure caption="Top: RepeatMasker colored by repClass, packed, where the classes interleave and their labels crowd. Bottom: the same track with one row per repClass, the six listed classes in the same colors, where each class reads at a glance and SINEs are the most numerous in this window." src="/img/cookbook_color_by_type_two_ways.png"/>

## Pin row order and colors in a track config

A track config can open the track in the multi-row display, and two settings
keep the rows stable as the window's class list changes. `rows.sort` lists the
classes that come first, in order, and a class it leaves out follows the listed
ones. `rows.colors` pins a color on the label bar of each class it names.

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

`rows.field` names where the class is stored. UCSC golden-path and GenArk hubs
store it in different places, and on a GenArk genome the **One row per** picker
has no `repClass` column, so set `rows.field` to the expression below:

- A **UCSC golden-path** assembly ships a BED whose header names its columns,
  `repClass` among them. That column is a feature attribute, so `rows.field` is
  `"repClass"`.
- A **GenArk** assembly ships a `bigRmskBed`, whose autoSql has no class column.
  The name contains the class as a suffix, `L1HS#LINE/L1`, so `rows.field`
  derives it with a jexl expression,
  `"jexl:split(split(feature.name,'#')[1],'/')[0]"`; the
  [multi-row feature track guide](/docs/user_guides/multirow_feature_track#when-the-category-is-not-a-column)
  works through it.

In both cases JBrowse builds the rows from the values in the window, so a window
with no satellite repeats has no satellite row, and a class missing from
`rows.colors` still gets a row, as `Unknown` does in the figures, painted in the
default block color. `scale.unknown` in `rows.color` sets one color for every
unnamed row.

The track opens with the first display listed, so the multi-row entry makes rows
the default. A bare `{ "type": "LinearBasicDisplay" }` ahead of it keeps the
packed form as the default and leaves the rows one menu click away.

## Convert your own RepeatMasker `.out` for the track {#serving-your-own-repeatmasker-output}

A hub's RepeatMasker BED has the `repClass` column the display partitions on.
RepeatMasker's `.out` file instead has a single `class/family` field, `LINE/L1`
for a repeat with both and a bare `Simple_repeat` for one whose family is its
class. The commands below split that field in two, under a header naming the
columns, which gives a file in the same format as the one the track above reads:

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

Serve `rmsk.bed.gz` and its `.csi` together. In the track config above, put its
path or URL in `uri` and your assembly's name in `assemblyNames`.

## Reproduce it end to end

[`build_repeatmasker_classes.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_repeatmasker_classes.sh)
turns your RepeatMasker `.out` into a runnable JBrowse. The script:

- splits the `.out`'s `class/family` field into a class column and a family
  column
- writes a BED whose header names the columns UCSC's does, then bgzips and
  indexes it
- downloads JBrowse and adds the track with the multi-row display selected

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_repeatmasker_classes.sh
bash build_repeatmasker_classes.sh genome.fa repeats.out  # builds ./repeatmasker_build/jbrowse2
npx --yes serve repeatmasker_build/jbrowse2               # then open the printed URL
```

`genome.fa` is the FASTA RepeatMasker was run against and `repeats.out` is its
`.out`; either may be gzipped.

## See also

- [](/docs/tutorials/genomes_basics)
- [](/docs/user_guides/multirow_feature_track)
- [](/docs/cookbook#colors)
- [](/docs/tutorials/chromhmm)
