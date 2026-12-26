---
status: Accepted
summary: "Every display's settings take Vega-Lite's words and shapes over its own hand-written pipeline: one predicate list replaces the filter families, one `encoding` channel object replaces the color variants and `scales.y`, and a part turns off through `show`."
---

# ADR-238: Every display speaks Vega-Lite

## Status

Accepted (2026-10-20). `scripts/printConfigSpellings.ts` prints the spellings in
force. The alignments stage is ADR-240 and the row axis ADR-257.

## Context

An inventory found about 18 color-object variants, each with its own `scale`
vocabulary, and seven filter families (`minMapq`, `minIdentity`,
`maxMissingness`, `threshold`, `only`, `exclude` among their words). One concept
had several names, and one word several meanings. ADR-091 refused composing a
display's code from a declaration and ADR-118 priced a generic `pileup` step at
4.23x; both constrain the structure and neither the words.

## Decision

**The vocabulary is Vega-Lite's; the engine stays each display's.** A display
resolves a spec before its loop into the typed reads, uniforms and lanes it
already uses. A spec writes composition (`layer`, `transform`) only where the
display composes. Elsewhere a band or part is a named noun whose members use the
same vocabulary.

- **A part, sub-layer or guide turns off through `show`**, so it keeps its other
  settings; channels sit under `encoding`, inside a named part too.
- **A threshold for drawing a layer's records is that layer's `filter`.**
  `coverage.alleles.filter` is not the display-wide `filter.alleles`
  [ADR-232](adr-232-a-predicate-lives-where-what-it-selects-lives.md) rejected.

### Predicate

`{ field, equal | lt | lte | gt | gte | range | oneOf | valid }`, a `filter`
list being the AND of its entries.

- A written list merges with a display's declared defaults by field: an entry
  replaces its field's defaults, and a bare `{ field }` removes them.
- A comparison on a missing value (`isMissing`) is false; `valid: false` selects
  the missing.
- A list value is a set of members, a scalar a set of one, its missing members
  dropped; an empty set is the missing value. An entry's `equal`, `oneOf` and
  bounds hold when one member passes them all, so `gte` and `lte` in one entry
  bound one value, while two entries may each hold on a different member.
  `noneOf` holds when no member is listed, the complement of `oneOf`, as jexl's
  `!=` is of `==`. No operator tests the whole list (MongoDB's implicit any,
  `$nin` and `$elemMatch` within one entry).
- `range` is a load-time lift to `gte` and `lte`. An entry whose every test is
  `null` or unknown (R's `NA`, a later release's operator) loads as no entry.
- A derived table's rows are named by namespace (`junction.reads`,
  `connection.reads`).
- jexl stays the slow path.

### Channel

`{ value | field, scale, sort, legend | axis }` serves `color`, `opacity`,
`size`, `strokeWidth`, `shape` and the positional channels.

- No scale declares `clamp`: every scale holds a value past its domain at the
  nearer end of its range (ADR-179).
- On an ordinal scale `unknown` paints the values `domain` leaves out; `invalid`
  paints a feature with no value, under every scale a field paints through.
- On a ramp, `names` names the two ends, in place of the ends' numbers in the
  key. Names follow the values, so `reverse` turns colors and not names.
- `scale.share` unions a domain across tracks.
- A threshold takes at most eight cuts, the shader's cap. MAPQ is a threshold
  over `[1, 10, 30, 255]`, so 255 is a value with its own bin.
- A constant compiles to a uniform, and no channel adds a lane.

### `encoding.y`

- It holds `scale`, `axis` and `rules`, plus `field` on wiggle and MAF. A mark
  names its own `y` field and keeps no scale. Colin chose this over
  [ADR-141](adr-141-one-y-scale-the-displays.md)'s `scales.y`.
- `scale.fenceQuantile` is the outlier fence, which stops an extreme at twice
  the span its quantile draws (ADR-208); a ramp's `scale.domainQuantile` clips
  at the quantile itself.
- Writes merge by member on `encoding.y`; a color, shape or size writes whole.
- The tables' `type`, `scaleType` and `symlogConstant` are the R contract and
  keep their names.
- A lift to an undeclared key drops silently, so every `scales` lift targets the
  moved path in the commit that moves its display.

### Feature, multi-way and comparative displays

- **Labels are parts** (`labels: { name, description, subfeatures }`), each with
  `show` and the `field` it reads. A bare string is `name`'s field;
  `subfeatures` takes no shorthand, which would read `'below'` as a field.
- The label density gate always runs at fixed thresholds
  (`MAX_LABEL_FEATURE_DENSITY`, `MAX_DESCRIPTION_FEATURE_DENSITY`).
- `tooltip.field` replaces `mouseover`, which lifts permanently.
- `transcripts.mode: 'representative'` draws the first isoform by
  `transcripts.sort`; the mode was a top-level `geneGlyphMode` until
  2026-12-14, and that spelling lifts permanently, as jb2hubs links write it. `utrs.encoding.color` is a constant or a jexl value.
- The multi-way strand split is the only layout, and its ticks are `axis.show`.
- `link` is one mark for ribbons, dotplot segments and chords; `interpolate` is
  the one curve word. A chord's `mark.depth` is larger for more curve.
- `data.resolution` is one concept, how finely the data is read, in each
  family's unit: synteny's stored tier, wiggle's points per pixel, Hi-C's
  binsize steps.
- `indels: { encoding: { opacity: { value: 0 } } }` leaves indels as gaps.

The terms are ideal grammar-of-graphics ones rather than house ones, elegance
over a maze of booleans and flags, with speed the one extra constraint.

## Rejected

| Proposal | Why not |
|---|---|
| Bands as `vconcat`, the pileup as `dodge`, coverage as `bin` + `aggregate` chains | A user could not edit the chain and get what was written without a generic engine; ADR-118's 4.23x stands until re-measured on typed BAM rows |
| `condition` for hover and selection | A hover in render state repaints the whole pileup per mousemove on Canvas2D (ADR-110), and the synteny shade is a function of the base alpha |
| A part removed with `null` (Vega-Lite's `legend: null`) | `null` means "reset to the default" in every config write, and a part turned off by it loses its settings |
| A field-keyed filter map (`{ mapq: { gte: 20 } }`) | A record list names its parts and grows operators |
| `and`, `or`, `not`, `param` in the predicate | No display needs them, and a 5.0 host drops an unknown operator with a warning |
| `unknown` also painting a missing value, as d3's `ordinal.unknown` does | People look for features with no value, and Other hid them. `invalid` set to the `unknown` color still lumps them |
| Missing values passing comparisons | `gte: 0.9` would not mean at least 0.9 |
| `{ quantile: q }` as a y domain end | The fence is not a quantile: 0.99 on the axis would clip what the fence draws whole |
| `scale: 'none'` | A constant is `value` |
| Per-distinct-value evaluation of jexl | It needs structure read back out of jexl |
| `ribbon` and `cell` marks | `link` between intervals and a band-scaled `rect` say them |
| Separate `fetch` and `layout` bags | Vega-Lite puts these on `data` and the top level |
| `showOffscreenMates` as a clamped end | A clamped end cannot carry the click that navigates to the mate; it is the synteny view's `offscreen` part |
| `bridgeSkippedLanes`, `showIntraviewLinks`, implied UTRs as flags | One behaviour each |
| `tension` for the chord curve | It runs from a straight line to the full pull; the chord curve bows past straight and scales with chord length |
| `encoding.stroke` for the feature display's `connectorColor` | A field-mapped one needs a lane and a key nobody asked for, and nothing wrote the slot |
| `subParts`, or a per-feature `mark.height` callback | The coding-transcript glyph draws its own boxes, and `pileup.mark.height` takes no callback |
| A `maxDensity` member on each label part, or the two label thresholds as slots | A new `max*` word with no value for "always", and no config wrote the slots |
| `show: true \| false \| 'auto'` on a label part | `show` is a boolean on every part |
| `displayMode`'s presets as `mark.height` values, `collapsed` as a `layout` | `mark.height` is read by the worker, so a preset written as a height would refetch; the presets scale it on the main thread and also step the font size and padding |
| `containers` as `unnest` | Only the layout changes; filters, tables and counts see the same records |
| A flat `utrColor`, or `encoding.utrColor` | Flat, it is the one fill outside an `encoding`; under it, a part-qualified channel, which Vega-Lite never spells |
| `labels.subfeatures.filter` in place of `placement: 'auto'` | Labeling every part would take `[{ field: 'type' }]` |
| `encoding.y.scale.reverse` | No use case (Colin); 2-3 days across shaders, their twins, the axis and the band compare |
| A `view.*` predicate field replacing zoom and density gates | The label gate keeps gene names where genes alone are sparse, which one density cannot say; a mark keeps `minBpPerPx`/`maxBpPerPx` |
| `minWidthPx` as `minBandSize`, or a slot | Nothing wrote it; the floor is 1 px |
| A Vega-Lite word for the views' pixel launch keys (`spacingPx`, `minVisibleWidth`, dotplot `lineWidth`) | View state in sessions and share links; this settles display settings |
| A switch for splitting a lane's strands, or a `yOffset` channel | One layout reads better at every lane height it fits |
| The row sidebar's `axis` as Vega-Lite's `header` | `header` labels facet panels, and these rows are positions on one scale |
| `rows.labels` as `scale.names` | `names` runs parallel to a declared `domain`; rows have none |
| `tooltip` as `encoding.tooltip` | A channel cannot turn off, `null` resetting it |
| Vega-Lite's `href` channel, or a `formatDetails.href`, for a page a click opens | A shared session can set a track's config, so a click would send the record wherever its author chose. An embedding page opens its own from `onFeatureSelect` |
| Respelling `reverse`, `pos` or `unit` for appearing under two parents | Each parent's meaning is closed and distinct; `pos` is a 0-based locus as a region's `start` is |
| `height: { mode, max }` for `heightMode` and `growMaxHeight` | `height` is a v4 number every writer sets, and a sibling `growMaxHeight` survives a mode switch |
| `render.antialias` for `pileup.fadeLowFrequency` | It fades by the share of reads carrying a mark, a fact about the data. The slot itself went in ADR-300: the read-count floor is how the pileup draws |

## Consequences

- A field predicate compiles to one typed read and a compare, which jexl cannot;
  adjacent flag predicates fuse into one mask.
- `domain: null` is each display's own autoscale method, not one algorithm.
