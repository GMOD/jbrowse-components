---
title: Quantitative track
description: BigWig/BedGraph signal track config and display options
guide_category: Track types
---

A `QuantitativeTrack` shows one BigWig or bedGraph signal, and a
`MultiQuantitativeTrack` holds several. The settings below apply to either,
through `displayDefaults`. A signal as a line on a log axis:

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

Four settings of [`LinearWiggleDisplay`](/docs/config/linearwiggledisplay) hold
most of it:

- **[`mark`](/docs/config/linearwiggledisplay/#slot-mark)** is what a signal is
  drawn as: `bar`, `rect` (a heatmap), `line` or `point`. A line steps from
  value to value unless
  [`interpolate`](/docs/config/wigglemark/#slot-interpolate) is `linear`:
  `"mark": { "type": "line", "interpolate": "linear" }`
- **[`encoding.y`](/docs/config/yfieldchannel)** is the axis: its
  [`scale`](/docs/config/yscale), its title and grid, and reference lines
- **[`encoding.color`](/docs/config/wiggleencoding/#slot-color)** is the
  [color](#colors)
- **[`rows`](/docs/config/linearwiggledisplay/#slot-rows)** is the
  [layout of several signals](#many-signals-in-one-track)

<Figure src="/img/bigwig_line.png" caption="One BigWig drawn as each mark: bar, rect, a stepped line, a linear line and point." />

### The axis

An end of the axis left unset follows the values on screen, with outliers
clipped. `"scale": { "domainMin": 0, "domainMax": 100 }` pins both, and
`"fenceQuantile": 1` turns the
[clipping](/docs/config/yscale/#slot-fencequantile) off.

[`encoding.y.rules`](/docs/config/yfieldchannel/#slot-rules) draws a reference
line at each value, a bare number or `{ value, color, label }`, in every row:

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

- An unpinned end widens to keep every rule on the axis. A pinned end that
  excludes a rule drops it
- A label is free text. JBrowse assumes no ploidy, so "2 copies" is the author's
  claim
- A `rect` draws no rules, since it has no axis

**Y axis...** in the track menu sets the same scale and reference lines.

## Colors

`encoding.color` is a constant, or a `scale` from score to color:

| the picture                | the value                                                                        |
| -------------------------- | -------------------------------------------------------------------------------- |
| one solid color            | `{ "value": "#8b0000" }`                                                         |
| a color each side of a cut | `{ "scale": { "type": "threshold", "domain": [5], "range": ["#aaa", "#f00"] } }` |
| a ramp over the score      | `{ "scale": { "type": "linear", "scheme": "viridis" } }`                         |

- A threshold with no `scale.domain` cuts at
  [`origin`](/docs/config/linearwiggledisplay/#slot-origin), the value the bars
  also grow from
- A ramp runs across the y axis, through a named `scale.scheme` or the colors of
  `scale.range`. `scale.domainMid` places the middle color, for a ramp that
  turns at 0
- Colors per source go on the rows:
  [`rows.colors`](/docs/config/quantitativerows/#slot-colors),
  `{ "k1": "red" }`. Sources sharing one plot take palette colors by name,
  except as a `rect`, which the score colors

The [cookbook](/docs/cookbook#quantitative-wiggle-tracks) has worked recipes.

## Adapters

`BigWigAdapter`, `BedGraphTabixAdapter` (bgzip plus tabix, for large data) and
`BedGraphAdapter` (a small plain `.bedGraph`) all take the `uri` shorthand;
[supported file types](/docs/config_guides/file_types#quantitative--signal)
lists them with their config pages.

## Any numeric column of a feature file

The wiggle display also draws a `FeatureTrack`, so a BED with a `coverage`
column plots as a signal without a conversion to bedGraph.
[`encoding.y`](/docs/config/yfieldchannel/#slot-field) names the column:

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

Unset, it reads `score`, the BED score column or the one the adapter's
`scoreColumn` names.

A `FeatureTrack` also offers the
[Manhattan plot](/docs/config_guides/gwas_track#any-scored-feature-file) and the
[mark display](/docs/config_guides/mark_display) under the track menu's
**Display types**.

## Many signals in one track

A `MultiQuantitativeTrack` draws a row per file. `bigWigs` is a plain list of
URLs, and [`subadapters`](#the-subadapters-form) gives each file a name, a color
and a group:

```json addtrack loc=chr17:7,500,000-7,700,000
{
  "type": "MultiQuantitativeTrack",
  "trackId": "microarray_multi",
  "name": "MultiWig",
  "category": ["ENCODE bigWigs"],
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "bigWigs": [
      "https://encode-public.s3.amazonaws.com/2020/12/26/af4f53fd-da32-4b7d-b327-c8604941f399/ENCFF055ZII.bigWig",
      "https://encode-public.s3.amazonaws.com/2020/12/10/10eecf66-3af7-4f4d-872a-2f4fdebaad10/ENCFF826HEW.bigWig",
      "https://encode-public.s3.amazonaws.com/2020/12/11/ccc72ed9-9b03-4f02-9f57-e824e3b69900/ENCFF858LIM.bigWig",
      "https://encode-public.s3.amazonaws.com/2020/12/12/1b45753f-68ff-49a4-b86e-dec06d107462/ENCFF425TNW.bigWig"
    ]
  }
}
```

<Figure src="/img/config_guides/quantitative_multiwig_clustered.png" caption="A track over a list of bigWigs draws one row per file, here every PUR individual's copy number across UGT2B17, clustered so the individuals sharing the UGT2B17 deletion sit together."/>

[`rows`](/docs/config/quantitativerows) in `displayDefaults` lays them out:

- `"rows": ""` draws every source in one shared plot. The track type's default
  is `"source"`, a row each
- `"rows": { "field": "source", "sort": ["k2", "k1"] }` orders the rows
- `labels` and `colors` in the same object rename and color a source by name

**Edit colors/arrangement...** in the track menu writes the same settings.

This track type also starts at 200 px tall, and with `mark.extent` at `"none"`,
which leaves out the band of each bin's min and max.

### The subadapters form

Each entry sets a `source`, its name on screen, with an optional `color` and
`group` ([](/docs/config/multiwiggleadapter)):

```json addtrack loc=chr17:7,500,000-7,700,000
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
        "uri": "https://encode-public.s3.amazonaws.com/2020/12/26/af4f53fd-da32-4b7d-b327-c8604941f399/ENCFF055ZII.bigWig",
        "group": "group1"
      },
      {
        "type": "BigWigAdapter",
        "source": "k2",
        "color": "blue",
        "uri": "https://encode-public.s3.amazonaws.com/2020/12/10/10eecf66-3af7-4f4d-872a-2f4fdebaad10/ENCFF826HEW.bigWig",
        "group": "group2"
      }
    ]
  }
}
```

`name` is an alias of `source`, which wins when both are set. `bigWigs` takes
each source from the file name.

A script can write the list from a samplesheet, such as an RNA-seq timecourse:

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

`rows.field` can name any attribute of the subtracks, such as `group` or a
column of a `samplesTsvLocation` table, and draws one row per value. Here two
cell lines each overlay a haplotype pair, blue for Hap1 and orange for Hap2:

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

- `rows.labels` and `rows.sort` go by the row's value here:
  `{ "K562": "K-562 (CML)" }`
- The color key takes the row's value off each subtrack name, so this track
  lists Hap1 and Hap2 once. Where that leaves a name empty, or one name in two
  colors, it lists every subtrack
- Clustering needs a row per subtrack, so the track menu offers it only under
  `"rows": "source"`

### Loading bedMethyl as a multi-quantitative track

A [bedMethyl](https://www.encodeproject.org/data-standards/wgbs/) from
[modkit pileup](https://github.com/nanoporetech/modkit) has the methylation
fraction at each CpG, one line per modification type. A bgzipped, tabix-indexed
`.bedmethyl.gz` opens as a `MultiQuantitativeTrack` with a subtrack per type, in
the Add track form too:

```json addtrack
{
  "trackId": "sample_modkit",
  "name": "CpG methylation (modkit)",
  "uri": "https://yourhost/sample_modkit.bedmethyl.gz",
  "assemblyNames": ["hg38"]
}
```

The value is column 11, the percent methylated from 0 to 100, and the subtrack
is column 4, the modification code (`m` for 5mC, `h` for 5hmC). The
[methylation tutorial](/docs/tutorials/methylation) has the bgzip and tabix
commands. The file in the figure was cut to `m` lines, so it has one subtrack.

<Figure caption="One haplotype's modkit bedMethyl from HG002 nanopore reads over the SNRPN CpG island, as a multi-quantitative track with one 5mC subtrack: a bar per CpG on a 0 to 100 scale." src="/img/methylation/hg002_snrpn_bedmethyl.png" />

## See also

- [](/docs/user_guides/quantitative_track)
- [](/docs/user_guides/clustering)
