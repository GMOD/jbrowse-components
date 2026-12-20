---
title: Quantitative track
description: BigWig/BedGraph signal track config and display options
guide_category: Track types
---

A `QuantitativeTrack` shows a single BigWig or bedGraph signal; a
`MultiQuantitativeTrack` holds several of them in one display. Both draw through
`LinearWiggleDisplay`, so the scale, color and layout settings below apply to
either, through `displayDefaults`.

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "my_wiggle_track",
  "name": "My Wiggle Track",
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "BigWigAdapter",
    "uri": "https://yourhost/file.bw"
  },
  "displayDefaults": {
    "mark": "line",
    "encoding": { "y": { "scale": { "type": "log" } } }
  }
}
```

## Display options

The axis is one object, [`encoding.y`](/docs/config/yfieldchannel), the color is
one object, [`encoding.color`](/docs/config/wiggleencoding/#slot-color), and
[`rows`](/docs/config/linearwiggledisplay/#slot-rows) sets the layout; all three
are [`LinearWiggleDisplay`](/docs/config/linearwiggledisplay) slots and all
three go through `displayDefaults`.

[`mark`](/docs/config/linearwiggledisplay/#slot-mark) picks `bar`, `point`,
`line` or `rect`, what a signal is drawn as; `rows` sets how many rows there
are, so the two can be set independently.

A line's [`mark.interpolate`](/docs/config/wigglemark/#slot-interpolate) is
`step` or `linear`: `"mark": { "type": "line", "interpolate": "linear" }`.

Reference lines belong to the axis object too.
[`encoding.y.rules`](/docs/config/yfieldchannel/#slot-rules) draws a line across
the plot at each value, a bare number or `{ value, color, label }`, in every row
of a track on `rows`:

```json addtrack
{
  "trackId": "tumor_depth",
  "name": "Tumor depth",
  "uri": "https://yourhost/tumor_depth.bw",
  "assemblyNames": ["hg19"],
  "displayDefaults": {
    "encoding": { "y": { "rules": [{ "value": 30, "label": "2 copies" }, 15] } }
  }
}
```

An autoscaled end of the axis widens to keep every rule on it, so a rule stays
drawn over a deletion the coverage never climbs out of, and a pinned `domainMin`
or `domainMax` that excludes a rule drops it. A label is free text: JBrowse
assumes no ploidy, so "2 copies" is the author's claim. The `density` rendering
draws no rules, having no axis to rule.

A reader adds the same lines without a config file: **Reference lines** in the
track menu's **Y axis...** panel writes this list.

## Colors

`encoding.color` is a constant `{ "value": … }`, or a `scale` the score reads
through:

| the picture                         | the value                                                                        |
| ----------------------------------- | -------------------------------------------------------------------------------- |
| one solid color                     | `{ "value": "#8b0000" }`                                                         |
| a color each side of a cut          | `{ "scale": { "type": "threshold", "domain": [5], "range": ["#aaa", "#f00"] } }` |
| a ramp, which density fades through | `{ "scale": { "type": "linear", "scheme": "viridis" } }`                         |

A threshold with an empty `scale.domain` cuts at
[`origin`](/docs/config/linearwiggledisplay/#slot-origin), the value the bars
also grow from. A ramp takes a named `scale.scheme` or a `scale.range` of CSS
stops, runs straight across the y domain unless `scale.domainMid` places its
middle stop, and with one color runs from white to it. The
[cookbook](/docs/cookbook#quantitative-wiggle-tracks) has worked recipes.

`encoding.color` reads `score` alone. Per-source colors are set on the rows:
[`rows.colors`](/docs/config/quantitativerows/#slot-colors) names each source's
color, `{ "k1": "red" }`, and several sources sharing one plot box with no
`encoding.color` set take palette colors by name automatically, except under
`rect`, where the score ramp is the whole color.

## Adapters

`BigWigAdapter`, `BedGraphTabixAdapter` (bgzip plus tabix, for large data) and
`BedGraphAdapter` (a small plain `.bedGraph`) all take the `uri` shorthand;
[supported file types](/docs/config_guides/file_types#quantitative--signal)
lists them with their config pages.

## Any numeric column of a feature file

The wiggle display also draws on a `FeatureTrack`: name it in the track's
`displays`, and [`encoding.y.field`](/docs/config/yfieldchannel/#slot-field)
picks the column it plots, as a mark's `encoding.y` does. The default `score`
reads the BED score column, or whatever the adapter's `scoreColumn` rewrote it
to; an explicit field name reaches a raw column of the file instead, so a BED
with a `coverage` column plots as a signal without a conversion to bedGraph:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "coverage_bed",
  "name": "Coverage",
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://yourhost/coverage.bed.gz"
  },
  "displays": [
    { "type": "LinearWiggleDisplay", "encoding": { "y": "coverage" } }
  ]
}
```

A FeatureTrack also offers the Manhattan plot under the track menu's **Display
types**; the
[GWAS track guide](/docs/config_guides/gwas_track#any-scored-feature-file)
covers it.

## Many signals in one track

A `MultiQuantitativeTrack` puts many BigWig/bedGraph signals in one display. Use
the `bigWigs` array for a plain list of URLs, or `subadapters` when you need
per-subtrack `color`, `group`, and `source`.

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "microarray_multi",
  "name": "MultiWig",
  "category": ["ENCODE bigWigs"],
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "bigWigs": [
      "https://www.encodeproject.org/files/ENCFF055ZII/@@download/ENCFF055ZII.bigWig",
      "https://www.encodeproject.org/files/ENCFF826HEW/@@download/ENCFF826HEW.bigWig",
      "https://www.encodeproject.org/files/ENCFF858LIM/@@download/ENCFF858LIM.bigWig",
      "https://www.encodeproject.org/files/ENCFF425TNW/@@download/ENCFF425TNW.bigWig"
    ]
  }
}
```

<Figure src="/img/config_guides/quantitative_multiwig_clustered.png" caption="A track over a list of bigWigs draws one row per file, here every PUR individual's copy number across UGT2B17, clustered so the individuals sharing the UGT2B17 deletion sit together."/>

The track type defaults its display to `rows: "source"`, `mark.extent: "none"`
and a 200px height, so it opens as one row per source with no config. `rows: ""`
puts every source back in one shared plot box, and
`rows: { "field": "source", "sort": […] }` names the sources that lead the row
order. The same object takes `labels`, a label per source by name, and
[`colors`](/docs/config/quantitativerows/#slot-colors), a color per source.
**Edit colors/arrangement...** in the track menu writes both, as settings a
reader can undo or reset, and its **Color by** choice writes `rows.color`.

### The subadapters form

Each subtrack has a `source`: its label in the UI, and `feature.source` in a
[jexl color callback](/docs/config_guides/jexl)
(`jexl:feature.source=='k1'?'red':'blue'`). `bigWigs` derives it from the file
name; `subadapters` sets it explicitly (`name` is an alias, and `source` wins
when both are set), plus a default `color` and a `group` label
([](/docs/config/multiwiggleadapter)):

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "microarray_multi_groups",
  "name": "MultiWig (groups)",
  "category": ["ENCODE bigWigs"],
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "source": "k1",
        "color": "red",
        "uri": "https://www.encodeproject.org/files/ENCFF055ZII/@@download/ENCFF055ZII.bigWig",
        "group": "group1"
      },
      {
        "type": "BigWigAdapter",
        "source": "k2",
        "color": "blue",
        "uri": "https://www.encodeproject.org/files/ENCFF826HEW/@@download/ENCFF826HEW.bigWig",
        "group": "group2"
      }
    ]
  }
}
```

`subadapters` is an array of objects, so it templates from a samplesheet such as
an RNA-seq timecourse:

```js
// rows: [{ timepoint: '0h', bigwig: 's3://.../t0.bw' }, ...]
const track = {
  type: 'MultiQuantitativeTrack',
  trackId: 'rnaseq-timecourse', // keep this stable across rebuilds
  name: 'RNA-seq timecourse',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'MultiWiggleAdapter',
    subadapters: rows.map(row => ({
      type: 'BigWigAdapter',
      source: row.timepoint,
      uri: row.bigwig,
    })),
  },
}
```

[](/docs/config_guides/deploying) generates a whole `config.json` this way in a
CI/CD pipeline.

### A row per group, its subtracks overlaid

`rows.field` names any attribute a subtrack carries. `source` gives each
subtrack its own row, `""` draws them all in one plot box, and a field such as
`group` draws one row per value, the subtracks sharing it overlaid in that row,
each in its own color. Here two cell lines each overlay a haplotype pair, blue
for Hap1 and orange for Hap2:

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "fiberseq-hap",
  "name": "Fiber-seq Compendium - Hap1/2",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "uri": "a.bw",
        "name": "GM12878 Hap1",
        "color": "rgb(0,114,178)",
        "group": "GM12878"
      },
      {
        "type": "BigWigAdapter",
        "uri": "b.bw",
        "name": "GM12878 Hap2",
        "color": "rgb(213,94,0)",
        "group": "GM12878"
      },
      {
        "type": "BigWigAdapter",
        "uri": "c.bw",
        "name": "K562 Hap1",
        "color": "rgb(0,114,178)",
        "group": "K562"
      },
      {
        "type": "BigWigAdapter",
        "uri": "d.bw",
        "name": "K562 Hap2",
        "color": "rgb(213,94,0)",
        "group": "K562"
      }
    ]
  },
  "displays": [
    {
      "type": "LinearWiggleDisplay",
      "displayId": "fiberseq-hap-LinearWiggleDisplay",
      "rows": { "field": "group" }
    }
  ]
}
```

<Figure src="/img/config_guides/quantitative_rows_group.png" caption="Pseudobulk chromatin accessibility at MS4A1 with `rows.field` set to group: one row per cell-type group, its subtracks overlaid, each in its own color."/>

Each row is labelled by its value; `rows.labels` relabels one by value
(`{ "K562": "K-562 (CML)" }`) and `rows.sort` lists values to order the rows.
The color key names each subtrack with its row's value taken off, once per name
and color, so this track keys Hap1 and Hap2; where that leaves a name empty or
one name in two colors, it lists every subtrack. A tooltip lists every subtrack
in the row under the pointer. A column of a `samplesTsvLocation` table works as
the field too. Clustering needs a row per subtrack, so the track menu offers it
only under `rows: "source"`.

### Loading bedMethyl as a multi-quantitative track

A [bedMethyl](https://www.encodeproject.org/data-standards/wgbs/) from
[modkit pileup](https://github.com/nanoporetech/modkit) reports the methylation
fraction at each CpG, one row per modification type. Bgzipped and tabix-indexed
(the [methylation tutorial](/docs/tutorials/methylation) has the commands), it
loads through `BedTabixAdapter` as a `MultiQuantitativeTrack` with one subtrack
per modification type; a `.bedmethyl.gz` also auto-detects as this in the Add
track form:

```json addtrack
{
  "trackId": "sample_modkit",
  "name": "CpG methylation (modkit)",
  "uri": "https://yourhost/sample_modkit.bedmethyl.gz",
  "assemblyNames": ["hg38"]
}
```

JBrowse reads two columns: `score` (column 11), the percent methylation from 0
to 100, and `name` (column 4), the modification code (`m` for 5mC, `h` for 5hmC)
used as the subtrack label. A file with both codes draws a 5mC subtrack and a
5hmC subtrack. The example below was cut to `m` rows, so it has one.

<Figure caption="One haplotype's modkit bedMethyl from HG002 nanopore reads over the SNRPN CpG island, as a multi-quantitative track with one 5mC subtrack: a bar per CpG on a 0 to 100 scale." src="/img/methylation/hg002_snrpn_bedmethyl.png" />

## See also

- [](/docs/user_guides/quantitative_track)
- [](/docs/user_guides/clustering)
