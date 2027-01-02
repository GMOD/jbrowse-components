---
id: linear-comparative-view
title: "@jbrowse/plugin-linear-comparative-view"
description: "JBrowse 2 linear comparative view"
---

Auto-generated from exported functions tagged `#api` in the source. See
[imports and re-exports](/docs/developer_guides/imports_and_reexports) for how to
import these from a plugin.

## isLinearSyntenyView

Whether a session's view is a synteny view, for a host that finds it in
`session.views` to draw it with `SyntenyStack`.

```ts
import { isLinearSyntenyView } from '@jbrowse/plugin-linear-comparative-view'

function isLinearSyntenyView(view: unknown): view is LinearSyntenyView
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/LinearSyntenyView/isLinearSyntenyView.ts)

## multiwayTables

A multi-genome synteny track as the multi-way display stacks it under a
linear genome view, as tables: `lanes`, the anchor first and then each
mate lane in the order a fresh load stacks it, with the contig, zoom and orientation
it picked and the `color` of its label's bar, null for none; `segments`,
the stretches of each lane's sequence across the view, cut where two of its
alignments lie 10 kb or more closer together than on the anchor and where its
assembly has a gap, and stopped at the ends of its contig where the lane's
assembly is given, each with the px it
spans, its `color`, and `bar`, whether it draws as the alignment lane's
sequence bar, `glyph.sequenceBarPx` tall on the lane's middle, or as a
hairline; `holes`, always empty, since a lane draws nothing where it is cut;
`blocks`, each alignment's placement on each lane; `ribbons`, what
each gutter draws in paint order, a trapezoid from a span on its upper
lane to a span on its lower one, with its color and the alpha it
composites at; `alignments`, the records the ribbons draw; `legend`, the
key, and `legendAlpha`, the alpha the display draws its chips at;
`config`, the display's config with its defaults filled; and `warnings`, the
`rows` settings that cannot draw as written, as the display's notices name
them, and the settings no table holds. The marks of `offscreen`, for what a
lane matches out of view, are in none of these. With `laneGenes`,
`genes` has each gene drawn on each lane, with the px it spans, its
sub-row and its color, `geneParts` the boxes and introns of each, by its
row in `genes`, `geneLegend` and `geneRamps` the key of their colors where
more than one paints, and `genesMissing` the lanes whose gene file lacks their
contig; a lane holding a gene draws a hairline, as the display's does.
Positions are
genomic on each lane, and px across the view's `width`, where a lane's
own frame puts them. A segment's and a block's `region`, and a ribbon
foot's `upperRegion` and `lowerRegion`, is the 0-based index of the
anchor's region it is drawn on, read from its px; 0 on a mate lane, whose
frame is one stretch of one contig. Heights are px down from the
stack's top as the display lays it out over `display.height`: `height` is
the whole stack, each lane's `yTop` and `yBottom` bound its gene boxes,
and each ribbon's bound its gutter, the height its `thin` flag and fade
are measured at.

```ts
import { multiwayTables } from '@jbrowse/plugin-linear-comparative-view/tables'

function multiwayTables(
  pluginManager: PluginManager,
  opts: MultiWayTablesArgs,
): Promise<{
  height: number
  tickInterval: number
  rowsVsAnchor: boolean
  config: Record<string, unknown>
  warnings: string[]
  legend: { label: string[]; color: string[] }
  legendTitle: string
  legendAlpha: number
  ramps: {
    offset: number[]
    color: string[]
    opacity: number[]
    minLabel: string
    maxLabel: string
    id: string
    title: string
  }[]
  genesMissing: string[]
  ribbons: {
    alignment: number[]
    group: string[]
    kind: string[]
    gutter: number[]
    upperLane: number[]
    lowerLane: number[]
    upperRegion: number[]
    upperChrom: string[]
    upperStart: number[]
    upperEnd: number[]
    lowerRegion: number[]
    lowerChrom: string[]
    lowerStart: number[]
    lowerEnd: number[]
    upperX1: number[]
    upperX2: number[]
    lowerX1: number[]
    lowerX2: number[]
    yTop: number[]
    yBottom: number[]
    color: string[]
    alpha: number[]
    thin: boolean[]
    bridge: boolean[]
  }
  alignments: {
    id: string[]
    group: string[]
    name: (string | null)[]
    assembly: (string | null)[]
    chrom: string[]
    start: number[]
    end: number[]
    strand: (1 | -1)[]
    mateAssembly: (string | null)[]
    mateChrom: (string | null)[]
    mateStart: (number | null)[]
    mateEnd: (number | null)[]
  }
  geneLegend: { label: string[]; color: string[] }
  geneLegendTitle: string
  geneRamps: {
    offset: number[]
    color: string[]
    opacity: number[]
    minLabel: string
    maxLabel: string
    id: string
    title: string
  }[]
  genes: {
    lane: number[]
    region: number[]
    name: (string | null)[]
    type: (string | null)[]
    chrom: string[]
    start: number[]
    end: number[]
    strand: number[]
    dir: number[]
    x1: number[]
    x2: number[]
    yTop: number[]
    yBottom: number[]
    color: string[]
    utrColor: string[]
  }
  geneParts: { gene: number[]; part: string[]; x1: number[]; x2: number[] }
  blocks: {
    lane: number[]
    region: number[]
    group: string[]
    name: (string | null)[]
    chrom: string[]
    start: number[]
    end: number[]
    strand: number[]
    x1: number[]
    x2: number[]
  }
  lanes: {
    lane: number[]
    assembly: string[]
    label: string[]
    anchor: boolean[]
    chrom: (string | null)[]
    flipped: boolean[]
    bpPerPx: number[]
    alsoOn: string[]
    color: (string | null)[]
    yTop: number[]
    yBottom: number[]
  }
  segments: {
    lane: number[]
    region: number[]
    chrom: string[]
    start: number[]
    end: number[]
    x1: number[]
    x2: number[]
    color: string[]
    bar: boolean[]
  }
  holes: {
    lane: number[]
    region: number[]
    chrom: string[]
    at: number[]
    bp: number[]
    x1: number[]
    x2: number[]
    color: string[]
  }
  glyph: { sequenceBarPx: number }
}>
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/multiwayTables.ts)

## recordedOffscreenStrips

What `drawOffscreenMates` paints of `strips` over a band `height` px tall:
every mark and every label, in px from the band's top left, each named by
the axis whose edge it hangs off.

```ts
import { recordedOffscreenStrips } from '@jbrowse/plugin-linear-comparative-view/tables'

function recordedOffscreenStrips(
  strips: OffscreenMateLane[],
  height: number,
): {
  marks: {
    x: number[]
    y: number[]
    width: number[]
    height: number[]
    color: string[]
    alpha: number[]
    axis: ('query' | 'target')[]
  }
  labels: {
    label: string[]
    x: number[]
    y: number[]
    color: string[]
    alpha: number[]
    halo: string[]
    axis: ('query' | 'target')[]
  }
  fontPx: number
}
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/tables.ts)

## SyntenyLevel

One ribbon band between two rows of a synteny view: the shared ribbon canvas,
with each synteny display's own tooltip, context menu and first-load overlay
over it, and one refetch chip for all of them. `children` draw over the band
too.

The band takes its height from the level, not from what is drawn in it: the
canvas is absolutely positioned, and a level with no synteny track is legal.
The overlays come from `linearSyntenyDisplays`, the list the canvas uploads
geometry for, so a painted ribbon always has an overlay to hover.

The ribbons stop at the band: continuing them into each row as faint columns,
down to the genes, painted over the ruler, track headers and block bars
(ADR-278).

```ts
import { SyntenyLevel } from '@jbrowse/plugin-linear-comparative-view'

function SyntenyLevel(opts: {
  level: LinearSyntenyViewHelper
  children?: ReactNode
}): Element
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/LinearSyntenyViewHelper/SyntenyLevel.tsx)

## SyntenyStack

A synteny view drawn without its Material UI chrome: each row, with a ribbon
band between neighbours, or the view's status until it is ready. The
bring-your-own counterpart of `TrackStack` from `@jbrowse/display-ui/embed`.

Each row is an ordinary linear genome view, drawn by `renderRow`, which
defaults to a `TrackStack`:

```tsx
<SyntenyStack
  view={view}
  renderRow={row => (
    <TrackStack view={row}>{row.assemblyNames[0]}</TrackStack>
  )}
/>
```

```ts
import { SyntenyStack } from '@jbrowse/plugin-linear-comparative-view'

function SyntenyStack(opts: {
  view: LinearSyntenyView
  renderRow?: (row: LinearGenomeView, index: number) => ReactNode
  style?: CSSProperties
}): Element
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/LinearSyntenyView/SyntenyStack.tsx)

## syntenyTables

A pair of rows of a linear synteny view as the display fetches, lays out
and colors it, as tables: `alignments`, each alignment block the two rows
share that the view draws, with its span on each, its strand, name and
measurements, in the color the view's `encoding.color` paints it;
`shortAlignments`, how many blocks are left out of it as too short to see at
this zoom (`hidden`) of how many the `filter` admits (`total`), none of them
with `render.declutter: false`; `ribbons`, what the band draws between
the rows in paint order, each a trapezoid from a span on the query row to
a span on the target row (`match` for the block, `insertion`, `deletion`
and `skip` for the CIGAR ops wide enough to draw, `marker` for a location
tick), with its color and the alpha it composites at, an indel already
blended over the band's ground and opaque as the band paints it, and
whether it draws as a centerline, less those the band culls past its
overdraw;
`offscreen`, the blocks whose mate lies on a contig the other row is not
showing or past its window and overdraw, in the color the strip along
that row's edge paints them, `offscreenContigs`, the count and aligned bp
of each contig the strip's marks name and the line its hover prints, and `offscreenStrip`, the marks and
labels the strips along the band's edges paint, in px;
`legend` and `ramps`, the key, and `legendAlpha`, the alpha the view
composites its chips at, `alpha` floored for legibility; and `config`, the view's settings with
their defaults filled, `encoding.color` and `encoding.opacity` as config objects. For a host that draws
them itself, such as R through V8. Positions are genomic, on the axis's
region named by `queryRegion` and `targetRegion`; a ribbon's
`queryX1`/`queryX2` and `targetX1`/`targetX2` are its feet in px across
the row's `width`, the regions end to end with no gap, each foot clamped
to its region, X1 joining X1 along one edge and X2 joining X2.

```ts
import { syntenyTables } from '@jbrowse/plugin-linear-comparative-view/tables'

function syntenyTables(
  pluginManager: PluginManager,
  opts: SyntenyTablesArgs,
): Promise<{
  config: {
    encoding: {
      color: Record<string, unknown>
      opacity: Record<string, unknown>
    }
    filter: FieldPredicate[]
    indels: Record<string, unknown>
    mark: Record<string, unknown>
    axis: Record<string, unknown>
    render: Record<string, unknown>
    height: number
  }
  alpha: number
  assemblyNames: string[]
  legend: { label: string[]; color: string[] }
  legendTitle: string
  legendAlpha: number
  ramps: {
    offset: number[]
    color: string[]
    opacity: number[]
    minLabel: string
    maxLabel: string
    id: string
    title: string
  }[]
  alignments: {
    color: string[]
    alpha: number[]
    id: string[]
    name: string[]
    queryChrom: string[]
    queryStart: number[]
    queryEnd: number[]
    targetChrom: string[]
    targetStart: number[]
    targetEnd: number[]
    strand: number[]
    length: number[]
  }
  shortAlignments: { hidden: number; total: number }
  ribbons: {
    alignment: number[]
    kind: string[]
    queryRegion: number[]
    queryChrom: string[]
    queryStart: number[]
    queryEnd: number[]
    targetRegion: number[]
    targetChrom: string[]
    targetStart: number[]
    targetEnd: number[]
    queryX1: number[]
    queryX2: number[]
    targetX1: number[]
    targetX2: number[]
    color: string[]
    alpha: number[]
    thin: boolean[]
  }
  offscreen: {
    axis: ('query' | 'target')[]
    region: number[]
    chrom: string[]
    start: number[]
    end: number[]
    mateChrom: string[]
    mateStart: number[]
    mateEnd: number[]
    length: number[]
    color: string[]
    alpha: number[]
    drawn: boolean[]
  }
  offscreenContigs: {
    axis: ('query' | 'target')[]
    mateChrom: string[]
    count: number[]
    alignedBp: number[]
    label: string[]
    color: string[]
    alpha: number[]
  }
  offscreenStrip: {
    marks: {
      x: number[]
      y: number[]
      width: number[]
      height: number[]
      color: string[]
      alpha: number[]
      axis: ('query' | 'target')[]
    }
    labels: {
      label: string[]
      x: number[]
      y: number[]
      color: string[]
      alpha: number[]
      halo: string[]
      axis: ('query' | 'target')[]
    }
    fontPx: number
  }
}>
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/tables.ts)
