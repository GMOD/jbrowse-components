---
name: grammar-of-graphics
description: Where does each stage of the grammar of graphics live and which decisions hold it, which rules govern how far it goes, and which features were declined? Read first when changing what a track draws, or proposing a channel, scale kind or transform step.
kind: spec
---

# The grammar of graphics

Every display's appearance settings are a few config objects, spelt as Vega-Lite
spells them, that every surface reads. `LinearMarkDisplay` (`plugins/marks`)
speaks all of it; every other display keeps its own fetch, layout and domain
actions and shares the parts. Every word and the paths it sits under are
[CONFIG_SPELLINGS.md](CONFIG_SPELLINGS.md); the encoder's traps are
[MARK_ENCODING.md](MARK_ENCODING.md).

| Stage | Where it lives | Decisions |
| --- | --- | --- |
| Plot, the display's grammar settings together | `packages/core/src/configuration/plot.ts`, `PlotDialog` (display-kit) | [204](../architecture-decision-records/adr-204-every-display-edits-its-grammar-settings-as-one-plot.md), [215](../architecture-decision-records/adr-215-rows-and-color-write-whole-on-every-display.md), [236](../architecture-decision-records/adr-236-a-track-edit-stores-a-channel-whole.md) |
| Data | `getFeaturesArray` / `getFeatureTable` | [191](../architecture-decision-records/adr-191-the-mark-pipeline-runs-over-tables.md), [193](../architecture-decision-records/adr-193-an-adapter-answers-the-mark-pipeline-its-typed-arrays.md) |
| Filter | `fieldPredicateConfigSchema.ts` (display-kit), `compilePredicates` (core) | [218](../architecture-decision-records/adr-218-the-read-filter-and-row-groups-are-typed-objects.md), [232](../architecture-decision-records/adr-232-a-predicate-lives-where-what-it-selects-lives.md), [238](../architecture-decision-records/adr-238-every-display-speaks-vega-lite.md) |
| Transform | `TransformStep` (`markEncodingTypes.ts`), `runTransforms` (core) | [112](../architecture-decision-records/adr-112-a-layer-owns-its-transform-and-its-zoom-range.md), [150](../architecture-decision-records/adr-150-a-transform-step-is-one-schema-per-type.md), [173](../architecture-decision-records/adr-173-a-step-names-the-channel-its-output-feeds.md), [190](../architecture-decision-records/adr-190-the-maf-display-stays-off-the-feature-steps.md), [197](../architecture-decision-records/adr-197-a-bin-cuts-an-interval-at-its-edges.md) |
| Color | `colorConfigSchema.ts`, `colorEncodingOf`, `ColorWritesMixin`, `ParkedColorMixin`, `colorByMenu.ts` (display-kit) | [131](../architecture-decision-records/adr-131-a-categorical-channel-is-one-config-object.md), [135](../architecture-decision-records/adr-135-the-color-objects-share-one-shape-and-a-preset-is-a-field.md), [151](../architecture-decision-records/adr-151-a-channels-scale-is-spelt-as-scales-y-spells-one.md), [153](../architecture-decision-records/adr-153-every-display-resolves-its-color-through-one-function.md), [166](../architecture-decision-records/adr-166-an-identity-scale-names-the-colors-a-file-carries.md), [202](../architecture-decision-records/adr-202-every-mark-color-resolves-on-the-main-thread.md), [205](../architecture-decision-records/adr-205-a-categorical-color-is-dealt-once-on-first-sight.md), [223](../architecture-decision-records/adr-223-a-color-object-takes-two-writes-and-applyplot.md), [233](../architecture-decision-records/adr-233-a-categorical-deal-keeps-the-colors-on-screen-apart.md), [241](../architecture-decision-records/adr-241-a-color-object-is-unset-a-value-or-a-field.md), [243](../architecture-decision-records/adr-243-a-mark-paints-a-files-own-colors-through-an-identity-key.md), [265](../architecture-decision-records/adr-265-the-multi-row-display-draws-what-its-config-states.md) |
| Value scale | `yChannelConfigSchema.ts`, `ScoreScaleMixin`, `scoreMenuItems.ts` (wiggle-core) | [097](../architecture-decision-records/adr-097-the-y-channel-shares-its-scale-and-not-its-anchor.md), [124](../architecture-decision-records/adr-124-the-score-axis-autoscales-over-what-is-loaded.md), [141](../architecture-decision-records/adr-141-one-y-scale-the-displays.md), [142](../architecture-decision-records/adr-142-one-value-scale-object.md), [179](../architecture-decision-records/adr-179-an-open-scale-end-follows-one-quantile.md), [182](../architecture-decision-records/adr-182-an-axis-reaches-0-unless-its-scale-says-otherwise.md) |
| Encode | `encodeFeatures` (`markEncoding.ts`), the `CoreGetEncodedLayers` RPC | [095](../architecture-decision-records/adr-095-a-shape-composes-a-scale-at-compile-time.md) |
| Mark | `defineMark`, `createMarkBackend` (`packages/render-core/src/marks/`) | [106](../architecture-decision-records/adr-106-a-display-declares-its-marks.md), [159](../architecture-decision-records/adr-159-a-mark-is-spelt-as-vega-lite-spells-one.md), [162](../architecture-decision-records/adr-162-a-text-mark-is-a-dom-layer-placed-by-one-rule.md), [163](../architecture-decision-records/adr-163-a-link-is-a-mark-and-the-arc-plugin-is-gone.md), [184](../architecture-decision-records/adr-184-a-line-is-a-mark.md), [222](../architecture-decision-records/adr-222-sashimi-arcs-are-link-marks.md), [225](../architecture-decision-records/adr-225-read-connectors-are-a-connector-mark.md) |
| Guide | `LegendMixin`, `valueScales`, `DisplayChrome` | [108](../architecture-decision-records/adr-108-a-display-declares-its-color-scales.md), [109](../architecture-decision-records/adr-109-a-display-declares-its-value-scale.md), [110](../architecture-decision-records/adr-110-a-display-declares-what-is-highlighted.md), [136](../architecture-decision-records/adr-136-a-legend-follows-its-scale-and-a-color-slot-is-a-color.md) |
| Layer | `marks[]` | [112](../architecture-decision-records/adr-112-a-layer-owns-its-transform-and-its-zoom-range.md), [117](../architecture-decision-records/adr-117-the-density-tier-is-a-mark-layer.md), [180](../architecture-decision-records/adr-180-a-multiway-lane-is-a-layer-list-under-its-frame.md) |
| Facet | `facetConfigSchema.ts`, `FacetWritesMixin`, `HiddenGroupsMixin`, `groupByMenu.ts` (display-kit), `groupKeyComparator` (core) | [130](../architecture-decision-records/adr-130-a-facet-is-the-displays-and-splits-before-each-layers-steps.md), [131](../architecture-decision-records/adr-131-a-categorical-channel-is-one-config-object.md), [237](../architecture-decision-records/adr-237-a-facet-takes-two-writes.md), [247](../architecture-decision-records/adr-247-a-facet-on-a-row-attribute-bands-the-rows.md) |
| Rows | `rowsConfigSchema.ts` (display-kit), `TreeSidebarMixin`, `RowHeightMixin`, `rowArrangementMenuItem.ts` (tree-sidebar) | [157](../architecture-decision-records/adr-157-a-row-displays-arrangement-is-the-rows-config-object.md), [160](../architecture-decision-records/adr-160-a-rows-color-is-one-categorical-channel-on-the-row-axis.md), [165](../architecture-decision-records/adr-165-the-row-axis-rides-a-table-the-vertex-stage-samples.md), [207](../architecture-decision-records/adr-207-a-rows-color-resolves-once-and-shows-beside-its-label.md), [239](../architecture-decision-records/adr-239-a-row-palette-deals-in-source-order.md), [257](../architecture-decision-records/adr-257-the-row-axis-owns-its-settings.md), [260](../architecture-decision-records/adr-260-row-annotations-are-color-columns-beside-the-row-labels.md), [278](../architecture-decision-records/adr-278-a-copy-of-the-window-draws-as-its-own-lane.md) |
| Coordinates | the linear view, and the circular view as a stage over it | [119](../architecture-decision-records/adr-119-the-circular-view-is-a-coordinate-stage-over-the-linear-displays.md), [177](../architecture-decision-records/adr-177-a-chord-is-a-mark-under-the-circles-polar-stage.md) |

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

**Unity is that rule held over every surface, not fewer display types**
(Colin). A display becomes a mark-display subtype only when
its whole picture is a plot, as Manhattan is (ADR-178); alignments, canvas,
Hi-C, MAF (ADR-199), variants (ADR-261) and the comparative displays hold fetch
policy, layout memory and domain actions a plot does not. Their domain actions
stay theirs.

**3. Generality resolves before the loop.** A shape composes its scale at
`gen:shaders` (ADR-095), a field name becomes a direct read before the walk, a
domain rides a uniform, and a lane nobody asked for is never allocated. A
declared form must land at 1.00x the hand-written path or better.

**4. A track stays its format, and the grammar supplies its parts.** The grammar
converges the parts every display shares, not the displays (ADR-091). A new mark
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
the config (ADR-265).

## The facet stage

**A `sort` orders and never decides which sections exist**, so no worker request
carries one and a reorder refetches nothing. Every `rows.sort` (`rowSort`,
ADR-157), the multiway lanes' included, every `facet.sort` and the legend order
are that one rule (`groupKeyComparator`). Past the `sort` list, values found on
features follow sorted, since the order they arrive in changes with the region,
while rows a source lists keep its order (`arrangeRows`), since a
phylogeny's leaf order and a file's sample order mean something; where a tree
describes the rows, the `sort` list rotates it (`rotateNewickByDomain`).

Declined: track- or view-level facets, and a free y per section.

## Gaps against the grammar

- **`stack` is declined, and so is the min-to-max range bar `y2`.** The stacked
  histogram was built and declined on its captures; the mirror (two bars, a
  `formula` negating one) and the rows form draw today. Don't re-propose either.
  A genotype share band over the multi-sample variant display's rows was built
  and removed too
  ([ADR-206](../architecture-decision-records/adr-206-a-row-display-summarizes-its-rows-in-a-frequency-band.md)).
  A weighted depth per bin is declarable with a `bin` over `fields` and a
  weighted `aggregate`
  ([ADR-197](../architecture-decision-records/adr-197-a-bin-cuts-an-interval-at-its-edges.md)).
- **`fold` is absent.** A frequency per population stored as one INFO field
  per group goes through bcftools to a bigWig per group, drawn as multi-wiggle
  rows (ADR-206).
- **`sample` is absent.** A BigWig's summary tiers are the adapter's
  (ADR-123), and `bin` takes `step: "auto"` (ADR-117). `window` counts its
  `frame` in rows of a group in start order, so its moving average runs over a
  fixed number of sites. Over a BigWig read at a summary tier
  a row is a tier bin, so the frame's reach in bases follows the zoom there.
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
- **Fewer channels.** `opacity` and `angle` are uniforms, not channels, because
  shapes compile from hand-written Slang (ADR-095); `opacity` also breaks the
  Canvas2D painters' color batching. The alignments quality fade is
  `pileup.mismatches.encoding.opacity` over `baseQuality` (ADR-240), whose
  linear scale folds into four uniforms of mismatch.slang;
  `pileup.fadeLowFrequency` stays a boolean, since depth and zoom set its
  ramp. `encoding.size` maps a width through the
  `size` lane on the link alone
  ([ADR-163](../architecture-decision-records/adr-163-a-link-is-a-mark-and-the-arc-plugin-is-gone.md)).
  An area mark waits on `y2`; the line is a mark
  ([ADR-184](../architecture-decision-records/adr-184-a-line-is-a-mark.md)).
  The hover's name line is a display-level `tooltip` part, `{ show, field }`,
  not a per-mark channel
  ([ADR-267](../architecture-decision-records/adr-267-the-mark-tooltip-names-the-feature-from-a-lane-the-worker-fills.md)).
- **A band is one config object**
  ([ADR-231](../architecture-decision-records/adr-231-an-alignments-band-is-one-config-object.md),
  [ADR-272](../architecture-decision-records/adr-272-an-arc-band-sits-above-over-or-below-coverage.md)):
  `show` and `height`, and `placement` where the band has one, each meaning the
  same in every band. `show` toggles a band, a layer or part of a mark, or the
  arcs' context pairs, and nothing else.
- **`encoding.y.rules` draws fixed lines.** A `rule` layer with a constant `y`,
  taking a zoom range and a per-row value, waits on a plot that needs either;
  the CNV figures carry no reference line, since their keys name the level.
- **One checker per display, `configProblemsOf(conf)`, answers both Edit plot
  and the corner chip.** The base runs `schemaPlotProblems`, the rule `jbrowse
  validate` runs offline; a display's own rules stay out of `jbrowse validate`,
  which reads data and not code. `liveNotices` adds what only loaded data can
  say.
- **No ordinal x**, until a declared plot wants equal-width columns. LD and the
  multi-sample matrix draw one column per variant under one `variantLayout`
  slot;
  [a-distribution-plot-needs-x-to-be-a-value](../ideas/waiting-on-a-call/a-distribution-plot-needs-x-to-be-a-value.md)
  is its value-x sibling.
- **Typed tables cover MAF and BigWig alone** (`getFeatureTable`). BAM/CRAM,
  VCF and bigBed wait on a declared plot over one being slow on real data.
  ADR-152 re-measured both and found the per-row `Feature` was the cost: the
  `pileup` step runs 4.35x<!--m:column-kernels.pileup-pileup.vsBase--> the
  layout building a `SimpleFeature` per read, and
  1.22x<!--m:column-kernels.pileup-pileup-columns.vsBase--> over typed
  columns.

## Where a proposal lands

A new channel or scale kind is the encoder's (`markEncodingTypes.ts`) and needs a
shape, or a layer as the text mark is, that reads it. A new guide is a hook on the
mixin that owns the scale and a placement in the two shells. A transform is a
`type` on `StepSnapshot` and on `TransformStep`, an arm in `runTransforms`, a
member of the `MarkTransform` union and an arm in `stepsOf`, which a test and the
compiler refuse to let disagree (ADR-150). It needs a `marks` config that wants
it, not a display whose code it resembles (ADR-118). A new shape clears ADR-040's
bar with two consumers. A display that wants the encoding for a meaning it cannot
say hands the encoder a reader and says so at the call.
Anything that composes a display stack from a declaration is what ADR-091
measured and refused.

Two Canvas2D painting designs are refused on measurement: one rule-coded walker
painting every box shape ran slower than the hand painter, and one `place` call
per instance writing the box that paint, ink and hit all read lost to a per-shape
copy, because TurboFan inlines no callee past its bytecode budget. A box shape
places each instance through module-level x and y functions over the generated
twins; writing the twins' arithmetic into `place` is the hand transcription
ADR-051 rejects. `packages/render-core/benches/placeWalkers.bench.ts` holds each
port to the painter it retired.
