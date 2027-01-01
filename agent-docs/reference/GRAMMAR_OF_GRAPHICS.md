---
name: grammar-of-graphics
description: Where does each stage of the grammar of graphics live, which rules govern how far it goes, and which features were declined? Read first when changing what a track draws, or proposing a channel, scale kind or transform step.
kind: spec
---

# The grammar of graphics

Every display's appearance settings are a few config objects, spelt as Vega-Lite
spells them, that every surface reads. `LinearMarkDisplay` (`plugins/marks`)
speaks all of it; every other display keeps its own fetch, layout and domain
actions and shares the parts. `node scripts/printConfigSpellings.ts` prints every
word and the paths it sits under, with the ruling on each path that differs
between displays (`scripts/configSpellingRulings.ts`). The ADR index names the
decisions.

| Stage | Where it lives |
| --- | --- |
| Plot, the display's grammar settings together | `packages/core/src/configuration/plot.ts`, `PlotDialog` (display-kit) |
| Data | `getFeaturesArray` / `getFeatureTable` |
| Filter | `fieldPredicateConfigSchema.ts` (display-kit), `compilePredicates` (core). Predicates cross to the worker plain, as `FieldPredicate[]`, and the worker compiles them once per fetch. A list value is a set of members: an entry's positive tests hold on one member, `noneOf` on none |
| Transform | `TransformStep` (`markEncodingTypes.ts`), `runTransforms` (core) |
| Color | `colorConfigSchema.ts`, `colorEncodingOf`, `ColorWritesMixin`, `ParkedColorMixin`, `colorByMenu.ts` (display-kit) |
| Value scale | `yChannelConfigSchema.ts`, `ScoreScaleMixin`, `scoreMenuItems.ts` (wiggle-core) |
| Encode | `encodeFeatures` (`markEncoding.ts`), the `CoreGetEncodedLayers` RPC |
| Mark | `defineMark`, `createMarkBackend` (`packages/render-core/src/marks/`) |
| Guide | `LegendMixin`, `valueScales`, `DisplayChrome` |
| Layer | `marks[]` |
| Facet | `facetConfigSchema.ts`, `FacetWritesMixin`, `HiddenGroupsMixin`, `groupByMenu.ts` (display-kit), `groupKeyComparator` (core) |
| Rows | `rowsConfigSchema.ts` (display-kit), `TreeSidebarMixin`, `RowHeightMixin`, `rowArrangementMenuItem.ts` (tree-sidebar) |
| Coordinates | the linear view, and the circular view as a stage over it |

## Four rules for how far to take it

**1. The parser's output is the data.** The grammar reads each record where the
parser left it (bbi's typed arrays, a BAM record's bytes, vcf-js's variant)
through a reader resolved once per region. The GPU instance buffer is the one new
representation, and any other copy needs a reason the drawing gives. ADR-152
found that every measured refusal to move a display onto the encoder blamed the
per-row feature object, never the rule. The remaining copies are
[copies-between-each-parser-and-its-instance-buffer](../ideas/waiting-on-a-number/copies-between-each-parser-and-its-instance-buffer.md).

**2. One object per concept, and every surface reads it.** Color, the value
scale, the facet and the transform step are one object each (ADR-131, 135, 142,
150, 153): painter, uniforms, legend, axis, menu, dialog, validator, SVG export
and hit test all derive from it. A display that spells one of those concepts its
own way is the finding. Text follows it in typography only: `FloatingText` and
`SvgHaloText` are the one emit, and placement stays each display's (ADR-162). A
settings bag, a share link, a session spec and a track edit write a channel
object whole, never member by member (ADRs 215, 236).

**3. Generality resolves before the loop.** A shape composes its scale at
`gen:shaders` (ADR-095), a field name becomes a direct read before the walk, a
domain rides a uniform, and a lane nobody asked for is never allocated. A
declared form must land at 1.00x the hand-written path or better.

**4. A track stays its format, and the grammar supplies its parts.** The grammar
converges the parts every display shares, not the displays (ADR-091): a display
becomes a mark-display subtype only when its whole picture is a plot, as
Manhattan is (ADRs 178, 199, 261). A new mark
or channel arrives when it retires a hand-written spelling somewhere.
`MultiQuantitativeTrack`, `GWASTrack` and `GCContentTrack` are role bundles (a
guesser name carrying which display leads and its `displayDefaults`); the rule
refuses a channel hidden inside a track type, which a bundle of defaults does not
carry.

**Color stays each mark's.** Scale members on each mark's `encoding.color` are
Vega-Lite's own spelling, and a display-level `scales.color` would be a second
spelling. Plasma and turbo are not among the named ramps (plasma reads as
magma's sibling, turbo is not perceptually uniform). On HicColor and LDColor
an unset `reverse` turns round the four sequential ramps dark at their low end,
viridis, magma, inferno and cividis (`darkAtLowEnd`, `matrixColorEncodingOf`),
since such a ramp paints every sparse cell a dark speck. The list is named, not
measured: a luminance test also reversed every diverging ramp, whose light color
is its middle. An unset color is the display's `unsetColor`, never written into
the config (ADR-265). A constant's key entry is `{ value, name }`, not
Vega-Lite's `datum`: `datum` would put a data value through the scale, so a
named constant would need a scale beside it to say its color, where `name`
leaves the color in `value` and the text in one member, as `scale.names` holds
a scaled value's. Constants sharing a `name` share the entry.

## The facet stage

**A `sort` orders and never decides which sections exist**, so no worker request
carries one and a reorder refetches nothing. Every `rows.sort` (`rowSort`,
ADR-157), the multiway lanes' included, every `facet.sort` and the legend order
are that one rule (`groupKeyComparator`). Past the `sort` list, values found on
features follow sorted, since the order they arrive in changes with the region,
while rows a source lists keep its order (`arrangeRows`), since a
phylogeny's leaf order and a file's sample order mean something; where a
supplied tree arranges the rows, the `sort` list turns it (`rotateTree`).

Declined: track- or view-level facets, and a free y per section.

## The encoder's silent rules

- **Which color scale kind comes from `scale` alone**, never from the data: a
  `field` with no `scale` is categorical whatever `range` lists. Color resolves in
  one place per cardinality and the legend reads the same table.
- A mark's `encoding.y` names a field read through the display's one value scale,
  which never crosses the wire, or the fetch would key on the axis.
- `bin` writes over `start` and `end` on purpose. An `aggregate` with empty
  `groupby` takes the edges of the last `bin`; a mark with empty `encoding.row`
  reads the field the last `pileup` wrote, unless an `aggregate` or `coverage`
  after it made features from nothing (`layerFeatures`).
- A `bin` by `field` counts a boundary-crossing feature where its `field` falls,
  as `make-density` does.
- `step: "auto"` resolves before the RPC and is keyed into the fetch (ADR-117).

## Gaps against the grammar

- **`stack` is declined, and so is the min-to-max range bar `y2`.** The stacked
  histogram was built and declined on its captures; the mirror (two bars, a
  `formula` negating one) and the rows form draw today. Don't re-propose either.
  A genotype share band over the variant rows was built and removed too (ADR-206).
- **`fold` is absent.** A frequency per population stored as one INFO field
  per group goes through bcftools to a bigWig per group, drawn as multi-wiggle
  rows (ADR-206).
- **`sample` is absent.** A BigWig's summary tiers are the adapter's
  (ADR-123), and `bin` takes `step: "auto"` (ADR-117). `window` counts its
  `frame` in rows of a group in start order, so its moving average runs over a
  fixed number of sites. Under a `line`, a fetch reads past the span it loads by
  the frame the rows that region holds span (`windowPadBp`). A region's first
  fetch, or one after an edit to the line's steps or a zoom that changes its bin
  width or summary tier, holds no row to measure and reads no further. Over a
  BigWig read at a summary tier a row is a tier bin, so the frame's reach in
  bases follows the zoom there.
- **Scale resolution across layers: y never resolves independently.** Every
  drawing mark folds into the display's one y scale, which withdrew
  `resolve: 'independent'` (ADR-141). Two marks with open ramps over one field
  union nothing: the domain is a uniform each mark's shader reads off its own
  loaded values, so sharing it is a rendering change to measure.
- **No conditional encoding.** Hover and selection are a guide over the painting,
  not a `condition` on a channel
  ([ADR-110](../architecture-decision-records/adr-110-a-display-declares-what-is-highlighted.md)):
  an in-shader predicate would make the Canvas2D fallback repaint the whole
  display per mousemove.
- **A quantitative heatmap's ramp reads the y scale.** Under the
  quantitative display's `rect` nothing sits on y, and the ramp's ends,
  placement, fence and share are still `encoding.y.scale`'s: the plotted
  value has one scale whichever mark places it, so a Plot type switch keeps
  a pinned range (ADR-251). Don't re-propose a color-owned domain there.
- **No per-layer data on the mark display, and no `lookup` join.** No measurement
  backs it, and each source multiplies the refName renaming, byte gate and zoom
  range a display runs once today. It reopens when a named plot needs two files
  in one display. The multi-way display's lanes already read a source per layer
  (ADR-180): the row facet's value, `{assembly}`, picks each lane's track.
  ADR-245 declines drawing one track's rows on another's transcripts.
- **No clustering step or clustering recipe.** `rows.sort` and `rows.tree` hold
  an arrangement, and a clustering run, R or an agent computes it
  ([ADR-309](../architecture-decision-records/adr-309-the-grammar-holds-a-row-arrangement-and-an-operation-computes-it.md)).
- **Fewer channels.** `opacity` and `angle` are uniforms, not channels, because
  shapes compile from hand-written Slang (ADR-095); `opacity` also breaks the
  Canvas2D painters' color batching. The alignments quality fade is
  `pileup.mismatches.encoding.opacity` over `baseQuality` (ADR-240), whose
  linear scale folds into four uniforms of mismatch.slang. A sub-pixel mark's
  low-frequency fade has no setting: a read-count floor in the worker decides
  it, not a scale
  ([ADR-300](../architecture-decision-records/adr-300-a-read-count-floor-decides-a-sub-pixel-mark.md)).
  `encoding.size` maps a width through the `size` lane on the link alone
  ([ADR-163](../architecture-decision-records/adr-163-a-link-is-a-mark-and-the-arc-plugin-is-gone.md)).
  An area mark waits on `y2`; the line is a mark
  ([ADR-184](../architecture-decision-records/adr-184-a-line-is-a-mark.md)).
  The hover's name line is a display-level `tooltip` part, `{ show, field }`,
  not a per-mark channel
  ([ADR-267](../architecture-decision-records/adr-267-the-mark-tooltip-names-the-feature-from-a-lane-the-worker-fills.md)).
- **No ordinal x**, until a declared plot wants equal-width columns. LD and the
  multi-sample matrix draw one column per variant under one `variantLayout`
  slot;
  [a-distribution-plot-needs-x-to-be-a-value](../ideas/waiting-on-a-call/a-distribution-plot-needs-x-to-be-a-value.md)
  is its value-x sibling.
- **Typed tables cover MAF and BigWig alone** (`getFeatureTable`). BAM/CRAM,
  VCF and bigBed wait on a declared plot over one being slow on real data.

## Where a proposal lands

A transform needs a `marks` config that wants it, not a display whose code it
resembles (ADR-118); a new shape clears ADR-040's bar with two consumers. A
display that wants the encoding for a meaning it cannot say hands the encoder a
reader and says so at the call. Anything that composes a display stack from a
declaration is what ADR-091 measured and refused.

Refused on measurement: one rule-coded Canvas2D walker painting every box shape
(slower than the hand painters), and one `place` call per instance shared by
paint, ink and hit (TurboFan inlines no callee past its bytecode budget;
`placeWalkers.bench.ts`). Writing the generated twins' arithmetic into `place` is
the hand transcription ADR-051 rejects.
