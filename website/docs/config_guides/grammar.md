---
title: Settings every track shares
description:
  The encoding, facet, rows and filter objects that every track type reads the
  same way, from a config, the track menu, Edit plot and a share link
guide_category: Track types
---

A track's appearance is set by a few objects that mean the same thing on every
track type. `encoding.color` sets how features are colored, `encoding.y` how a
value is plotted, `facet` how features split into sections, `rows` how a row
display orders and labels its rows, and `filter` which features are drawn. They
follow the grammar of graphics as Vega-Lite spells it, so a color written for a
gene track is written the same way for reads or variants, and the track menu,
the legend, "Edit plot..." and a share link all read and write the same object.

| Setting          | Says                                                                         |
| ---------------- | ---------------------------------------------------------------------------- |
| `encoding.color` | unset, one constant color, or a field painted through a scale, with its key  |
| `encoding.y`     | the plotted field, its scale, its axis and any fixed reference lines         |
| `facet`          | the field that splits features into sections, and the order of the sections  |
| `rows`           | a row display's rows: which field names them, their order, labels and colors |
| `filter`         | a list of tests on fields; a feature failing any test is not drawn           |
| `marks`          | on the [mark display](/docs/config_guides/mark_display), the layers it draws |

Not every track type takes every one, so each section below ends with a table of
where its setting is written and what it takes there. A dotted setting such as
`ribbons.filter` belongs to one part of a display, and a name ending in `View`
is set on the view. Each display's page in the [config reference](/docs/config)
describes the members, and each layer in `marks` takes its own `encoding` and
`filter`.

## Color

`encoding.color` is in one of three states. Unset, the track paints its own
default. A `value` paints every feature one color; on the mark display a `name`
beside it gives that color an entry in the key, and marks sharing a name share
the entry. A `field` paints each feature by its value through a `scale`, and the
track's key comes from the same object, under its `legend`. A bare field name is
short for `{ "field": … }`. The same threshold object applies to mapping quality
on reads and to score on genes:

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

A synteny, dotplot or circular view colors its ribbons from the view.

<!-- BEGIN GENERATED SHARED_SETTING color -->

<!-- prettier-ignore -->
| Setting | Takes | On |
| --- | --- | --- |
| `encoding.color` | `field`, `legend`, `scale`, `value` | [](/docs/config/chordvariantdisplay), `CircularView`, `DotplotView`, [](/docs/config/lgvsyntenydisplay), [](/docs/config/linearalignmentsdisplay), [](/docs/config/linearbasicdisplay), [](/docs/config/linearmafdisplay), `LinearSyntenyView`, [](/docs/config/linearvariantdisplay), [](/docs/config/linearwiggledisplay), [](/docs/config/multiwaysyntenydisplay) |
| `encoding.color` | `field`, `legend`, `scale` | [](/docs/config/ldtrackdisplay), [](/docs/config/linearhicdisplay) |
| `encoding.color` | `field`, `legend`, `name`, `scale`, `value` | [](/docs/config/linearmanhattandisplay), [](/docs/config/linearmarkdisplay), [](/docs/config/linearmultirowfeaturedisplay) |
| `alignments.bases.encoding.color` | `field` | [](/docs/config/linearmafdisplay) |
| `pileup.bases.encoding.color` | `field` | [](/docs/config/linearalignmentsdisplay) |
| `ribbons.encoding.color` | `field`, `legend`, `scale`, `value` | [](/docs/config/multiwaysyntenydisplay) |
| `utrs.encoding.color` | `value` | [](/docs/config/linearbasicdisplay), [](/docs/config/multiwaysyntenydisplay) |

<!-- END GENERATED SHARED_SETTING color -->

## Value scale

`encoding.y.scale` sets how a plotted value maps to height: its `type`
(`linear`, `log` or `symlog`), and `domainMin` and `domainMax` to pin its ends,
which otherwise follow the loaded data. Tracks giving the same name in `share`
autoscale on one axis. A display has one value scale, shared by everything it
plots and read by its axis. [](/docs/config_guides/quantitative_track) covers it
in full.

Where `encoding.y` takes `field` alone, it names the plotted value and has no
scale or axis to set.

<!-- BEGIN GENERATED SHARED_SETTING y -->

<!-- prettier-ignore -->
| Setting | Takes | On |
| --- | --- | --- |
| `encoding.y` | `field` | [](/docs/config/linearmafdisplay) |
| `encoding.y` | `axis`, `rules`, `scale` | [](/docs/config/linearmanhattandisplay), [](/docs/config/linearmarkdisplay), [](/docs/config/linearmultirowfeaturedisplay) |
| `encoding.y` | `axis`, `field`, `rules`, `scale` | [](/docs/config/linearwiggledisplay) |
| `coverage.encoding.y` | `axis`, `rules`, `scale` | [](/docs/config/lgvsyntenydisplay), [](/docs/config/linearalignmentsdisplay), [](/docs/config/linearmafdisplay) |

<!-- END GENERATED SHARED_SETTING y -->

## Facet

`facet` names the field whose values split features into sections, and its
`sort` list names the sections that stack first. A `sort` orders sections and
never creates them. On a row display the field is a row attribute, such as a
sample sheet's `population`, and each section is a band of rows.
[](/docs/config_guides/grouping_and_ordering) works it through on gene,
alignments, variant and synteny tracks.

<!-- BEGIN GENERATED SHARED_SETTING facet -->

<!-- prettier-ignore -->
| Setting | Takes | On |
| --- | --- | --- |
| `facet` | `field`, `hidden`, `sort` | [](/docs/config/lgvsyntenydisplay), [](/docs/config/linearalignmentsdisplay), [](/docs/config/linearbasicdisplay) |
| `facet` | `field`, `hidden`, `sort`, `transform` | [](/docs/config/linearmanhattandisplay), [](/docs/config/linearmarkdisplay), [](/docs/config/linearmultirowfeaturedisplay) |
| `facet` | `field`, `sort` | [](/docs/config/linearvariantdisplay) |
| `records.facet` | `field`, `hidden`, `sort` | [](/docs/config/linearvariantdisplay) |

<!-- END GENERATED SHARED_SETTING facet -->

## Rows

A row display, such as a multi-sample variant track or a multi-signal
quantitative track, describes its rows in one `rows` object: the `field` that
names them, their `sort`, their `labels`, a clustering `tree` and a row `color`
read off sample metadata. On the variant and mark displays, where rows scroll,
`step` sets the row height or `"fit"`. The
[variant track guide](/docs/config_guides/variant_track) shows rows read from a
sample sheet. On a multi-way synteny track a row is a lane.

<!-- BEGIN GENERATED SHARED_SETTING rows -->

<!-- prettier-ignore -->
| Setting | Takes | On |
| --- | --- | --- |
| `rows` | `axis`, `color`, `colors`, `kept`, `labels`, `sort`, `tree` | [](/docs/config/linearmafdisplay) |
| `rows` | `annotations`, `axis`, `color`, `colors`, `field`, `filter`, `groups`, `hidden`, `kept`, `labels`, `sort`, `step`, `subtitle`, `tree` | [](/docs/config/linearmanhattandisplay), [](/docs/config/linearmarkdisplay), [](/docs/config/linearmultirowfeaturedisplay) |
| `rows` | `annotations`, `axis`, `color`, `colors`, `field`, `filter`, `hidden`, `kept`, `labels`, `sort`, `step`, `subtitle`, `tree` | [](/docs/config/linearvariantdisplay) |
| `rows` | `annotations`, `axis`, `color`, `colors`, `field`, `filter`, `hidden`, `kept`, `labels`, `sort`, `subtitle`, `tree` | [](/docs/config/linearwiggledisplay) |
| `rows` | `colors`, `field`, `kept`, `labels`, `sort` | [](/docs/config/multiwaysyntenydisplay) |

<!-- END GENERATED SHARED_SETTING rows -->

## Filter

`filter` is a list of tests, each naming a `field` and one of `equal`, `oneOf`,
`lt`, `lte`, `gt`, `gte` or `valid`. A feature is drawn when it passes every
test. A `jexl:` string is accepted for a test no field states, and runs slower:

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

On a Hi-C track the tests are floors on a cell's `observed` and `control`
counts. A synteny, dotplot or circular view filters its ribbons from the view.

<!-- BEGIN GENERATED SHARED_SETTING filter -->

<!-- prettier-ignore -->
| Setting | On |
| --- | --- |
| `filter` | `CircularView`, `DotplotView`, [](/docs/config/lgvsyntenydisplay), [](/docs/config/linearalignmentsdisplay), [](/docs/config/linearbasicdisplay), [](/docs/config/linearhicdisplay), [](/docs/config/linearmanhattandisplay), [](/docs/config/linearmarkdisplay), [](/docs/config/linearmultirowfeaturedisplay), `LinearSyntenyView`, [](/docs/config/linearvariantdisplay) |
| `coverage.alleles.filter` | [](/docs/config/lgvsyntenydisplay), [](/docs/config/linearalignmentsdisplay), [](/docs/config/linearmafdisplay) |
| `coverage.interbase.filter` | [](/docs/config/lgvsyntenydisplay), [](/docs/config/linearalignmentsdisplay), [](/docs/config/linearmafdisplay) |
| `pileup.bases.filter` | [](/docs/config/linearalignmentsdisplay) |
| `ribbons.filter` | [](/docs/config/multiwaysyntenydisplay) |

<!-- END GENERATED SHARED_SETTING filter -->

## Editing the settings in the app

The track menu's **Advanced → Edit plot...** shows a track's grammar settings as
JSON, the same objects a config writes, with worked examples to start from. The
**Color by** and **Group by** menus write the same `encoding.color` and `facet`
objects, so an edit made from a menu reads back in Edit plot, is kept across a
reload and included in a share link.

## For plugin developers

A display joins this vocabulary by reading these objects through the shared
code.
[The grammar of graphics spec](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/GRAMMAR_OF_GRAPHICS.md)
names the code behind each object and the features declined so far.
