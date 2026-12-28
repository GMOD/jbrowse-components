---
title: Settings every track shares
description:
  The encoding, facet, rows and filter objects that every track type reads the
  same way, from a config, the track menu, Edit plot and a share link
guide_category: Track types
---

A track's appearance is set by a few objects that mean the same thing on every
track type, so a color for a gene track is written the same way for reads or
variants. They follow the grammar of graphics as Vega-Lite spells it. The track
menu, **Edit plot...** and a share link read and write the same objects.

| Setting          | Says                                                                         |
| ---------------- | ---------------------------------------------------------------------------- |
| `encoding.color` | unset, one constant color, or a field painted through a scale, with its key  |
| `encoding.y`     | the plotted field, its scale, its axis and any fixed reference lines         |
| `facet`          | the field that splits features into sections, and the order of the sections  |
| `rows`           | a row display's rows: which field names them, their order, labels and colors |
| `filter`         | a list of tests on fields; a feature failing any test is not drawn           |
| `marks`          | on the [mark display](/docs/config_guides/mark_display), the layers it draws |

- Each section below ends with a table of the displays that take its setting. A
  dotted setting such as `ribbons.filter` belongs to one part of a display
- Each display's page in the [config reference](/docs/config) describes the
  members
- Each layer in `marks` takes its own `encoding` and `filter`

Synteny drawn between or around genomes is the exception: the
[linear synteny](/docs/urlparams#linear-synteny-view-properties),
[dotplot](/docs/urlparams#dotplot-view-properties) and
[circular](/docs/urlparams#circular-view-properties) views take `encoding` and
`filter` themselves, written on the view in a session spec or `defaultSession`,
and apply them to their synteny tracks.

## Color

`encoding.color` is in one of three states:

- **Unset**, the track paints its default color
- **A `value`**, `{ "value": "steelblue" }`, paints every feature one color. On
  the mark display a `name` beside it adds an entry to the key, and marks
  sharing a name share the entry
- **A `field`** paints each feature by its value through a `scale`, and the key
  comes from the same object, under its `legend`. A bare field name is short for
  `{ "field": … }`

The same threshold object applies to mapping quality on reads and to score on
genes:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "reads_by_mapq",
  "name": "Reads (low MAPQ grey)",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "BamAdapter", "uri": "volvox-sorted.bam" },
  "displayDefaults": {
    "encoding": {
      "color": {
        "field": "mapq",
        "scale": {
          "type": "threshold",
          "domain": [20],
          "range": ["#bbbbbb", "#0068d1"]
        }
      }
    }
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "genes_by_score",
  "name": "Genes (low score grey)",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "Gff3TabixAdapter", "uri": "volvox.sort.gff3.gz" },
  "displayDefaults": {
    "encoding": {
      "color": {
        "field": "score",
        "scale": {
          "type": "threshold",
          "domain": [20],
          "range": ["#bbbbbb", "#0068d1"]
        }
      }
    }
  }
}
```

The recipes for each form (a color per value, chosen colors, a gradient, a
file's own colors) are in the [cookbook](/docs/cookbook#colors).

<!-- BEGIN GENERATED SHARED_SETTING color -->

<!-- prettier-ignore -->
| Display | Setting | Takes |
| --- | --- | --- |
| [](/docs/config/chordvariantdisplay) | `encoding.color` | `field`, `legend`, `scale`, `value` |
| [](/docs/config/ldtrackdisplay) | `encoding.color` | `field`, `legend`, `scale` |
| [](/docs/config/lgvsyntenydisplay) | `encoding.color` | `field`, `legend`, `scale`, `value` |
| [](/docs/config/linearalignmentsdisplay) | `encoding.color` | `field`, `legend`, `scale`, `value` |
| [](/docs/config/linearalignmentsdisplay) | `pileup.bases.encoding.color` | `field` |
| [](/docs/config/linearbasicdisplay) | `encoding.color` | `field`, `legend`, `scale`, `value` |
| [](/docs/config/linearbasicdisplay) | `utrs.encoding.color` | `value` |
| [](/docs/config/linearhicdisplay) | `encoding.color` | `field`, `legend`, `scale` |
| [](/docs/config/linearmafdisplay) | `encoding.color` | `field`, `legend`, `scale`, `value` |
| [](/docs/config/linearmafdisplay) | `alignments.bases.encoding.color` | `field` |
| [](/docs/config/linearmanhattandisplay) | `encoding.color` | `field`, `legend`, `name`, `scale`, `value` |
| [](/docs/config/linearmarkdisplay) | `encoding.color` | `field`, `legend`, `name`, `scale`, `value` |
| [](/docs/config/linearmultirowfeaturedisplay) | `encoding.color` | `field`, `legend`, `name`, `scale`, `value` |
| [](/docs/config/linearvariantdisplay) | `encoding.color` | `field`, `legend`, `scale`, `value` |
| [](/docs/config/linearwiggledisplay) | `encoding.color` | `field`, `legend`, `scale`, `value` |
| [](/docs/config/multiwaysyntenydisplay) | `encoding.color` | `field`, `legend`, `scale`, `value` |
| [](/docs/config/multiwaysyntenydisplay) | `utrs.encoding.color` | `value` |
| [](/docs/config/multiwaysyntenydisplay) | `ribbons.encoding.color` | `field`, `legend`, `scale`, `value` |

<!-- END GENERATED SHARED_SETTING color -->

## Value scale

`encoding.y.scale` sets how a plotted value maps to height. A display has one
value scale, shared by everything it plots:

- **`type`** is `linear`, `log` or `symlog`
- **`domainMin`** and **`domainMax`** pin its ends, which otherwise follow the
  values on screen
- **`share`** is a name, and tracks giving the same one autoscale on one axis

```json
"displayDefaults": {
  "encoding": { "y": { "scale": { "type": "log", "domainMin": 1 } } }
}
```

[](/docs/config_guides/quantitative_track) has more, including reference lines.

Where `encoding.y` takes `field` alone, it names the plotted value and has no
scale or axis to set.

<!-- BEGIN GENERATED SHARED_SETTING y -->

<!-- prettier-ignore -->
| Display | Setting | Takes |
| --- | --- | --- |
| [](/docs/config/lgvsyntenydisplay) | `coverage.encoding.y` | `axis`, `rules`, `scale` |
| [](/docs/config/linearalignmentsdisplay) | `coverage.encoding.y` | `axis`, `rules`, `scale` |
| [](/docs/config/linearmafdisplay) | `encoding.y` | `field` |
| [](/docs/config/linearmafdisplay) | `coverage.encoding.y` | `axis`, `rules`, `scale` |
| [](/docs/config/linearmafdisplay) | `conservation.encoding.y` | `scale` |
| [](/docs/config/linearmanhattandisplay) | `encoding.y` | `axis`, `rules`, `scale` |
| [](/docs/config/linearmarkdisplay) | `encoding.y` | `axis`, `rules`, `scale` |
| [](/docs/config/linearmultirowfeaturedisplay) | `encoding.y` | `axis`, `rules`, `scale` |
| [](/docs/config/linearwiggledisplay) | `encoding.y` | `axis`, `field`, `rules`, `scale` |

<!-- END GENERATED SHARED_SETTING y -->

## Facet

`facet` names the field whose values split features into sections, and its
`sort` lists the sections that stack first:

```json
"displayDefaults": {
  "facet": { "field": "strand", "sort": ["-1", "1"] }
}
```

On a row display the field is a row attribute, such as a sample sheet's
`population`, and each section is a band of rows.
[](/docs/config_guides/grouping_and_ordering) works it through on gene,
alignments, variant and synteny tracks.

<!-- BEGIN GENERATED SHARED_SETTING facet -->

<!-- prettier-ignore -->
| Display | Setting | Takes |
| --- | --- | --- |
| [](/docs/config/lgvsyntenydisplay) | `facet` | `coverageOnly`, `field`, `hidden`, `sort` |
| [](/docs/config/linearalignmentsdisplay) | `facet` | `coverageOnly`, `field`, `hidden`, `sort` |
| [](/docs/config/linearbasicdisplay) | `facet` | `field`, `hidden`, `sort` |
| [](/docs/config/linearmanhattandisplay) | `facet` | `field`, `hidden`, `shade`, `sort`, `transform` |
| [](/docs/config/linearmarkdisplay) | `facet` | `field`, `hidden`, `shade`, `sort`, `transform` |
| [](/docs/config/linearmultirowfeaturedisplay) | `facet` | `field`, `hidden`, `shade`, `sort`, `transform` |
| [](/docs/config/linearvariantdisplay) | `facet` | `field`, `sort` |
| [](/docs/config/linearvariantdisplay) | `records.facet` | `field`, `hidden`, `sort` |

<!-- END GENERATED SHARED_SETTING facet -->

## Rows

A row display, such as a multi-sample variant track or a multi-signal
quantitative track, describes its rows in one `rows` object:

- **`field`** names what each row is, `sort` orders the rows and `labels`
  renames them
- **`color`** maps a column of the sample metadata to row colors, as the
  [variant track guide](/docs/config_guides/variant_track#auto-coloring-samples-by-metadata)
  shows
- **`tree`** draws a dendrogram beside them, from a clustering run or a Newick
  string you write
- **`step`** is the row height in px, or `"fit"`, on the displays whose rows
  scroll

A multi-way synteny track's rows are lanes, which take a species `tree` and have
no row `color`.

<!-- BEGIN GENERATED SHARED_SETTING rows -->

<!-- prettier-ignore -->
| Display | Setting | Takes |
| --- | --- | --- |
| [](/docs/config/linearmafdisplay) | `rows` | `annotations`, `axis`, `color`, `colors`, `filter`, `hidden`, `kept`, `labels`, `sort`, `subtitle`, `tree` |
| [](/docs/config/linearmanhattandisplay) | `rows` | `annotations`, `axis`, `color`, `colors`, `field`, `filter`, `groups`, `hidden`, `kept`, `labels`, `sort`, `step`, `subtitle`, `tree` |
| [](/docs/config/linearmarkdisplay) | `rows` | `annotations`, `axis`, `color`, `colors`, `field`, `filter`, `groups`, `hidden`, `kept`, `labels`, `sort`, `step`, `subtitle`, `tree` |
| [](/docs/config/linearmultirowfeaturedisplay) | `rows` | `annotations`, `axis`, `color`, `colors`, `field`, `filter`, `groups`, `hidden`, `kept`, `labels`, `sort`, `step`, `subtitle`, `tree` |
| [](/docs/config/linearvariantdisplay) | `rows` | `annotations`, `axis`, `color`, `colors`, `field`, `filter`, `hidden`, `kept`, `labels`, `sites`, `sort`, `step`, `subtitle`, `tree` |
| [](/docs/config/linearwiggledisplay) | `rows` | `annotations`, `axis`, `color`, `colors`, `field`, `filter`, `hidden`, `kept`, `labels`, `sort`, `subtitle`, `tree` |
| [](/docs/config/multiwaysyntenydisplay) | `rows` | `axis`, `colors`, `field`, `kept`, `labels`, `order`, `sort`, `spans`, `tree` |

<!-- END GENERATED SHARED_SETTING rows -->

## Filter

`filter` is a list of tests, each naming a `field` and one of `equal`, `oneOf`,
`noneOf`, `range`, `lt`, `lte`, `gt`, `gte` or `valid`. A feature is drawn when
it passes every test:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "reads_mapq20",
  "name": "Reads (MAPQ 20 and up)",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "BamAdapter", "uri": "volvox-sorted.bam" },
  "displayDefaults": {
    "filter": [{ "field": "mapq", "gte": 20 }]
  }
}
```

The `filter` of the feature, variant and mark displays also takes a `jexl:`
string, for a test no field states, and runs it slower:
`"filter": ["jexl:feature.end - feature.start > 1000"]`. Every other `filter`
tests fields alone.

`coverage.alleles.filter`, `coverage.interbase.filter` and `pileup.bases.filter`
test only that part's own fields. A Hi-C `filter` takes `gte` or `gt` floors on
a cell's `observed` count, and on its `control` count while the color field is
`observed/control`.

<!-- BEGIN GENERATED SHARED_SETTING filter -->

<!-- prettier-ignore -->
| Display | Setting |
| --- | --- |
| [](/docs/config/lgvsyntenydisplay) | `filter` |
| [](/docs/config/lgvsyntenydisplay) | `coverage.alleles.filter` |
| [](/docs/config/lgvsyntenydisplay) | `coverage.interbase.filter` |
| [](/docs/config/linearalignmentsdisplay) | `filter` |
| [](/docs/config/linearalignmentsdisplay) | `pileup.bases.filter` |
| [](/docs/config/linearalignmentsdisplay) | `coverage.alleles.filter` |
| [](/docs/config/linearalignmentsdisplay) | `coverage.interbase.filter` |
| [](/docs/config/linearbasicdisplay) | `filter` |
| [](/docs/config/linearhicdisplay) | `filter` |
| [](/docs/config/linearmafdisplay) | `coverage.alleles.filter` |
| [](/docs/config/linearmafdisplay) | `coverage.interbase.filter` |
| [](/docs/config/linearmanhattandisplay) | `filter` |
| [](/docs/config/linearmarkdisplay) | `filter` |
| [](/docs/config/linearmultirowfeaturedisplay) | `filter` |
| [](/docs/config/linearvariantdisplay) | `filter` |
| [](/docs/config/multiwaysyntenydisplay) | `ribbons.filter` |

<!-- END GENERATED SHARED_SETTING filter -->

## Editing the settings in the app

The track menu's **Advanced → Edit plot...** shows a track's settings as JSON,
the same objects a config writes, with worked examples to start from. The
**Color by** and **Group by** menus write the same objects, so an edit made from
a menu can be copied from Edit plot into a config.

## For plugin developers

A display joins this vocabulary by reading these objects through the shared
code.
[The grammar of graphics spec](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/GRAMMAR_OF_GRAPHICS.md)
names the code behind each object and the features declined so far.
