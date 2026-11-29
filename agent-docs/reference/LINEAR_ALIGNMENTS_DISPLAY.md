---
name: linear-alignments-display
description: How is LinearAlignmentsDisplay put together, getter by getter? Which getter a setting invalidates, split segment colors, lanes, row caps, hit testing, band layout and the arc band. Read before touching its model, layout or overlays.
kind: spec
---

# LinearAlignmentsDisplay

`plugins/alignments/src/LinearAlignmentsDisplay/CLAUDE.md` points here. Bare
paths below are relative to `plugins/alignments/src/LinearAlignmentsDisplay/`.
Config spellings are [CONFIG_SPELLINGS.md](CONFIG_SPELLINGS.md)'s; the tier
rules are [FETCH_KEYS.md](FETCH_KEYS.md)'s. This doc keeps what is specific to
this display.

## Which getter decides what a setting invalidates

`rpcProps()` refetches, `groupLayoutContext` relayouts, `readColorContext`
rebakes read colors, `arcsByGroup` rebuilds arcs, `renderState` repaints. Tiers
2-5 are auto-wired by MobX; **tier 1 is manual**, the worker boundary defeating
tracking.

The first three tiers are also three TYPES — `WorkerPileupData` →
`LaidOutPileupData` → `PileupDataResult` — so a pass that reads a row cannot be
handed unlaid data and the worker cannot state a field it has no answer for.

**Chain mode is not a tier-1 setting.** The worker knows no chains;
`chainAttachment` joins chain identity across every region and lane
(`attachChainFields`), and `chainedByGroup` is the layout's input. So the pairs
toggle relayouts, and refetches only where chain mode drops a fetch input:
under a facet, whose unit it changes, and with soft clips shown or a tag sort,
which chain layout reads neither of (ADR-188).
`rawDataByGroup` stays chain-free: the arcs, junctions and a split view overlaying
the display read it and must not recompute on the toggle.

- **Never put a fetch-result derivative in `rpcProps()`** — infinite loop.
  `colorTagMap` is the canonical trap.
- **A color input in `groupLayoutContext` costs a full relayout** and loses both
  narrow upload paths (recolor, and arc-only), since layout allocates a fresh
  `readYs` the upload memo keys on. A value the layout only _sometimes_ spends
  goes in as a thunk.
- **Tier 4 repaints the whole canvas**, so per-mousemove and per-click state must
  not be there. Hover and selection are the chrome's highlight guide
  (`hoverInk`, `selectionInk`), never `renderState`.

## A split segment paints its own strand

`readChainHasSupp` is a **bitfield, not an enum** — `CHAIN_SUPP_PRESENT`
answers a chain-level question (is this molecule split), `CHAIN_SPLIT_*` a
per-mate one (how did this mate leave its own primary), and the two are
independent. Read them through `chainHasSupp` / `chainSplitKind`, never by
comparing the byte. Both come from the SA tags as well as the supplementary
records loaded, so a segment's color does not wait on its partners being
fetched; a supplementary's first SA entry is taken as its primary.

Under a color field whose `colorFieldDefs.ts` entry sets `orientation`, which
today is `insertSizeAndOrientation` alone, chain mode adds levels to the field:
a split mate's junction (`splitSameStrand`, and for an inversion the class
its connector paints, `splitInversionLL` / `splitInversionRR`, a tint of the
LL and RR pair colors, with `splitInverted` left for a mate whose junctions
name both classes or leave the chromosome, ADR-294), an unpaired split
segment's **own mapping strand** (`unpairedSplitReverse`,
`unpairedSplitForward`, painted `revStrand` / `fwdStrand`), an unmapped mate
and an interchromosomal mate. `encoding.color`'s `scale.domain`, `scale.range`
and `scale.names` reach all of them. Under every other field, and under a
constant, a read paints its field's value. Keep the level order in
`CHAIN_LEVELS`: a `range` or `names` with no `domain` indexes it by position.

**Don't bring back a per-molecule frame for the read fill.** A segment's color
against its molecule's orientation, settled by a vote across the chains on
screen, contradicted the arrowhead on about half the molecules and changed with
what was loaded;
[ADR-289](../architecture-decision-records/adr-289-an-unpaired-split-segment-paints-its-own-strand.md)
removed it and lists the frame variants it declined (an arrowhead that follows
the frame, a frame from the SA tag's aligned lengths).
[ALIGNMENTS_COLOR_PARITY.md](ALIGNMENTS_COLOR_PARITY.md) covers the color
vocabularies.

## The linked view derives its fill

`colorSetting` is `encoding.color` as the unit paints it
(`unitColorSetting`): under `unit: 'chain'`, a fill no field paints, plain or
a constant, with no `pileup.bases` layer drawn, paints by
`insertSizeAndOrientation`
([ADR-292](../architecture-decision-records/adr-292-the-linked-view-paints-a-plain-fill-by-insert-size-and-orientation.md)).
`writtenColor` is the channel as written, and every color write builds from
it.

- **Read the painted color through `colorSetting`, `colorEncoding` or
  `colorField`**, never `configuration.encoding.color`: the bake, the key,
  Color by's ticks and the tables host (which composes `configSlotViews`) all
  do. `configProblems` reads the slot as written, which is right for a
  problem with what the config says.
- **`setUnit` writes no color on entering.** Leaving drops a written
  `insertSizeAndOrientation`, which a session saved by the old toggle carries.

## A lane, not a group key

**`buildLanes` (lanes.ts) is where a group key becomes data** — the raw map, the
laid-out map, the junctions sides, and the collapse/override state, per lane, in
stacking order. The read-connection feeds join in `themed.sourceSections`, after
layout, because they are colored and the layout must not read the palette. A
`renderSections` entry IS its lane plus band geometry, so a consumer walking
sections has every per-lane answer in hand and none of them are optional. Don't
reach back into a by-key collection from a call site that already has a lane;
add a lane field rather than another keyed collection.

**Ungrouped is the one-lane case** (key `''`), and no-data is the one SYNTHETIC
lane (`drawnLanes`) — that is why `sections` has no ungrouped branch.

## Six grouping questions, and they are not one object

They read as near-duplicates and are not. Pick from this list rather than adding
a seventh, and note **which side of the fetch each answers on** — that is also
why they stay separate getters: bundling them into one computed would put every
reader of one on all the others' inputs, across three invalidation tiers.

Answerable from settings alone, before any data:

- **`prefersOffset`** — will the grouping be HONORED? Positions the track label,
  which is placed before data lands and must not jump afterwards. Chain mode
  degrades a per-read dimension (`facetForUnit`), so this is not "is `facet`
  set". A unit resolved from the data would have to feed it, which is one
  reason an `auto` unit was declined (`ALIGNMENTS_UNITS`, `constants.ts`).
- **`canCollapseSections`** / **`canSizeGroupHeights`** / **`canSortReads`** —
  may the control be OFFERED? Each is absent rather than disabled where it would
  write a slot no getter reads.
- **`collapseSections`** — is the collapse in effect (and it puts depth in the
  overlap tint, so the collapsed path must **not** run `mergeSpans`).

Answerable only from the fetched lanes:

- **`showsGroupLabels`** — are the chips and dividers drawn? What anything
  dodging a chip must ask (the coverage scale's `side`): one lane still draws a
  chip.
- **`isGrouped`** (>1 lane) — the scroll model, and nothing else. Ungrouped keeps
  coverage sticky; grouped scrolls the whole stack.
- **`hasRegionData`** — has data arrived? **Never gate first paint on a laid-out
  map**, since a grouped fetch over an empty region partitions to zero lanes and
  the overlay never clears.

**The same rule one layer down: `renderBlocks` reports paint off the SYNCED
REGION, never off a band having pixels in it.** A section whose fetch landed
paints the frame it should paint, and a blank one is a frame. Answering "did a
band with non-zero height draw" wedged a display at "Loading" on every window
its file has no records in (read-cloud with only the pileup band, a coverage-off
`LGVSyntenyDisplay`, any alignments track with coverage off).
`coverageParity.test.ts` runs the scenario table against both backends.

`hiddenGroupKeys` must be filtered out of the **cross-group** derivations too
(coverage stats, legend, junctions, arcs) — for arcs, before `poolArcScale`.

## Four row caps, and only two are an affordance

**A layout pass is handed its cap WITH the policy that set it** (`RowCap`), and
records that label when the cap actually clips. So a lane's `clippedBy` is a
field read: `'budget'` (the lane's slice of the viewport, in fixed and grow;
fit's pitch already holds every lane whole), `'ceiling'`
(`pileup.maxLayoutHeight`), `'override'` (a cap the user set) or `'collapse'`
(`pileup.collapsed`).

**Every layout pass places a lane's secondary alignments after its other
records, in rows below the last of them** (`stackSecondaryBelow`,
[ADR-291](../architecture-decision-records/adr-291-a-secondary-alignment-draws-as-one.md)),
and the cap counts both blocks. Primaries that fill the cap anywhere in the lane
send every secondary to the overflow row, so a clipped lane can report
`clippedBy` over rows that look free.

- `'budget'` and `'collapse'` offer the chip's expand, which banks an override OF
  `pileup.maxLayoutHeight` — and an override opts the lane out of both.
- `'ceiling'` draws `PileupTruncationRule`, deliberately inert and not an alert
  — reads parked one row past the bottom, outside the pileup's scissor
  (`placeRectCapped`), is the cap working. Read that one as the
  lane's `ceilingClipped`, which folds in the two display-wide suppressions
  (`showPileup`, `fitHeightToDisplay`) so the overlay never asks by key.
- `'override'` fires neither: what a user's own cap hides is their own doing.

**Don't reconstruct which cap it was** by comparing a lane's row count back
against the ceiling: that is true whenever the two caps merely differ.
`tighterCap` is the one place the budget and the ceiling are compared, and a tie
is the ceiling, since expanding there hands back the identical cap.

**A sized lane keeps its siblings' equal slice** (declined).
`resolvedFitDefaultCap` still counts an overridden lane in `visibleGroupCount`,
so dragging one lane never reflows the others (`GroupResizeHandles`). Fit mode
refuses lane sizing (`canSizeGroupHeights`), so only fixed and grow see this; the
cost is blank space under a stack whose lane was shrunk.

## Read height vs track height

**The `height` slot is unset by default, and `configuredHeight` resolves it**
(`trackHeight.ts`): 250 px while the pileup shows, 100 while it is hidden, so a
coverage-only track opens compact. A `number` slot could not hold this:
`stripDefault` drops a written 250 from the snapshot, and a track whose pileup
was hidden at runtime would reload at 100. `setShowPileup` writes the resolved
height before it flips `pileup.show`, so the menu toggle never resizes the
track, before or after a reload. Everything that sizes the track reads
`configuredHeight` (the drag, `fitTargetHeight`, grow, the tables), never the
raw slot. A config editor or session spec writing `pileup.show` directly does
not record the height.

**`fit` is the sole `heightMode` that also drives the read-height axis**; every
special case follows, including the fit cap using the Normal height.
`self.featureHeight` is the fit-squeezed value — editors that mutate the size
read `markHeight`. `fittedHeightPx` is a **pitch**, `featureHeight` a **body**;
the volatile bridging them breaks a MobX cycle, so don't collapse it.

## Hit-testing: the mark's `enabled` is the hit gate too

`PILEUP_MARKS` settings are repaint-tier and the arrays are fetched either way,
so a mark switched off would keep its instances hoverable over blank pixels if
the hit test read a gate of its own. It reads none: `performHitTest` asks each
mark's `hitNearest` with the section's `RenderState` (`HitTestOptions.state`),
and `defineMark` answers nothing while `enabled(state)` is false. A new mark
therefore has its hit gate the moment it has a draw gate, and a layer whose data
is empty with its setting off (`softclipBases`) still declares the setting as
`enabled`, so the two cannot be told apart by which test happens to see data.

**Zoom is the second gate axis, and a mark cannot see it.** `performHitTest`
drops the per-base steps above `SNP_HIT_MAX_BP_PER_PX`, so a mark drawn at every
zoom can still go inert on zoom alone (`clip` drew a fixed 1px bar at every zoom
while answering nothing past 25 bp/px). The whole CIGAR priority chain therefore
lives in `hitTestCigarItem`, which takes `bpPerPx` and decides the regime
itself. The chain also owns which candidate set a mark is asked over —
`insertionsOfSize` puts a large insertion above a mismatch and a small one
below, `clipsOfKind` puts a softclip above a hardclip — since a priority between
two rules is not a thing one mark's scan can express.

The converse gap is a mark with no hit test: `readPositions` carries the read's
TRUE aligned extent, so `hitTestFeature` misses what the softclip-bases mark
paints past the alignment end — and a miss clears the selection and falls
through to the **browser's** context menu. `hitTestSoftclipBase` asks that mark
and answers the READ.

**The geometry comes from the shader, like the painters'.** A hit test is a
third consumer of `//! js-export`ed scalars, not a third description of the
mark: the strand arrowhead picks through `readChevron.slang`'s `chevronContains`
under the same generated `showChevron` the two painters draw it by. Hover slack
is a named tolerance against the shader's distance, never a second shape traced
around the first. A predicate no draw path reaches has to live in a `module`
shader, or slangc drops it before the emitter runs.

**Neither index-backed test may take `hits[0]`** — `Flatbush.search` returns
Hilbert order. `hitTestModification` picks by **distance**; `hitTestChain` boxes
whole extents (all of a stacked chain's rows) so everything is at distance 0
and it picks the highest chain index, matching `hitTestFeature`'s "last drawn
wins".

## Context menu: build items from the id, not the feature

`contextMenuFeature` arrives a round trip after the click. Gate items on
`contextMenuFeatureId`; push items needing the read's own fields **after** the
id-built ones, so arriving late appends rather than shifting what is under the
cursor. Use `withContextMenuFeature` — reading `contextMenuFeature` live inside
an `onClick` gets nothing, `closeContextMenu` ran first.

## Layout and draw paths

- Chain layout is handed **no `sort`** — its rows are chains. Every ordering
  control curates itself out in chain mode; a new one that doesn't is a silent
  no-op, and a tag sort additionally refetches.
- **A chain takes one row unless it folds back over itself** (ADR-290). Two
  pieces of one read fold when they overlap by `SV_INDEL_MIN_BP` or more on
  one refName and opposite mapping strands; each set of
  pieces joined by folds puts one strand on each of two rows, the strand its
  own read-order walk starts on (`walksForward`) on top (`assignChainSubRows`).
  The rows are worked out once per chain from its pieces in every region,
  de-duplicated by `readKeys` (`chainSubRows`), so a piece in two regions sits
  on one row in both. The two mates of a pair are two reads and never fold, a
  secondary is a chain of its own (`chainGroupingKey`), and only a chain that
  one region shows on both strands with a supplementary is looked at
  (`foldableChains`, a per-chain-index mask with no strings): a region that
  shows a fold holds both its pieces. The stacked chain reserves
  its two rows as one block over its whole extent
  (`placeChainBlock`), with no blank row under it. Stacked chains are placed
  before one-row ones, forward-topped before reverse-topped
  (`placementGroup`), so a pile of folds read off both strands is two blocks
  of one color order each; a new key in `compareChainsCanonically` goes after
  it or the blocks interleave. One-row chains in one region then take the order of the SV
  evidence their reads carry (`chainSvEvidence`, a bit per `svSignalTier`,
  ADR-293), each combination a block, and the widest chain first within a
  block. The overlap bar and the
  overlap kinds are found per row, so a same-strand overlap (a tandem
  duplication) keeps one row and its yellow bar. The chain's hit box
  (`chainFlatbush`) in each region spans the rows of the pieces that region
  holds.
- **Every join between a stacked chain's rows is an elbow**, split junction or
  mate link (`joinsSubRows` keeps it out of the straight-line pass;
  `CONNECTOR_RUN_FIRST` / `CONNECTOR_RUN_LAST` in `connectorMark.slang`, picked
  by `stepElbow`): it runs along the first end's row unless the read has an
  alignment there between the feet and none on the second end's row. The
  shader's `placeCubic` mirrors `placeConnector`, which the Canvas2D, hit test
  and SVG paths call.
- `placeRect` cannot use a levels / right-edge-only array: features arrive out of
  start order in both layouts.
- On-screen and SVG export share `drawAlignmentBlocks`, junction arcs and read
  connectors included: the junctions are link marks (`JUNCTION_MARKS`, ADR-222)
  and the curved connectors a connector mark (`CONNECTOR_MARK`, ADR-225), both
  fed in bp, so a pan rebuilds nothing. The junction count labels stay an SVG
  overlay, placed by the marks (`junctionLabels`, through `linkApex`), never by a
  second spelling of the band geometry.
- **Ask `drawsJunctions`, not `showJunctions`, before reading the pan for junctions.**
  The setting is on by default on every alignments track, and a track of
  unspliced reads must not rebuild `renderState` per frame for it.
- **The worker's `junctions` is `coverage.show || junctions.show`.** With coverage
  shown a junctions toggle changes no fetch key; without it the arcs draw in their
  own strip (`effectiveJunctionsPlacement` is `below`, or stays `above`), so the
  junctions ride with the arcs.
- **A per-block pass cannot join two displayed regions**, since it maps bp
  through its own block. The read-connection band's links do, drawing over the
  whole canvas through the view's region table (ADR-170), and so do the pileup
  connectors (ADR-225). Whether those draw is `drawsConnectors` (always in chain
  layout); read that, never `showConnectors`.
- **A split junction draws on a share of the depth at its feet**
  (`junction.splitFraction`, 1% by default, ADR-296). The worker ships
  `junctionDepths`, the deepest coverage at the bases either side of the two
  breakpoints that its region holds, 0 where it holds neither; `mergeJunctions`
  keeps the deepest across regions. A splice, a gap deletion and a split
  junction no region holds a foot of carry no share, and no share passes the
  floor (`passesJunctionFilter`).
- **Which sub-band a junction arc draws in is decided once**, in genomic bp, by
  `junctionsStripKeysByGroup`, read by both the layout reserving the strip and the
  geometry filling it. Junction identity is `junctionKey`, refName included.
- **A band's height MINUS its reserved margin is floored at 0** where the
  expression is declared, not per consumer. If a shader computes it too, the
  `.slang` is the declaration and the CPU imports the generated twin (adr-051).
- **The scalebar inset is `YSCALEBAR_LABEL_OFFSET` on both backends and must stay
  a constant.** The band marks write it into the `covYOffset` uniform
  themselves, and `coverageLayout` supplies it to the same generated twin for
  every painter and the y-axis ticks, and `laneBands` anchors overlay-mode arcs on the
  same constant; a different value there moves the bars while
  `interbaseBarHeightPx` and the ticks beside them do not, splitting the band
  against itself inside one frame.
- **The three band heights are bound as one stack** (`statedBandHeights`,
  `boundLaneBandHeights`): in `LANE_BAND_ORDER`, coverage first wherever it
  stacks, against `fitTargetHeight` less the pileup's floor, over the pooled
  answer of which strips draw, so a strip placed above coverage takes what a
  short track has left. A lane reserves a
  subset of that stack, so each grouped lane's stack stays inside the plot too;
  the fit budget still charges every lane's stack. A drag clamps to the room the
  other bands leave (`dragLaneBand`), and a strip bound to 0 px is not
  reserved (`section.bands.reserved[key]` 0), so it gets no handle on top of
  the one above it. `LaneBandResizeHandles` maps over `LANE_BAND_ORDER`
  through `laneBandHandle`, so every band gets its handle, gate, seam and
  `gain` by the same rule.
- **Two stacks: stated and drawn** (`bandStackViews.ts`, composed by the model
  and the tables host). The stated stack (`laneBandsInput`) feeds the
  row budget (`laneBandOverheads`), the fit pitch and the three band setters,
  and `bandPlot` keeps the pileup's floor whether or not it shows, so hiding
  the pileup rebinds nothing and relays no lane. The drawn stack
  (`bandHeights`) is the stated one while the pileup shows. **With the pileup
  hidden the display is always-fit**, in every height mode: each lane gets
  `laneSlot`, `floor(H / N)` px, H the track's height (capped at
  `growMaxHeight` in grow, which `growTargetHeight` returns) and N the drawn
  lanes or one, so `N * slot <= H` and nothing scrolls. With coverage on, the
  arcs and junctions strips, above or below it, keep their stated heights, bound
  top-down
  against `{ height: slot, floor: MIN_BAND_HEIGHT }`, and the coverage takes
  the rest of the slot (`fittedLaneBandHeights`): 215/35 for coverage 45
  and arcs 35 at 250 px. Every lane draws that one pooled coverage height, so
  `coverageBandHeight` and the tick ladder stay one value, and a lane without
  a strip leaves its part of the slot blank. The coverage's stated height has
  no say, so the stack bound against H (`pileupHiddenBandsInput`, as MAF
  binds its bands with its rows hidden) binds the strips the same way rather
  than letting a tall coverage crowd them out. With coverage off, the stated
  heights are bound against H with no row floor and the strips fill the slot
  in proportion (core `fillStackedBands`); every other band fills 0. Which
  strips reserve, and whether overlay arcs draw on the coverage, read those
  settings (`drawnLaneBandsInput`), never the fitted heights, so the
  fit never moves arcs on or off the histogram. `sections` takes the slot as
  its `minSectionHeight`, so a lane without arcs keeps its whole slot, that
  part blank. The coverage ticks and the export's `coverageScale.heightPx`
  read the drawn height. While the pileup is hidden the coverage band has no
  handle, and a strip's handle sits on the seam it shares with the coverage
  (`laneBandHandle`), at gain 1, since slots never move: its top seam below
  coverage, reversed, so dragging it up grows the strip, and its bottom seam
  above coverage. Either way the coverage gives way down to `MIN_BAND_HEIGHT`
  (`dragStripHeight`, `dragPileupHiddenStrip`). With coverage off no strip
  gets one. The Track height mode greys out: the track's bottom edge sizes
  the slots, and neither `coverage.height` nor `height` is written. Group chips on lanes
  under 16 px thin by position (`groupChipTops`). The coverage bars keep
  their `YSCALEBAR_LABEL_OFFSET` inset, so at 250 px a coverage-only lane
  draws no bars from about 23 lanes, and so does one with an arcs strip,
  which binds to 0 px before the coverage gives up its floor; changing
  the inset is a shader-twin change of its own.
- **`laneBands` is the one statement of a lane's band stack**: which strips it
  reserves, their order and tops, and where its arcs draw — their own strip, or
  over the coverage histogram in overlay mode. The order is `laneBandOrder`'s:
  coverage, read connections, junctions, with a strip placed `above` moved ahead
  of coverage and the read connections leading the junctions strip on either
  side (ADR-272). `Section.sectionTop` is the section's top, and
  `coverageBandTop(section)` the coverage band's under whatever stacks before
  it. Each `Section` carries that fold as `bands`,
  a core `BandStack` keyed `coverage`, `readConnections` and `junctions`, rather
  than a copy of it in named fields, so a new key fails to compile wherever a
  consumer does not handle it. `computeStackedSections`, the fit budget
  (`laneBandOverheads`) and the binders all read the same band description. The
  fit budget reads fetch-tier inputs only, since re-deriving it from `sections`
  routes the fit volatile back through the layout it feeds.
- **Each band that draws is named once by a chip at its top-left**
  (`bandChips`, `BandChipsOverlay`), over its own marks, reserving no px:
  `Coverage`, with `Aggregate arcs` (the junctions band) and the read
  connections beside it while they draw over the histogram, then each strip
  and `Pileup` on the first lane drawing it. The read connections chip is the
  mark's menu name (`Per-read arcs`, `Read cloud`). The × writes the slot the Show menu writes. A lone
  band gets no chip, so a × never empties the track. The chips start past a
  left-side axis's gutter (`leftAxisGutterWidth`); under a facet the row
  heading the first lane, whichever band sits at its `sectionTop` (a strip
  placed `above`, the coverage, or with coverage hidden a strip or the
  pileup), rides ahead of the topmost section chip (`leading`), as the
  variant display's records chips do. A strip drawing arcs that also draw
  over the histogram (`auto` junctions) is named on the strip alone. The
  export draws none: they are controls. The `showBandChips` preference
  (`bandChipsShown`) hides them on screen, as it does MAF's.
- **A display-wide render state carries no section offsets.** The model builds a
  `DisplayRenderState`; `sectionRenderState` adds a section's `pileupTopOffset`
  and `coverageTopOffset`, and marks draw and hit-test by that `RenderState`
  only. `buildSectionRenders` projects each section through `sectionScreen.ts`'
  two scroll tiers, the same ones the overlays use.
- **`readLayoutRecord` answers in content space**, and a view overlaying the
  reads stops at `stickyBandHeight`, which is 0 when grouped — nothing scrolls
  under a sticky band there.
- Screen-x is not start/end-ordered — keep new junctions geometry on the
  normalized fields. In shaders use `bpToClipX`, never
  `hpClipX(hpSplitUint(…))`.

## Reaching into the arc band

- **`resolveArcBandHover` is the single entry point**, over the band's marks.
- **Ask `hasArcBandInk`, not `numArcs`** — a lane with only off-region partners
  carries ticks and no arcs.
- **Across lanes, ask `resolveArcsByGroup`**, not a walk of `arcsByGroup`,
  and after regionization.
- **A splice junction outranks the arc band** (`resolveJunctionHit`), its mark
  painting last, and unlike an arc it is clickable.
- **`runHitTest` asks the arc band FIRST and returns
  `arc ?? performHitTest(…)`** — the one place "an arc outranks the band under
  it" is stated, and outranking it means `performHitTest` is skipped rather than
  computed and discarded.
- **`isFlatArcShape` answers "does this draw as a bar"** and neither of the other
  two questions the three flat shapes are asked: only `ARC_SHAPE_FLAT` has a TLEN
  (`isUnplacedArcShape` is the hover's), and only the two ON the axis may size it
  (`plotsOnInsertSizeAxis`).
- **The read cloud draws a bar only toward somewhere it has data.** A connection
  whose partner is outside every LOADED region — widened by `cloudReachBp`, so a
  real event just off the edge still gets its bars — collapses onto the end the
  view can place and sits on the zero anchor (`ARC_SHAPE_FLAT_UNPLACED`). It is a
  placement test and not a span threshold, and `displayedRegions` will not answer
  it: in an ordinary LGV that is the whole chromosome.
  [ARC_BAND.md](ARC_BAND.md) has both measurements.
- **The collapse is for DRAWING, so the cluster key still takes the true
  endpoints** (`pushArc`'s `keyFeet`). `arcKey` carries no `spanBp` and an
  unplaced mark's `yBp` is 0, so keying off the drawn feet asks "same foot, same
  color?" — which at any real depth every read on that outer edge answers yes to,
  merging them into one mark whose width counted them all and whose hover named
  one of their partners.
- **`breakpoint.reads` is gated against the number each mark DRAWS with** — a
  cluster's size for an arc, the coalesced total for a tick — and split junctions
  are exempt (`clearsInterchromFloor`). Gating a tick's addends made the hover's
  count follow the filter.
