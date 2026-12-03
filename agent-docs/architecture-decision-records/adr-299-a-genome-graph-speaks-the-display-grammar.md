---
status: Accepted
summary: "A genome graph's drawing is one spec in the displays' grammar, shared by the graph plugin, BandageJS, bandage-figure and ggbandage: parts with `encoding`, `strokeWidth` for every line, `data` for the read, `transform` and `stat` for steps and summaries, and `layout` as an object. Amends ADR-238"
---

# ADR-299: A genome graph speaks the display grammar

## Status

Accepted (2026-12-02). Colin asked for the most expressive spelling, with
breaking changes allowed and no part dropped for effort, and for a camelCase
key to be read as structure that belongs nested. The key-by-key map from every
old spelling, the field columns and core's modules are in bandage-core's
`agent-docs/graph-grammar.md`.

## Context

Four hosts draw the same genome graphs through bandage-core: the graph plugin
(jbrowse-plugin-graphgenomeviewer), BandageJS, the `bandage-figure` CLI and
ggbandage in R. Each spelled the drawing its own way. Core took flat enums
(`colorScheme`, `nodeWidth`, `edgeWidth`, `contigThickness`, `liftFade`); the
plugin wrote a grammar in frozen slots (`encoding.color`, `size`, `layers`) and
translated back to core's enums; BandageJS kept eighteen flat settings and a
query parameter for each; ggbandage passed core's flat fields through `...` and
drew resolved colours with `aes(fill = I(colour))`. A plugin config, a
BandageJS link and an R call could not state the same drawing.

## Decision

One spec, `GraphSpec`, in the vocabulary of ADR-238, 240, 241 and 257. Core
reads it, refusing an unknown key and naming the new spelling of a retired one,
and resolves it against the graph.

- **Parts.** `nodes`, `links`, `deletions`, `bubbles`, `paths`, `ends`,
  `strip`, `axis`, `genes`, `repeats`, `sites`, `threads`, `tubes`, `walks`,
  `rows`, `labels`, `legend` and `facet` are keys of their own, each with
  `show`, `encoding` and `data` where it has them. Nodes are a part,
  not the top level: a top-level `encoding` is inherited by every layer in
  Vega-Lite and in ggplot2
- **Every line's width is `strokeWidth`.** Nodes as Bandage draws them,
  links, sites, threads and tubes are lines (ADR-240). A tube map's node is a
  box whose length along the map is its sequence's, so its extent is `width`,
  as ggplot2's `geom_tile` takes it, and `strokeWidth` would be its outline.
  `range` is in px
- **`resolve`** is Vega-Lite's. `strokeWidth` is `shared` across nodes and
  links by default, as core draws them on one scale; `color` is `independent`,
  so node colours and walk lanes each keep their own
- **`layout` is an object**, `{ mode, engine, quality, spread, spacing,
  separation, along, linear }`. This amends ADR-238's refusal of a `layout`
  bag: a display's bag held settings, where a graph's layout computes the
  positions every mark is drawn at, as ggraph's `layout =` and Vega's force
  transform do. A part's `show` feeds it: shown deletions are laid out
- **`data` holds the read**: Vega-Lite's `url` and `format`, and the graph's
  `region`, `reference`, `haplotypes`, `expand`, `context`, `snarls`, `links`
  (`walked` or `between`), `resolution`, `frequencies`, `samples` and `limits`.
  Genes and repeats read their own source, so each holds its own `data`
- **`data.resolution`** keeps ADR-238's meaning, how finely the data is read:
  the walk-file adapter's `coarse` and `fine` tiers
- **`transform` is the graph's steps before layout**, as Vega-Lite's runs
  before encoding: `[{ type: 'fold', threshold, sites }, { type: 'merge' },
  { type: 'unstrand' }]`. It runs on the graph, not on feature records, so
  ADR-257's refusal of a row transform does not reach it. A fold to threads is
  `{ type: 'fold', threshold: 'auto' }`, its threshold set by the zoom; the
  graph as Bandage draws it has no fold. A tube map's fold of short variants is
  the same step. `sites: 'open'`, or a list of sites by where they leave and
  rejoin the reference, opens collapsed sites, an option of the fold.
  `unstrand` drops strand from walks and links alike: a walk that runs mostly
  backwards is turned round, and links that differ only by strand merge, so a
  walk's lane keeps its links across an inversion
- **`stat`** is ggplot2's word for what a part computes from many haplotypes:
  `identity` by default, `band` for a band per edge as wide as the walks or
  reads that cross it, `route` for a tube per whole route the haplotypes take.
  A band's share is a stat variable, as ggplot2's `after_stat()`. A folded
  graph is drawn `identity`
- **Fields are columns.** A channel's `field` names a column of the tables
  core hands ggbandage, so an R user maps the same word with `aes()`. Nodes:
  `node`, `order`, `depth`, `length`, `rank`, `position`, `frequency`,
  `lifted`. Links: `from`, `to`, `depth`, `skipped`, `lifted`. Lanes: `walk`,
  `lane`, `pass`, `slot`, `progress`, `position`
- **Scale types** add `sqrt`, whose default domain centres on the
  length-weighted mean depth. A width scale draws zero as a hairline beneath
  its range
- **Core's schemes** are `rainbow` (the reference ramp, red to magenta),
  `wheel` (Bandage's whole hue circle, which its by-order colouring took),
  `random` (a hash of the value, stable across cuts, where an ordinal scale
  deals by arrival), `rank`, `depth` and `length`, each its own gradient, and
  the walk families `grey`, `blue`, `red`, `purple`, `green` and `orange`. Each
  family runs between two hues mixed in oklab, so the names stay core's beside
  ColorBrewer's one-hue `blues` and `reds`. A scheme may take Vega-Lite's
  `{ name, extent }`, as walks lifted together split a family's ramp
- **`invalid`** paints what a field has no value for, as ADR-240 rules: an
  off-reference node under `position`, an unranked one under `rank`. `unknown`
  is a value outside the domain
- **`position` is an interval field**, painted along a node from its start to
  its end
- **`lightness`** is a graph channel: a colour mixed toward the paper and kept
  opaque, as a collapsed site pales past its shortest haplotypes. `opacity` is
  the fade of what no lifted walk takes, by `lifted`
- **Walk colours are assigned across the list**: the resolver fills each
  `walks[]` entry's colour from the others, as one walk alone shades along
  itself and walks lifted together take a family each
- **`legend`** adds `placement: 'column'` beside ADR-272's positions, and the
  graph key's `compact` and `counts`
- **`hover`** stays the plugin's word for what the pointer lights. There is no
  display word for it, and ADR-238 refused `condition`
- **`rows`** follows ADR-257: `kept` takes `lifted` beside row names, `sort`
  takes `shared`, and `show` draws walk rows as a panel under a node layout.
  `ribbons` and `blocks` are the rows' own parts
- **`facet`** splits a node layout by `walk` or `sample`, each panel laid out
  on its own, and sections walk rows by a sample table column. `columns` is the
  graph's, as `facet_wrap(ncol =)`
- **View state stays outside the spec**: the pan, zoom, selected node and
  picked walk travel beside it in a link, as a session holds view state beside
  a display's config. Each host keeps its own: core's figure takes a transform
  (`scaleX`, `scaleY`, `translateX`, `translateY`), and BandageJS's link the
  layout point at the pane's centre and the zoom, which hold across window
  sizes
- **Old spellings**: a spec, a link and a figure spec are refused, each old
  key named with its new path. Saved state other people open, a session or a
  config, is lifted to the new spelling (ADR-171); one reader's own saved
  preferences may start over instead

## Rejected

| Proposal | Why not |
| --- | --- |
| Nodes' channels at the top level | Every layer inherits a top-level encoding, in Vega-Lite and ggplot2 alike |
| `size` for a node's width, `size.links` for a link's | `size` is a point's diameter (ADR-240); both are lines |
| `value` as the top of a width scale | A written field paints and `value` is a constant (ADR-241); the top is `scale.range` |
| A `layers` map of on/off switches | It mixed overlays, labels, a level-of-detail filter, panels and marks; tubemap-core's `layers` are layers |
| `encoding.site` | A part-qualified channel (ADR-238); sites are a part |
| `stat: 'coarsen'` for bands, `coarsenTubeMap` for the fold | One word named a stat in tubemap-core and a fold in bandage-core; the stat is `band` and the fold is `fold` |
| `drawing: 'threads'`, `tubes.fold`, `sites: 'collapsed' \| 'open'` | Three spellings of one fold and its options; a step of `transform` states them once |
| `data.resolution` for the fold to threads | The fold runs on the graph read, not on how finely it is read |
| `encoding.width` for a line's width | Lines widen by `strokeWidth` (ADR-240) |
| `walks` as the node width field | It was depth by another name: both widths read one number, under different scales |
| jbrowse's `blues` and `reds` for the walk families | ColorBrewer's draw from white in one hue; the families' second hue is how a walk reads in hue as well as lightness |
| Sharing `@jbrowse/core`'s scale code | It brings MUI and rxjs, which the CLI and the R bundle cannot take; core holds a scale module of its own in this vocabulary, as react-msaview does |
| Abbreviated link parameters | A BandageJS address states the spec whole, in the hash where it grows long |
| Reading old spellings quietly | A frozen slot dropped an unknown key without a word; a spec or link names each old key's new path, and a shared session or config is lifted |

## Consequences

- bandage-core's next major holds the grammar (`src/grammar/`), a scale module,
  the field columns and a renderer drawn from the resolved spec. `FigureSettings`
  and its flat fields go
- The graph plugin's frozen slots become closed schemas built from core's
  tables and display-kit's colour builders, whose scheme list takes core's
  schemes. Its old slots are retired (ADR-171)
- BandageJS drops its flat settings, query parameters and stored settings
- ggbandage's `autoplot()` maps fields with `aes()` and a scale per core
  scheme, and `bandage_spec()` writes a plot back as a spec
- The graph display's schema joins the spelling rulings once its slots are
  closed, so a word it shares with the other displays is held to theirs
