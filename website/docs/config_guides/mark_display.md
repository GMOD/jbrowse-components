---
title: Mark display
description:
  A grammar of graphics over a feature, alignments, variant or quantitative
  track, where LinearMarkDisplay draws the bars, points, rules, rects and labels
  its config declares
guide_category: Track types
---

`LinearMarkDisplay` plots a track's fields the way Vega-Lite or ggplot does: the
config declares marks, encodings and transforms, and the display draws them. It
is experimental in v5, and its settings may change.

<Figure src="/img/mark_display_examples/points.png" caption="Alu copies as points at their divergence, colored and shaped by strand." />

- **Use it to plot a field directly**: a BED score, a segment's log ratio, a
  peak's signal and q-value, a read's MAPQ, a variant's `QUAL`. The other
  displays still cover mismatches, genotypes and isoform tiering, which are not
  fields
- **It goes on** a `FeatureTrack`, an `AlignmentsTrack`, a `VariantTrack`, a
  `QuantitativeTrack`, a `MultiQuantitativeTrack`, a `MafTrack` or a
  `SyntenyTrack`
- **[](/docs/config_guides/mark_display_examples)** has one complete config per
  kind of plot, each to copy or open live
- **Coming from ggplot2 or Vega-Lite**, start at
  [the vocabulary table](#the-vocabulary-for-a-ggplot2-or-vega-lite-reader)
- **Every slot** is in the
  [LinearMarkDisplay config reference](/docs/config/linearmarkdisplay)

## A worked example

Bars from a BED score column, colored by strand, with the color key on screen:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "scores",
  "name": "Scores",
  "uri": "https://example.com/scores.bed.gz",
  "assemblyNames": ["hg38"],
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "scores-LinearMarkDisplay",
      "marks": [
        {
          "mark": "bar",
          "encoding": {
            "y": "score",
            "color": { "field": "strand", "scale": { "type": "ordinal" } }
          }
        }
      ]
    }
  ]
}
```

The track opens with the display listed first. Every other slot has a default:
`x` is `start`, `x2` is `end`, bars grow from an `origin` of 0, and the axis
autoscales to what is on screen.

## Mark types

| `mark`  | Draws                                                                                                                               |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `bar`   | a bar from the display's `origin` to `y`                                                                                            |
| `point` | a shape at `y`, in the middle of `x` to `x2`                                                                                        |
| `rule`  | a level line from `x` to `x2` at `y`, for a value that belongs to an interval, such as a window's Fst or a segment's copy number    |
| `line`  | a stroke through consecutive values on a row                                                                                        |
| `rect`  | a band from `x` to `x2` with no `y`, for an interval whose extent is the data, or a heatmap where its color is a scale over a field |
| `text`  | a field's value, as a [label](#labels)                                                                                              |
| `link`  | a curve from `x` up and over to `x2`, for a [pair of positions](#links)                                                             |

Some types take settings of their own, written on the
[`mark` object](/docs/config/markdef):

- **`"mark": { "type": "line", "interpolate": "step" }`**, the default, holds
  each value across its span and drops to `origin` across a gap, so a bedGraph
  or BigWig draws as stored. `"linear"` runs from one span's center to the next,
  which is smoother where the spans are few
- **`"mark": { "type": "rect", "height": { "band": 0.8 } }`** fills that
  fraction of its row, centered. Two rects over the same rows can differ, one
  thick at `0.8` and one thin at `0.3`
- **`link`** takes an `interpolate` for the curve and a `bandPosition` for its
  feet ([Links](#links))

A heatmap strip is a `rect` colored by a ramp over a field:

```json
{
  "mark": "rect",
  "encoding": {
    "color": {
      "field": "score",
      "scale": { "type": "linear", "range": ["white", "red"] }
    }
  }
}
```

A line whose color is a scale over the field `y` plots takes the color of the
value under each pixel, so a threshold at 0 with two colors changes color where
the line crosses the axis.

## The encoding

Each mark's `encoding` maps feature fields to the channels its type reads:

| Channel       | Read by                | Value                                                                                                                                                    |
| ------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `x`           | every mark             | a field holding the left edge in bp; `start` by default                                                                                                  |
| `x2`          | every mark             | the right edge; `end` by default                                                                                                                         |
| `y`           | every mark but `rect`  | the field plotted on [the value scale](#the-value-scale); a feature whose value is not a finite number is skipped. A `link` or a `text` may leave it out |
| `row`         | every mark             | an integer field, from 0, naming the row the mark stands in; left out, it reads the last `pileup` step before the mark                                   |
| `color`       | every mark             | a field through a [scale](#color-scales), or a constant `{ "value": … }`                                                                                 |
| `shape`       | `point`                | a field through a [scale](#shape-scales), or a constant `{ "value": … }`: `circle`, `triangle-down`, `diamond` or `square`                               |
| `size`        | `point`                | the diameter in px                                                                                                                                       |
| `strokeWidth` | `rule`, `line`, `link` | the thickness in px; on a `link`, also a field read through a linear or log scale into a px range                                                        |
| `text`        | `text`                 | the field printed, `name` by default, or `{ "value": … }` for one text at every instance. A feature with nothing there prints nothing                    |

- A bare string is a field: `score`, `strand`, a BED column its `columnNames` or
  header names, a GFF attribute, or a dotted path such as `INFO.DP`. The pickers
  in **Edit marks...** list the fields the track's features have
- A constant color, shape or text is `{ "value": … }`, and the value can be a
  jexl callback for a color or a shape. Where a channel has both a `field` and a
  `value`, the field is read
- A `jexl:` expression over `feature` is accepted wherever a channel takes a
  field name: `{ "y": "jexl:-log10(feature.pvalue)" }`. It is evaluated once per
  feature, and takes about half again as long as reading a field. A step's field
  is a name or a dotted path, never an expression (see
  [Transforms](#transforms))

### Several marks

The display draws `marks` in order, a later one over an earlier one, all on one
value axis and from one fetch per region. Points over bars, with a callback for
the points' color:

```json
"marks": [
  { "mark": "bar", "encoding": { "y": "score" } },
  {
    "mark": "point",
    "encoding": {
      "y": "score",
      "color": { "value": "jexl:feature.name=='EDEN.1' ? 'red' : 'blue'" }
    }
  }
]
```

## The value scale

A mark's `y` names a field. The scale it is read through belongs to the display,
as `encoding.y`:

```json
"displays": [
  {
    "type": "LinearMarkDisplay",
    "encoding": { "y": { "scale": { "type": "log", "domainMin": 1, "domainMax": 1000 } } },
    "marks": [{ "mark": "bar", "encoding": { "y": "score" } }]
  }
]
```

- [`scale.type`](/docs/config/yscale/#slot-type) is `linear` (the default),
  `log` or `symlog`, which reads like `log` away from zero and stays linear
  through it, so it can plot values that reach or cross 0
- An autoscaled axis reaches 0.
  [`"zero": false`](/docs/config/yscale/#slot-zero) starts it where the values
  do
- An end left unset autoscales to the values on screen, and
  [`scale.fenceQuantile`](/docs/config/yscale/#slot-fencequantile) keeps an
  outlier from stretching it
- Every mark drawing at the current zoom shares the one axis
- [`scale.share`](/docs/config/yscale/#slot-share) puts several tracks on one
  axis: every track in the view giving it the same name autoscales over all of
  their data. An end pinned on one track applies to that track alone

The **Y axis...** panel in the track menu writes the same settings.

### Reference lines and the axis title

`encoding.y` also holds `rules`, horizontal lines at chosen values, and
`axis.title`, the caption beside the axis:

```json
"encoding": {
  "y": {
    "axis": { "title": "Divergence, per mille" },
    "rules": [{ "value": 80, "color": "#d73027", "label": "young" }, 150]
  }
}
```

<Figure src="/img/mark_display_examples/rules.png" caption="Bars under a labelled red rule at 80 and a grey one at 150, with the axis captioned." />

- A bare number is a grey, unlabelled rule
- An autoscaled end widens to keep every rule on the axis; a pinned end that
  excludes a rule drops it
- A rule draws in every facet section and row, and at every zoom, whichever
  marks a [zoom range](#a-picture-per-zoom-level) switches in
- A plot split into sections or rows has the one axis title beside them

## Color scales

`"color": "type"` colors by the field `type`. As an object, `color` binds the
field to a scale, and the key on screen is drawn from the same object:

- **ordinal**, a color per distinct value:
  `{ "field": "strand", "scale": { "type": "ordinal", "range": ["#1f77b4", "#ff7f0e"] } }`
- **linear**, **log** or **symlog**, a ramp over a number:
  `{ "field": "signal", "scale": { "type": "linear", "domainMin": 0, "domainMax": 50, "range": ["white", "red"] } }`
- **threshold**, a color per interval, one more than the cuts in `domain`:
  `{ "field": "signal", "scale": { "type": "threshold", "domain": [10, 50], "range": ["#eee", "#f90", "#c00"] } }`
- **a constant**, a CSS color or a jexl callback returning one:
  `{ "value": "steelblue" }`

<Figure src="/img/mark_display_examples/threshold.png" caption="A threshold scale cutting at 80 and 150: three colors, and a key row per interval." />

- **With `scale.type` unset**, `score` runs through a linear ramp and any other
  field is ordinal, so a numeric field such as RepeatMasker's `milliDiv` needs
  `"scale": { "type": "linear" }`. `strand`, `svType`, `impact` and `gieStain`
  come with [colors and key names](/docs/config/markcolor/#preset-fields)
- **A color name written bare**, `"color": "red"`, is read as a field, and
  reported as one no feature has
- **A color with an alpha**, `rgba()` or `#rrggbbaa`, paints at that opacity,
  which keeps a dense scatter readable
- **A `color` on the display's `encoding`** colors every mark that sets none

### Ordinal colors and their order

- `scale.domain` lists values in key order and takes `scale.range` colors from
  the first. Values it leaves out follow, sorted, each with a color it keeps as
  other regions load
- [`scale.unknown`](/docs/config/markcolor/#slot-scaleunknown) paints every
  value the domain leaves out one color, in one key row named Other
- [`scale.names`](/docs/config/markcolor/#slot-scalenames) gives each domain
  value its text in the key
- The key has one row per color, so two values painted alike share a row. With
  one color there is no key, and past 20 rows it is one line counting the values

### Ramps

- An open end spans every loaded region and moves as you pan. Pin both ends for
  a figure, or one for a floor or a ceiling
- [`scale.scheme`](/docs/config/markcolor/#slot-scalescheme) names a ramp in
  place of `scale.range`, and `scale.reverse` turns it round
- [`scale.domainMid`](/docs/config/markcolor/#slot-scaledomainmid) places the
  middle color, so a diverging ramp is white at zero inside an uneven domain
- `symlog` ramps on both sides of 0, for a signed fold change
- `scale.names` replaces the numbers at the ramp's low and high end with text,
  as `["Likely benign", "Likely pathogenic"]`

### Missing values and the key

- A feature with no value in the field paints grey, or
  [`scale.invalid`](/docs/config/markcolor/#slot-scaleinvalid), and the key
  shows it as a no-value row. Text under a ramp or a threshold paints a darker
  grey with a `(not a number)` row
- `legend.title` heads the key: unset it is the field name, and `""` draws no
  heading. Marks share one key only under one title, and share a ramp only with
  both ends pinned
- `legend.values`, `legend.descending` and `legend.invalid`
  [reorder or rename key rows](/docs/config/markcolor/#slot-legendvalues) and
  leave the colors alone

A change to a color, palette, domain, cut or ramp end redraws without fetching.
Naming another field, switching between categories and numbers, or a `jexl:`
color fetches again.

## Shape scales

`shape` takes the ordinal form. `scale.range` hands out `circle`,
`triangle-down` and `diamond` when left off; `square` draws only where listed,
since a circle 3 px across looks like one. The key gets a second section with
the shapes:

```json
{
  "mark": "point",
  "encoding": {
    "y": "score",
    "color": { "field": "strand", "scale": { "type": "ordinal" } },
    "shape": {
      "field": "svType",
      "scale": {
        "type": "ordinal",
        "domain": ["INS", "DEL"],
        "range": ["triangle-down", "diamond"]
      }
    }
  }
}
```

With no `scale.domain`, two values can get the same shape. A notice in the
track's corner names them, and **Pin distinct shapes** in the track menu writes
the values into `scale.domain`. A scale is faster than a jexl callback returning
a shape or a color.

## Labels

A `text` mark prints a field at each feature. Bars with each feature's name over
them:

```json
"marks": [
  {
    "mark": "bar",
    "encoding": { "y": "score", "color": { "value": "#c8d8ee" } }
  },
  {
    "mark": "text",
    "encoding": { "y": "score", "text": "name" },
    "maxBpPerPx": 50
  }
]
```

<Figure src="/img/mark_display_examples/labels.png" caption="Each bar with its name over it, and the names that would overlap a neighbor left out." />

- **Set `maxBpPerPx`** so the labels stop once there are more features than
  labels fit; every feature in view is otherwise a candidate
- **Where a label stands**: above its `y` where the mark names one, at the top
  of the curve a `link` mark draws between the same two ends, and otherwise in
  the middle of its row
- **Overlaps are left out**, placing labels from left to right, as ggplot2's
  `check_overlap` does. A label also moves under its value near the top of the
  plot, and keeps clear of points
- The text takes the mark's `color`, or the theme's, with a halo. A label has no
  hover; the mark it labels does

## Links

A `link` mark draws a curve from `x` up and over to `x2`. Over a BED of splice
junctions, those are the feature's two ends, and `strokeWidth` widens each curve
by its read count, which a `text` mark prints:

```json
"marks": [
  {
    "mark": "link",
    "encoding": {
      "strokeWidth": {
        "field": "score",
        "scale": { "type": "log", "range": [1, 8] }
      }
    }
  },
  { "mark": "text", "encoding": { "text": "score" }, "maxBpPerPx": 50 }
]
```

<Figure caption="Splice junctions as links at the 5' end of FOLH1, their width and label the read count, colored by whether an annotated transcript has the junction." src="/img/rnaseq/junction_track.png" />

The figure's whole config, with the color, is in
[the examples](/docs/config_guides/mark_display_examples#splice-junctions-annotated-and-novel).

### Records that name a mate

A BEDPE or STAR-Fusion record has a `mate`, a VCF structural variant states its
ends in `ALT`, and a paired read has `next_ref` and `next_pos`. A `mate` step
reads any of them, and the link then draws to the other end, on another
chromosome too where the view shows it:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "sv_calls",
  "name": "SV calls",
  "uri": "https://example.com/sv.vcf.gz",
  "assemblyNames": ["hg38"],
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "sv_calls-LinearMarkDisplay",
      "marks": [
        {
          "mark": "link",
          "encoding": { "color": "svType", "strokeWidth": 2 },
          "transform": [{ "type": "mate" }]
        }
      ]
    }
  ]
}
```

- **With no `marks` at all**, picking **Custom marks display** from the track
  menu's display types over a BEDPE, a STAR-Fusion file or an SV VCF draws these
  links
- **The step writes** `mate.refName`, `mate.start` and `mate.end`, and a
  variant's `svType`. It yields one feature per other end, and a read pair once
- **Over a BAM** it draws one curve per read pair, here colored by orientation:
  `{ "mark": "link", "transform": [{ "type": "mate" }], "encoding": { "color": "pair_orientation" } }`
- **A file with the other end in columns of its own** needs no step:
  `"x2": { "refName": "chrom2", "pos": "start2" }`

### The shape of the curve

`interpolate` on the `mark` object picks it:

| `interpolate` | The curve                                                                                 |
| ------------- | ----------------------------------------------------------------------------------------- |
| `dome`        | the default: as high as half its width, up to the top of its track, section or row        |
| `arc`         | a true semicircle, which can rise past that                                               |
| `nested`      | kept inside it, and never crossing a pair it contains ([RNA base pairs](#rna-base-pairs)) |
| `linear`      | a straight segment between the two ends                                                   |

- A `y` puts the top of the curve, or a `linear` segment, at a value on the
  axis, so a link plotted by its score rises to it
- A pair wider than three screens draws as a leg rising from each end, with no
  label. A mate outside the view draws a short stem at the end that is in it
- For a breakend `ALT`, a short foot at each end lies over the side of the
  junction the rearranged sequence keeps

### RNA base pairs

In an RNA arc plot, two curves that cross mean a pseudoknot, and a wide `dome`
can cross a pair nested inside it. `"interpolate": "nested"` keeps curves apart
unless their pairs do cross:

```json
{
  "mark": { "type": "link", "interpolate": "nested", "bandPosition": 0.5 },
  "transform": [
    { "type": "formula", "expr": "jexl:feature.end-1", "as": "pairedBase" }
  ],
  "encoding": {
    "x2": "pairedBase",
    "color": {
      "field": "score",
      "scale": { "type": "linear", "domainMin": 0, "domainMax": 1 }
    }
  }
}
```

- **`bandPosition: 0.5`** stands each foot at the center of its base. Unset, it
  is the base's left edge, where the breakpoint of a structural variant lies
- **The `formula`** is for a feature running from its first paired base through
  its second, so the second base starts at `end` minus 1
- Nested curves are lower than domes, so give the track more `height`. A `y`
  sets the heights itself, and `nested` then draws as `dome`
- The same features under `{ "type": "coverage" }` on a `bar` mark are the
  structure's mountain plot

## Facets

`facet` splits the features on a field and stacks a section per value, each
under a chip that names it and can hide it. Haplotagged reads by their `HP` tag:

```json
"displays": [
  {
    "type": "LinearMarkDisplay",
    "transform": [{ "type": "formula", "expr": "jexl:getTag(feature,'HP')", "as": "HP" }],
    "facet": "HP",
    "marks": [
      {
        "mark": "rect",
        "transform": [{ "type": "pileup" }],
        "encoding": {
          "color": {
            "field": "HP",
            "scale": { "type": "ordinal" },
            "legend": { "title": "Haplotype" }
          }
        }
      }
    ]
  }
]
```

<Figure src="/img/mark_display/facet.png" caption="HG002 ONT reads faceted by their HP tag: each haplotype's reads packed into a separate band under the chip that names it, and the untagged reads in a third."/>

- **The field** is a name, a dotted path (`INFO.SVTYPE`) or a `jexl:`
  expression. The `formula` above lifts the tag into a field so the chips and
  the key read `HP`
- **Steps run in each section separately**, so a `pileup` packs each section and
  a `coverage` counts its depth
- **To have several marks share one packing**, put the `pileup` in the facet:
  `"facet": { "field": "sample", "transform": [{ "type": "pileup" }] }`. In the
  display's `transform` it runs before the split, and packs across every section
- **A color over the facet's field** still works behind a `coverage` or an
  `aggregate`, since a section's rows keep the value they were split on
- **[`shade`](/docs/config/markfacet/#slot-shade)** tints every other section
  under the marks, so the edge between two shows across the whole plot. **Shade
  every other group** in the track menu toggles it, and nothing draws with fewer
  than two sections
- **[`sort`](/docs/config/markfacet/#slot-sort)** lists the values whose
  sections come first; the rest follow sorted, with chr2 before chr10. Dragging
  a chip writes it, and **Reset section order** in the track menu clears it
- A hidden section leaves the key and the value axis too

[](/docs/config_guides/grouping_and_ordering) covers `facet` on every display
that takes one.

## Rows

`rows` gives each value of a field one row. Over a multi-BigWig, whose features
have the file they came from in `source`, it draws a plot per file:

```json
"displays": [
  {
    "type": "LinearMarkDisplay",
    "rows": "source",
    "marks": [{ "mark": "bar", "encoding": { "y": "score" } }]
  }
]
```

<Figure src="/img/mark_display_examples/rows.png" caption="Copy number in six individuals, one row per bigWig on a shared axis." />

- **Order**: `"rows": { "field": "source", "sort": ["tumor", "normal"] }`. The
  track menu's **Cluster rows by similarity...** and **Edit
  colors/arrangement...**, and **Sort rows by value here** on a right-click,
  write the same `sort`, and **Reset row order** clears it
- **Height**: rows divide the track between them by default (`"step": "fit"`).
  `"step": 20` pins each at 20 px, and the rows that do not fit scroll with the
  wheel or the scrollbar at the right. Shift+wheel resizes them
- **Presets**: Normal and Compact in the **Row height** menu also scale each
  rect's `mark.height.band`, so the rows stand apart
- **Color**: [`rows.colors`](/docs/config/markrows/#slot-colors) pins a color on
  a row, `{ "tumor": "#e15759" }`, and
  [`rows.color`](/docs/config/markrows/#slot-color) maps an attribute to colors.
  Either paints the bar beside the label, any mark with no color, and a mark
  colored by the rows' field, where it wins over the mark's `scale.range`
- **Picked from the track menu** over a multi-BigWig, the display opens with
  `rows: "source"` unless it already has a `facet` or `rows`

A record with an entry per sample or species becomes rows through a `flatten`
step: `{ "type": "flatten", "field": "samples", "key": "sample" }` over a VCF,
for `rows: "sample"` and a color over `GT`. The examples do it for
[the species of a MAF](/docs/config_guides/mark_display_examples#a-row-per-species-over-a-maf).

### Facet or rows

A facet section is as tall as its packing and has a chip; a row is one row. With
both set:

- **A facet on something known about each row** stacks the rows in labelled
  bands. That is the `group` that
  [`rows.groups`](/docs/config/markrows/#slot-groups) writes, or a column of the
  `samplesTsvLocation` table a BED, multi-BigWig or MAF adapter takes
- **With such a table**, every facet but the rows' own field is read as a
  column, so clear `rows` to facet by a feature field
- **With no table**, a facet on a feature field draws in place of the rows, and
  the track shows a warning when the two name different fields

## One quantity per category

A count per bin per strand, or a depth per haplotype, is one bar per category at
each position, and drawn from one origin the bars cover each other. There is no
stacked bar, so give each category a place:

- **a row or a section each**, with `rows` or `facet` as above and a `coverage`
  in the mark. All of them read the one `encoding.y`, so the heights compare
- **mirrored across the axis**, for two categories, with a `formula` negating
  one:

```json
"marks": [
  {
    "mark": "bar",
    "transform": [
      { "type": "filter", "expr": "jexl:feature.strand == 1" },
      { "type": "coverage" }
    ],
    "encoding": { "color": { "value": "tomato" } }
  },
  {
    "mark": "bar",
    "transform": [
      { "type": "filter", "expr": "jexl:feature.strand == -1" },
      { "type": "coverage" },
      { "type": "formula", "expr": "jexl:-feature.coverage", "as": "down" }
    ],
    "encoding": { "y": "down", "color": { "value": "steelblue" } }
  }
]
```

Depth per haplotype, a row each and colored by it:

```json
{
  "transform": [
    { "type": "formula", "expr": "jexl:getTag(feature,'HP')", "as": "hp" }
  ],
  "rows": "hp",
  "marks": [
    {
      "mark": "bar",
      "transform": [{ "type": "coverage" }],
      "encoding": { "color": "hp" }
    }
  ]
}
```

## Two quantities

The display has one value axis. A coverage in the hundreds and a mapping quality
in the tens cannot share it, so write them as two tracks, each with its
`encoding.y`. Where each quantity suits a different zoom, one track can switch
between them:

```json
"marks": [
  {
    "mark": "bar",
    "transform": [{ "type": "coverage" }],
    "encoding": { "color": { "value": "#c8d8ee" } },
    "minBpPerPx": 20
  },
  { "mark": "point", "encoding": { "y": "score" }, "maxBpPerPx": 20 }
]
```

## Transforms

A `transform` is a list of steps that bin, count, pack or filter features before
a mark draws them, each step reading what the last wrote. The display, its
`facet` and each mark can have one, and they run in this order:

1. the display's `filter`, then its `transform`
2. the split by `facet` or `rows`
3. the facet's `transform`, in each section
4. the mark's `transform`, in each section or row
5. the mark's `filter`, then its `encoding`

Where the facet bands the rows `rows` draws, the split at step 2 is the rows',
and the facet's `transform` runs at step 1 with the display's own: an
`aggregate` there folds across the rows, not within one.

A mark's `filter` can therefore test a field a step wrote, as
`"filter": [{ "field": "count", "gte": 5 }]` does behind an `aggregate`. **Save
track data...** in the track menu writes the features a bin or a depth was made
from, so it ignores a filter behind an `aggregate` or a `coverage`.

| Step        | What it does                                                                                                                                                                                    |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `filter`    | keeps the features a jexl `expr` admits                                                                                                                                                         |
| `formula`   | writes a jexl `expr`'s value into the field `as`                                                                                                                                                |
| `bin`       | moves each feature's `start` and `end` to the edges of the `step`-bp bin it starts in                                                                                                           |
| `aggregate` | folds each group of features into one, with `ops` that `count` them, or take the `sum`, `mean`, `min`, `max` or `distinct` count of a `field`. The groups are the bins, or the `groupby` fields |
| `window`    | writes each feature with `ops` over the features around it: `"frame": [-10, 10]` is a moving average over 21, and `[null, 0]` a running total. `groupby` keeps a frame to one series            |
| `coverage`  | replaces the features with runs of how many overlap each position                                                                                                                               |
| `pileup`    | gives each feature the lowest row where it overlaps nothing, `padding` bp apart                                                                                                                 |
| `flatten`   | makes a feature per element of an array `field`, or per entry of a record, such as a VCF's `samples`, with the entry's key in the field `key` names                                             |
| `cells`     | behind a `flatten` of a MAF block, replaces each species row with its runs of `match`, `mismatch`, `gap` and `insertion` against the reference                                                  |
| `mate`      | finds each record's other end ([Links](#records-that-name-a-mate))                                                                                                                              |

The [MarkTransform reference](/docs/config/marktransform) lists each step's
settings and defaults. A field a step reads is a name or a dotted path
(`INFO.DP`), never a `jexl:` expression, `jexl:feature.score` included: write
the name, and put a `formula` in front to compute anything else.

### What a mark plots after a step

**A count per bin**, or a mean, is a `bin` then an `aggregate`:

```json
{
  "mark": "bar",
  "transform": [
    { "type": "bin", "step": "auto" },
    { "type": "aggregate", "ops": [{ "op": "count" }] }
  ]
}
```

<Figure src="/img/mark_display_examples/histogram.png" caption="Alu copies per bin across 3 Mb, one bar per bin." />

**Depth**, for a repeat annotation, a set of peaks or any interval file, is a
`coverage`:

```json
{
  "mark": "bar",
  "transform": [{ "type": "coverage" }]
}
```

**Packed features**, as a read pileup packs them, are a `pileup` under a `rect`:

```json
{
  "mark": "rect",
  "transform": [{ "type": "pileup", "padding": 10 }],
  "encoding": {
    "color": { "field": "strand", "scale": { "type": "ordinal" } }
  }
}
```

<Figure src="/img/mark_display_examples/pileup.png" caption="Alu copies stacked into rows, colored by strand." />

- **None of these names a `y` or a `row`**, because a mark that leaves them out
  reads what the steps wrote: the depth, the one summary, the packed row. An
  `aggregate` with two `ops` writes two fields, such as `count` and
  `mean_score`, and `y` picks one
- **Rows of a packing** share the height of the track, so they thin as the depth
  grows

## A picture per zoom level

Each mark can name the zoom range it draws in, in bp per pixel: `minBpPerPx`
draws it at or above that width, `maxBpPerPx` below it, and 0 sets no bound. A
count per bin zoomed out, and each feature's value zoomed in:

```json
"marks": [
  {
    "mark": "bar",
    "encoding": { "y": "milliDiv" },
    "maxBpPerPx": 100
  },
  {
    "mark": "bar",
    "transform": [
      { "type": "bin", "step": 10000 },
      { "type": "aggregate", "ops": [{ "op": "count" }] }
    ],
    "minBpPerPx": 100
  }
]
```

<Figure src="/img/mark_display/multiscale.png" caption="One Alu track twice: across 3 Mb the binned mark draws, across 30 kb the raw mark."/>

A mark outside its range is left out of the value axis, the key and the row
count as well. `encoding.y.axis.title` holds at every zoom, so give a pair
plotting two quantities a title that covers both, or none.

### A bin that follows the zoom

`"step": "auto"` keeps the bars about four pixels wide at any zoom, by snapping
the bin width up to the next 1, 2 or 5, so one mark replaces several at fixed
widths. Zooming within one bin width reuses what is loaded, and crossing to the
next width fetches again.

## What the track menu offers

**Edit marks...** shows the plot as form controls: the `facet` and `rows` fields
and the value axis at the top, the marks in paint order at the left, and the
selected mark's type, steps, filter, channels and zoom range at the right.

<Figure src="/img/mark_display/edit_plot.png" caption="Edit marks on a multiscale pair: the two marks on the left, the selected mark's channels and zoom range on the right."/>

- A picker takes typed text as well as a listed field: `INFO.DP`, a `jexl:`
  expression or a constant
- **Add zoomed-out density** adds a count per bin that draws from 100 bp per
  pixel out
- A list, such as a scale's values or colors, is comma-separated
- **Edit as text...** is the whole plot as text, including the display's
  `transform` and `filter`, which the form leaves out. **Advanced → Edit
  plot...** opens it directly. A setting deleted from the text returns to its
  default
- **Apply** accepts a plot with
  [warnings](#when-a-config-cannot-draw-as-written), since the display draws
  what it can

**Filter by...** takes jexl that runs before the encoding, so a filtered feature
is neither drawn nor counted in the axis.

**Hovering** a mark shows its location, value and color category, and on a link
the field its `strokeWidth` reads. `"tooltip": "name"` puts that field on a
first line, and [`tooltip.show`](/docs/config/marktooltip/#slot-show) turns the
box off. **Clicking** opens the feature; clicking a binned or coverage bar opens
the bin.

### With no `marks` written

Picked from the track menu with nothing in the config, the display draws:

| The track has                                    | It draws                                                                                |
| ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| reads                                            | their depth, without unmapped, QC-failed and duplicate reads                            |
| alignments to other genomes                      | a line per alignment at its `identity`, or a band where there is none, a row per genome |
| records with [a mate](#records-that-name-a-mate) | a link per pair                                                                         |
| a numeric `score` on most features               | `score` as bars                                                                         |
| anything else                                    | nothing, and **Edit marks...** opens                                                    |

## On the circular view

A track with a mark display draws on the
[circular view](/docs/user_guides/circular_view) as a ring, from the same
`marks`, so a `coverage` over a BAM or a binned count over a BED is a density
ring. Labels curve along the ring.

A variant track keeps its chords unless the session names the mark display for
it.

## The vocabulary, for a ggplot2 or Vega-Lite reader

Each row is one idea, and the last column is this display's spelling. GenomeSpy
shares Vega-Lite's names and adds the genomic transforms, so it appears where it
adds one.

<!-- prettier-ignore -->
| Idea | ggplot2 | Vega-Lite, GenomeSpy | `LinearMarkDisplay` |
| --- | --- | --- | --- |
| a bar from a baseline to a value | `geom_col()` | `"mark": "bar"` | `"mark": "bar"`, the display's `origin` as the baseline |
| a point at a value | `geom_point(size)` | `"mark": "point"`, `"size"` on the mark | `"mark": "point"`, `encoding.size` a number, at the middle of `x` to `x2` |
| a line across an interval at a value | `geom_segment(aes(xend = end, yend = score))` | `"mark": "rule"` over `x`, `x2` and `y` | `"mark": "rule"`, `encoding.strokeWidth` a number as its thickness |
| a line through the values | `geom_step()`, `geom_line()` | `"mark": { "type": "line", "interpolate": "step-after" }` or `"linear"` | `"mark": { "type": "line", "interpolate": "step" }` or `"linear"`, `encoding.strokeWidth` its width |
| a band across the plot, with no value | `geom_rect()` with no y | `"mark": "rect"` over `x` and `x2` alone | `"mark": "rect"` |
| a heatmap strip, its color the value | `geom_tile(aes(fill = score))` | `"mark": "rect"` with a quantitative `color` | `"mark": "rect"` with a color scale over the field |
| a band thinner than its row | `geom_tile(height = 0.8)` | `"mark": {"type": "rect", "height": {"band": 0.8}}` | `"mark": {"type": "rect", "height": {"band": 0.8}}` |
| the field a mark plots | `aes(y = score)` | `"y": {"field": "score"}` | `"encoding": {"y": "score"}` |
| a value computed on the way in | `mutate()` before the plot | `{"calculate": …, "as": …}` | `{"type": "formula", "expr": …, "as": …}` |
| a color per category | `aes(fill = strand)` | `"color": {"field": "strand", "type": "nominal"}` | `"color": {"field": "strand", "scale": {"type": "ordinal"}}` |
| which colors, in which order | `scale_fill_manual(values, breaks)` | `"scale": {"domain": […], "range": […]}` | `scale.domain` and `scale.range` on the color |
| a named categorical palette | `scale_fill_brewer(palette = "Set2")` | `"scale": {"scheme": "set2"}` | `"scale": {"scheme": "set2"}` on an ordinal color: `tableau10`, `tableau20`, `category10`, `set1`, `set2`, `dark2`, `okabeito`, `tolbright` or `tolmuted` |
| a color ramp over a number | `scale_fill_viridis_c()`, `scale_fill_gradientn(colors)` | `"type": "quantitative"`, `"scale": {"scheme"}` | `"scale": {"type": "linear"}` with `scheme` or `range` |
| the ramp's middle stop at a value | `scale_fill_gradient2(midpoint)` | `"scale": {"domainMid"}` | `scale.domainMid` on the color |
| a color per interval of a number | `cut()` into `scale_fill_manual(values)` | `"scale": {"type": "threshold", "domain", "range"}` | `"scale": {"type": "threshold"}`, `domain` holding the cuts |
| a shape per category | `aes(shape = svType)` | `"shape": {"field": "svType"}` | `"shape": {"field": "svType", "scale": {"type": "ordinal"}}` |
| a log axis | `scale_y_log10()` | `"y": {"scale": {"type": "log"}}` | `"encoding": {"y": {"scale": {"type": "log"}}}` |
| a log-like axis through zero | `scale_y_continuous(transform = "pseudo_log")` | `"y": {"scale": {"type": "symlog", "constant"}}` | `"encoding": {"y": {"scale": {"type": "symlog", "constant"}}}` |
| fixed axis ends | `coord_cartesian(ylim)` | `"scale": {"domain": [lo, hi]}` | `domainMin` and `domainMax` on `encoding.y.scale` |
| one axis over a faceted plot | `facet_*(scales = "fixed")` | the default | always: every section and row reads the display's one `encoding.y` |
| one axis over several tracks | | `"resolve": {"scale": {"y": "shared"}}` on a concatenation | `encoding.y.scale.share` |
| an axis caption | `labs(y = "…")` | `"axis": {"title"}` | `encoding.y.axis.title` |
| a key heading | `labs(fill = "…")` | `"legend": {"title"}` | `legend.title` on the color |
| which values the key lists | `scale_fill_manual(breaks)` | `"legend": {"values"}` | `legend.values` on the color or shape |
| a stepped key, highest first | `guide_legend(reverse = TRUE)` | | `legend.descending` on a threshold color |
| a horizontal line at a value | `geom_hline(yintercept)` | `"mark": "rule"` with a `datum` | `encoding.y.rules` |
| a histogram | `geom_histogram(binwidth)` | `{"bin": {"step"}}` then `{"aggregate": [{"op": "count"}]}` | `{"type": "bin", "step"}` then `{"type": "aggregate", "ops": [{"op": "count"}]}` |
| a summary per bin | `stat_summary_bin(fun = mean)` | `bin` then `aggregate` with `"op": "mean"` | `bin` then `aggregate` with `"op": "mean"` |
| keep some of the rows | `filter()` before the plot | `{"filter": …}` | `{"type": "filter", "expr": …}`, or the display's `filter` |
| one row per element of a list field, or per entry of a keyed record | `tidyr::unnest()` | `{"flatten": [field]}` | `{"type": "flatten", "field"}`, with the entry's key in `key` |
| how many features overlap each position | | GenomeSpy `{"type": "coverage"}` | `{"type": "coverage"}` |
| overlapping features stacked into rows | | GenomeSpy `{"type": "pileup", "as": "lane"}` | `{"type": "pileup"}`, read by the mark's `row` |
| a fixed px height per row | | `"height": {"step": 20}` on the view | `rows.step` |
| a label at each feature | `geom_text(aes(label = name), check_overlap = TRUE)` | `"mark": "text"`, `"text": {"field": "name"}` | `"mark": "text"`, `"encoding": {"text": "name"}` |
| a curve between two positions | `geom_curve(aes(x, xend))` | GenomeSpy `"mark": "link"`, `"x2"` | `"mark": "link"`, `x` to `x2` |
| a stroke width per feature | `aes(linewidth = score)` | `"strokeWidth": {"field": "score"}` | `"encoding": {"strokeWidth": {"field": "score"}}` on a link |
| a record's other end | | | `{"type": "mate"}`, which a link's `x2` then reads |
| a band of the plot per category | `facet_grid(rows = vars(sample))` | `"row": {"field": "sample"}` | `"facet": "sample"`, or `"rows": "sample"` for one row each |
| layers drawn in order | `+ geom_…()` | `"layer": […]` | `marks`, in list order |
| a layer that draws at some zooms only | | GenomeSpy `multiscale` with `stops` | `minBpPerPx` and `maxBpPerPx` on the mark |
| a polar plot | `coord_polar()` | | the circular view, over the same config |

Three things differ:

- **`row`** is a facet channel in Vega-Lite. Here `encoding.row` is the integer
  a `pileup` writes, and the facet is the display's `facet`
- **`y` takes a field and no scale**, because every mark reads the one axis of
  the display's `encoding.y`
- **There is no `opacity` channel**: use a color with an alpha

## When a config cannot draw as written

A `marks` list loads whenever its keys and value types are right, and the
display draws what it can. Where two settings disagree, a warning chip in the
track's corner names them, and clicking it opens **Edit marks...**.

`jbrowse validate` reports the same rules over a config file, and `--json` adds
the rule's id. An error is a mark that draws nothing, or a step that cannot run:

<!-- BEGIN GENERATED MARK_RULES -->

<!-- prettier-ignore -->
| Rule | Level | Reports |
| --- | --- | --- |
| `mark-without-value` | error | A bar, point, rule or line naming no `y`, with no step before it writing one it reads by default. |
| `empty-zoom-range` | error | A `minBpPerPx` not below the mark's `maxBpPerPx`, so the mark never draws. |
| `step-expression` | error | A `filter` or `formula` whose `expr` is not a `jexl:` expression, or is an empty one. |
| `bin-width` | error | A `bin` whose `step` is neither `"auto"` nor a positive width. |
| `op-field` | error | A `sum`, `mean`, `min`, `max` or `distinct` naming no `field`. |
| `step-field-expression` | error | A step's field written as a `jexl:` expression, where a step reads a name or a dotted path. |
| `unwritten-y` | error | A `y` naming a field that no `aggregate` or `coverage` step before it writes. |
| `unread-channel` | warning | A channel the mark's type does not read, such as `y` on a `rect`, a `size` on a rule, whose width is `strokeWidth`, or a size field on a point. |
| `unread-size` | warning | An `encoding.size` or `encoding.strokeWidth` on a mark that draws no point, rule or line and strokes no link. |
| `unread-mark-member` | warning | A `mark` member its type does not read: an `interpolate` off a line or a link, a `height` off a rect, a `gapBp` off a `linear` line, a `bandPosition` off a link. |
| `mark-interpolate` | warning | An `interpolate` the mark does not draw: one its type lacks, such as `dome` on a line, which then draws its default, or `nested` on a link whose `y` sets its height. |
| `band-position` | warning | A link's `bandPosition` outside 0 to 1, which stands its feet off their own base, or a rect's `height.band` outside it, which overlaps the next row. |
| `threshold-cuts` | warning | Threshold cuts that repeat, leaving an interval no value falls in. |
| `threshold-no-cuts` | warning | A threshold color naming no cut, so every value paints one color. |
| `threshold-cut-count` | warning | A threshold color naming more cuts than it paints, so a value past the eighth takes the ninth color. |
| `threshold-range` | warning | A threshold `scale.range` not one color longer than its cuts. |
| `ramp-domain` | warning | A `scale.domain` on a linear, log or symlog color, whose ends are `scale.domainMin` and `scale.domainMax`. |
| `ramp-range` | warning | A linear, log or symlog color whose `scale.range` lists one color, which paints every value alike. |
| `domain-ends` | warning | A scale's `domainMax` below its `domainMin`: a color ramp's, a width's or the y axis's. |
| `domain-quantile` | warning | A color ramp's `domainQuantile` or the y axis's `fenceQuantile` outside 0.5 to 1, a percent among them. |
| `log-floor` | warning | A log scale's `domainMin` at or below 0, which a log scale cannot represent, so the end floors above it. |
| `field-spells-constant` | warning | A color's or a shape's `field` spelling a CSS color or a shape name, which is a constant written `{ value }`. |
| `names-domain` | warning | A color's or a shape's `scale.names` naming values its `scale.domain` does not list, more than a ramp's two ends, or no scale's. |
| `unknown-domain` | warning | An ordinal color's `scale.unknown` with no `scale.domain`, so it paints every value. |
| `scheme-domain` | warning | An ordinal color's ramp `scale.scheme` with no `scale.domain` or `scale.range`, so the default palette paints; a categorical scheme paints with none. |
| `categorical-scheme` | warning | A categorical `scale.scheme` on a linear, log, symlog or threshold color, which reads a ramp, so the default ramp paints. |
| `domain-levels` | warning | An ordinal color's `scale.domain` naming a value outside a closed field's levels, such as `+` on `strand`, whose levels are `1`, `-1` and `0`. |
| `unknown-scale` | warning | A `scale.unknown` on a color painting through no ordinal scale, so nothing reads it. |
| `invalid-scale` | warning | A `scale.invalid` on a color mapping no field, or under an identity scale, which no painter reads it under. |
| `invalid-color` | warning | A `scale.invalid` spelling a `scale.range` color or the not-a-number grey, so the key cannot tell no value from a value. |
| `scale-no-field` | warning | A color's, a shape's or a width's `scale` with no `field` or `value`, which maps nothing; an `identity` color reads none. |
| `width-range` | warning | A width's `scale.range` other than two numbers, so the widths run 1 to 6 px. |
| `legend-beside-value` | warning | A color's `legend` member beside a constant `value` and no `field`, which draws no key; `name` is the constant's key entry. |
| `name-beside-field` | warning | A color's `name` beside a `field`, whose scale's key names its values. |
| `name-without-constant` | warning | A mark's color `name` where the mark paints no constant: a jexl `value`, or nothing of its own under a display color mapping a field. |
| `name-two-colors` | warning | Two marks whose colors share a `name` and paint different constants, which the key's one entry shows in the first one's color. |
| `value-beside-field` | warning | A text channel writing both a constant `value` and a `field`, which leaves the value unread. |
| `equal-and-oneof` | warning | A `filter` entry writing both `equal` and `oneOf`, which must both pass, so the pair is redundant or admits nothing. |
| `window-frame` | warning | A `window`'s `frame` other than two whole row offsets or `null`, the first not past the second, so the step reads its default. |
| `step-pair` | warning | A `bin`'s `as` or `fields`, or a `pileup`'s `fields`, naming other than two fields, so the step reads its defaults. |
| `bin-field-and-fields` | warning | A `bin` naming a `field` beside the `fields` it cuts at the bin edges, which leaves the `field` unread. |
| `unread-weight` | warning | A `weight` on a `min`, a `max` or a `distinct`, where it has no effect. |
| `unwritten-field` | warning | Another channel, a mark's `filter` entry, a step, or the display's color a mark paints through, naming a field that no `aggregate` or `coverage` step before it writes, so it reads no value; the field a `facet` or `rows` splits on counts as written. |
| `value-beside-rows` | warning | A mark other than a rect drawn beside one that stacks rows, standing in the first of them. |
| `two-packings` | warning | Two `pileup` steps packing one plot, whose rows share numbers. |
| `cross-section-packing` | warning | A `pileup` in the display's `transform` under a `facet`, packing across every section. |
| `rows-beside-facet` | warning | `rows` beside a `facet` on another field, where the facet draws alone. |
| `packing-under-rows` | warning | A `pileup` or a `row` field under `rows`, where the packed rows share one row per value. |

<!-- END GENERATED MARK_RULES -->

## When a plugin is the next step

- **A drawing none of the mark types makes** needs a new mark type: a shader, a
  painter and a hit test over the same channels.
  [](/docs/developer_guides/creating_gpu_display) covers it
- **A custom feature layout**, or a channel whose meaning the encoding cannot
  express, needs a display. [](/docs/developer_guides/plotting_features) covers
  composing one
