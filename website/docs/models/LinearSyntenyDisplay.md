---
id: linearsyntenydisplay
title: LinearSyntenyDisplay
description: "Pure-data model. The containing LinearSyntenyView owns the shared GPU backend, the upload autorun (which watches every display's instanceData and keys it by displayKey), and the render autorun."
sidebar_label: Display -> LinearSyntenyDisplay
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/LinearSyntenyDisplay/model.ts).

Pure-data model. The containing LinearSyntenyView owns the shared GPU
backend, the upload autorun (which watches every display's `instanceData`
and keys it by `displayKey`), and the render autorun. This display holds
only per-track state and the `renderParams` the view reads out.

## Example usage

A complete `SyntenyTrack` config to paste into `tracks`. The adapter needs
the query (first) and target (second) assembly names, matched by the track's
`assemblyNames`:

```js
{
  type: 'SyntenyTrack',
  trackId: 'hg38_vs_mm10',
  name: 'hg38 vs mm10',
  assemblyNames: ['hg38', 'mm10'],
  adapter: {
    type: 'PAFAdapter',
    uri: 'https://example.com/hg38_vs_mm10.paf',
    queryAssembly: 'hg38',
    targetAssembly: 'mm10',
  },
  displays: [
    {
      type: 'LinearSyntenyDisplay',
      displayId: 'hg38_vs_mm10-LinearSyntenyDisplay',
    },
  ],
}
```

The configuration slots for this model are documented on its [config schema page](../../config/linearsyntenydisplay).

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-type">**type**</span><br><code>"LinearSyntenyDisplay"</code> | Always `"LinearSyntenyDisplay"`, the name a snapshot selects this model by. |
| <span id="property-configuration">**configuration**</span><br><code><a href="../../config/linearsyntenydisplay">LinearSyntenyDisplayConfig</a></code> | The config node this model reads its settings from, through `getConf`. Its slots are documented on its [config schema page](../../config/linearsyntenydisplay). |
| <span id="property-hiddenfeaturekeys">**hiddenFeatureKeys**</span><br><code>SyntenyRecordKey[]</code> · default <code>[]</code> | The records "Hide this feature" took out, each named by what it states (`SyntenyRecordKey`) rather than by the adapter's feature id. Every rendered piece of a matching record is hidden, so unnamed records sharing both loci and a strand hide together. |

<details class="inherited-members" data-pagefind-ignore>
<summary>1 inherited property from one model</summary>

From [BaseDisplay](../basedisplay): <span id="property-id">[`id`](../basedisplay#property-id)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-featuredata">**featureData**</span><br><code>SyntenyFeatureData &#124; undefined</code> |  |
| <span id="volatile-fetchedinstances">**fetchedInstances**</span><br><code>SyntenyGeometry &#124; undefined</code> | GPU-instance geometry in the order the RPC produced it. The view observes `instanceData`, this in paint order, on every display and uploads it to the shared backend keyed by `displayKey`. Clearing it (undefined) triggers backend eviction. |
| <span id="volatile-geometryregionsignature">**geometryRegionSignature**</span><br><code>string &#124; undefined</code> | The `regionSignature` the fetch behind `instanceData` was laid out under. Ribbon corners and mate marks are placed in that layout's cumBp space, so they draw only while the rows still show it (`geometryCurrent`); the feature lanes name loci in bp and stay usable either way. |
| <span id="volatile-hovered">**hovered**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ idx: number; within: SyntenyPickWithin; … } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ idx: number; within: SyntenyPickWithin; geometry: SyntenyGeometry &#124; undefined; } &#124; undefined</code></pre></dialog></span> | What the pointer is over, with the geometry its index is into |
| <span id="volatile-clickedfeatureuniqueid">**clickedFeatureUniqueId**</span><br><code>string &#124; undefined</code> | Clicked twin of `hoveredInstanceIdx`, held as the adapter's own feature id rather than an offset: the click opens the details drawer, which resizes the view and refetches, and an offset cannot survive that. |
| <span id="volatile-contextmenuanchor">**contextMenuAnchor**</span><br><code>ClickCoord &#124; undefined</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>13 inherited volatiles from 4 models</summary>

From [LodTierInfoMixin](../lodtierinfomixin): <span id="volatile-adapterheaderread">[`adapterHeaderRead`](../lodtierinfomixin#volatile-adapterheaderread)</span>

From [ComparativeFetchMixin](../comparativefetchmixin): <span id="volatile-assembliesswapped">[`assembliesSwapped`](../comparativefetchmixin#volatile-assembliesswapped)</span>

From [KeyedFetchMixin](../keyedfetchmixin): <span id="volatile-loadedfetchkey">[`loadedFetchKey`](../keyedfetchmixin#volatile-loadedfetchkey)</span>

From [FetchMixin](../fetchmixin): <span id="volatile-activesignal">[`activeSignal`](../fetchmixin#volatile-activesignal)</span>, <span id="volatile-fetchgeneration">[`fetchGeneration`](../fetchmixin#volatile-fetchgeneration)</span>, <span id="volatile-reloadcounter">[`reloadCounter`](../fetchmixin#volatile-reloadcounter)</span>, <span id="volatile-statuswindow">[`statusWindow`](../fetchmixin#volatile-statuswindow)</span>, <span id="volatile-error">[`error`](../fetchmixin#volatile-error)</span>, <span id="volatile-statusmessage">[`statusMessage`](../fetchmixin#volatile-statusmessage)</span>, <span id="volatile-statusprogress">[`statusProgress`](../fetchmixin#volatile-statusprogress)</span>, <span id="volatile-fetchcanceled">[`fetchCanceled`](../fetchmixin#volatile-fetchcanceled)</span>, <span id="volatile-fetchrotation">[`fetchRotation`](../fetchmixin#volatile-fetchrotation)</span>, <span id="volatile-clickrotation">[`clickRotation`](../fetchmixin#volatile-clickrotation)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-parenthelper">**parentHelper**</span><br><code>LevelDuck</code> | The level (row gap) this display's track sits on. Found by predicate rather than by hop count — see isSyntenyLevel. |
| <span id="getter-level">**level**</span><br><code>number</code> | Index of the level (row gap) this display draws in. |
| <span id="getter-view">**view**</span><br><code>ParentViewDuck</code> | The LinearSyntenyView this display's level sits in. Duck-typed: this getter is the last edge of the view -> level -> display -> view cycle, and naming the view's model here made `levels` an `IAnyModelType` and every read off a level `any`. `parentViewDuck.ts` has the rest, including why ADR-055's interface form does not substitute on a four-node loop. |
| <span id="getter-colorfield">**colorField**</span><br><code>string &#124; undefined</code> | The field the view paints by, before the per-level 'reference' remap. This is the user-facing answer — the legend title reads it, so a 'reference' view reports 'reference' rather than the query/target each level resolved it to. |
| <span id="getter-pickselsewhere">**picksElsewhere**</span><br><code>boolean</code> | Whether the view picks out chromosomes of a genome this level does not draw. All its ribbons are then the rest, where `referenceSide` would pick out another genome's chromosome of the same name. |
| <span id="getter-paintedfield">**paintedField**</span><br><code>string &#124; undefined</code> | `colorField` resolved for this specific level, for the renderer. 'reference' colors every level by the shared anchor assembly's chromosome names; each level maps it to 'query' or 'target' depending on which of its two assemblies is the anchor, so the coloring stays consistent across levels. Every other field passes through.<br><br>A level touching NEITHER anchor side (the C-D level of an A-B-C-D stack anchored on B) falls through to 'query': it cannot color by an assembly it does not draw, so the cross-level color continuity stops at that level while the legend still reads "reference". |
| <span id="getter-referenceside">**referenceSide**</span><br><code>"query" &#124; "target"</code> | Which of this level's two sequence lanes `reference` names: `target` where only the target row is the view's anchor assembly, else `query`. The color and the filter both read it. |
| <span id="getter-paintedrefnameposition">**paintedRefNamePosition**</span><br><code>RefNamePosition &#124; undefined</code> | Where a refName sits in whichever of this level's two assemblies `paintedField` resolved to — `Assembly.getRefNamePosition`, alias-aware — which the chromosome-painting modes hand the palette out by. Undefined for every other mode, and while the assembly is still loading — the color function falls back to its hash there.<br><br>It has to come from the assembly rather than from the features, because a color must not change with which chromosomes happen to be in view. |
| <span id="getter-leftgrey">**leftGrey**</span><br><code>((i: number) =&gt; boolean) &#124; undefined</code> | Which of the fetched alignments the view's pick leaves grey |
| <span id="getter-instancedata">**instanceData**</span><br><code>SyntenyGeometry &#124; undefined</code> | The geometry as it draws: what was fetched, the ribbons a pick leaves grey moved beneath the picked. Every reader of an instance index reads this one. |
| <span id="getter-hoveredinstanceidx">**hoveredInstanceIdx**</span><br><code>number</code> | Index into `instanceData` of the GPU instance the pointer is over, or -1. The INSTANCE, not the feature, even though the tooltip and the highlight are both about the feature: a CIGAR-detailed ribbon is a base block plus a tile per indel, and the operator under the cursor is readable from nothing else (`getCigarOpAtInstance`). `getFeature` translates to the feature. Same choice `DotplotDisplay` makes, where the stored index is `hoveredSegmentIdx`. |
| <span id="getter-hoveredwithin">**hoveredWithin**</span><br><code>SyntenyPickWithin</code> | What of the hovered instance the pointer is over. See `SyntenyPickWithin`. |
| <span id="getter-hoveredstretch">**hoveredStretch**</span><br><code>HoveredStretch</code> | The part of the hovered feature the pointer is on, which the shading darkens while the rest of the feature only brightens. |
| <span id="getter-displaykey">**displayKey**</span><br><code>number</code> | Stable backend key under the view-shared backend. |
| <span id="getter-height">**height**</span><br><code>number</code> |  |
| <span id="getter-numfeats">**numFeats**</span><br><code>number</code> |  |
| <span id="getter-culledribbonmates">**culledRibbonMates**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ onQueryAxis: {…}; onTargetAxis: {…}; } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ onQueryAxis: {…}; onTargetAxis: { colors: Uint32Array&lt;ArrayBuffer&gt; &#124; undefined; mateAxis: MateAxisPlacement; mateRefNameDict: string[]; counts: Uint32Array&lt;ArrayBufferLike&gt;; alignedBp: Float64Array&lt;ArrayBufferLike&gt;; starts: Float64Array&lt;ArrayBufferLike&gt;; ends: Float64Array&lt;ArrayBufferLike&gt;; mateRefNameIds: Uint32Array&lt;ArrayBufferLike&gt;; lengths: Float32Array&lt;ArrayBufferLike&gt;; mateStarts: ArrayLike&lt;number&gt;; mateEnds: ArrayLike&lt;number&gt;; }; } &#124; undefined</code></pre></dialog></span> | Every alignment this display drew geometry for, placed on both axes, so either strip can mark the ones the band is currently culling. One per row, since culling is symmetric. Lazy by construction: with the marks off nothing observes it. Both perspectives are one walk; whether the lower row's is drawn is `laneData`'s question. With any ribbon hidden it reads the colors too, so a hidden ribbon leaves no mark. |
| <span id="getter-markpaint">**markPaint**</span><br><code>CategoryMarkPaint</code> | what an off-screen mark reads its ribbon's color by |
| <span id="getter-cappedmeanalignmentpx">**cappedMeanAlignmentPx**</span><br><code>number</code> | Mean on-screen width (px, axis 0) of this display's alignment blocks with every already-wide block counted as `FADE_WIDE_BLOCK_PX`, or 0 until a fetch lands and both views connect. The fade only affects sub-pixel ribbons (perpW &lt; 1), so a capped mean well under 1 means thin ribbons dominate the view — exactly what width-proportional fade declutters — and `LinearSyntenyView.fadeThinAlignments` decides 'auto' from the narrowest of these.<br><br>O(numFeats) per zoom rather than per fetch, because the cap is a px width: 4.2 ms over a million-block whole-genome PAF, where the answer is nowhere near the threshold anyway, and 0.4 ms at a hundred thousand. |
| <span id="getter-queryfloorzoom">**queryFloorZoom**</span><br><code>number &#124; undefined</code> | The upper row's zoom as the automatic floor reads it |
| <span id="getter-targetfloorzoom">**targetFloorZoom**</span><br><code>number &#124; undefined</code> | The lower row's zoom as the automatic floor reads it |
| <span id="getter-alignmentaxes">**alignmentAxes**</span><br><code>[AxisSpans, AxisSpans] &#124; undefined</code> | Each alignment's span on both rows at the zoom the floor reads |
| <span id="getter-shortfloor">**shortFloor**</span><br><code>ShortFloor</code> | The alignments hidden as too short to see at this zoom, of those the view's `filter` and "Hide this feature" leave. A picked sequence it would take half or more of draws whole |
| <span id="getter-untangled">**untangled**</span><br><code>boolean</code> | Whether hiding them left few enough ribbons that none need fading |
| <span id="getter-drawnextras">**drawnExtras**</span><br><code>FilterExtras</code> | What `drawnPredicates` reads beyond the color inputs. It reads no zoom while there is no floor, so a zoom then recolors nothing |
| <span id="getter-drawnpredicates">**drawnPredicates**</span><br><code>FieldPredicate[]</code> | What a ribbon must pass to be drawn: the view's `filter` and the automatic floor |
| <span id="getter-presentcigarkinds">**presentCigarKinds**</span><br><code>number</code> | Which CIGAR indel ops are actually painted in the current geometry. The worker only emits an indel instance for an op wide enough to draw (sub-pixel indels are dropped), so a set bit means a visible-width op of that kind is on screen. The legend keys its indel chips off this rather than the coarse "file has any CIGAR" flag, so whole-genome zoom (every indel sub-pixel) shows no dead insertion/deletion swatch. |
| <span id="getter-warnings">**warnings**</span><br><code>ComparativeWarning[]</code> | Warnings surfaced in the view header. Flags a likely reversed assembly row order, detected once at view load (only when the two assemblies have distinct chromosome names). |
| <span id="getter-fetchlanded">**fetchLanded**</span><br><code>boolean</code> | `ComparativeFetchMixin`'s hook: a fetch has completed (data is present, even if it mapped zero features). Not `numFeats > 0` — an empty-but-finished fetch has landed, otherwise an empty result spins the loading overlay forever. |
| <span id="getter-fetchinert">**fetchInert**</span><br><code>boolean</code> | Overrides `FetchMixin`'s default-false hook with the two states where this display's fetch autorun deliberately never runs: minimized, or a level whose two rows aren't both showing regions. A display in one of them draws nothing (`renderParams` is undefined for exactly the same pair) and has no data coming, so anything waiting on data has to treat it as terminal rather than wait forever. One getter because four places answer it — the autorun's own gate, the loading overlay, the SVG export, and (through the mixin) `displaysSettled`. |
| <span id="getter-regionsignature">**regionSignature**</span><br><code>string</code> | Contents, order and orientation of both connected views' displayed regions — the inputs the worker's cumBp index is built from, so a change in any of them makes held features stale. Its own getter, not inlined into `currentFetchKey`: this is O(total regions) (a whole-genome view of a scaffold-heavy assembly runs to thousands), while `currentFetchKey`'s other deps flip on every pan past the buffer and every zoom bucket. Split out, MobX memoizes it against `displayedRegions` alone instead of rebuilding the whole string per zoom step. |
| <span id="getter-geometrycurrent">**geometryCurrent**</span><br><code>boolean</code> | The held geometry was laid out under the regions the rows show now. A flip, a mate-mark drop or the follow's locstring fallback rewrites the regions ahead of the refetch, and one blank frame is honest where a ribbon at a locus that no longer exists is not. |
| <span id="getter-matemarks">**mateMarks**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ offscreenMates: {…}; … } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ offscreenMates: {…}; targetOffscreenMates: { colors: Uint32Array&lt;…&gt; &#124; undefined; tallied: Uint8Array&lt;…&gt;; ribbonFeatureIdx: Int32Array&lt;…&gt;; strands: Int8Array&lt;…&gt;; refNameDict: string[]; refNameIds: Uint32Array&lt;…&gt;; attributes: Record&lt;…&gt;; attributeRanges: Record&lt;…&gt;; mateRefNameDict: string[]; counts: Uint32Array&lt;…&gt;; alignedBp: Float64Array&lt;…&gt;; starts: Float64Array&lt;…&gt;; ends: Float64Array&lt;ArrayBufferLike&gt;; mateRefNameIds: Uint32Array&lt;ArrayBufferLike&gt;; lengths: Float32Array&lt;ArrayBufferLike&gt;; mateStarts: ArrayLike&lt;number&gt;; mateEnds: ArrayLike&lt;number&gt;; }; targetQueried: boolean; } &#124; undefined</code></pre></dialog></span> | the payload's off-screen mate marks while `geometryCurrent`, which is what the strip places them against, less what the view's `filter` refuses and what the reader hid |
| <span id="getter-lowerrowqueried">**lowerRowQueried**</span><br><code>boolean</code> | Whether the fetch asks for the lower row's window as well as the upper one's: for the off-screen marks, and for the follow, which reads the lower row's alignments while that row leads. Not only while it leads, so changing the anchor refetches nothing |
| <span id="getter-viewsignature">**viewSignature**</span><br><code>string</code> | `KeyedFetchMixin`'s hook, this display's half of `currentFetchKey`: the fetch-input signature (region set/order, snapped fetch window, zoom bucket, CIGAR draw options, LOD tier) for the view's current state — the same tracked deps the fetch autorun refetches on. The mixin appends the settings and adapter axes. Reactive: flips the instant any of them changes. Before both connected views are ready it reduces to a degenerate signature (empty region sig, no fetch-window/zoom keys) that no connected fetch can produce — a real fetch requires non-empty displayedRegions — so `dataCurrent` reads false until a real fetch lands. Non-nullable so it mirrors dotplot's. |
| <span id="getter-displayphase">**displayPhase**</span><br><code>DisplayStatusPhase</code> | The display's own mutually-exclusive state, the way every LGV display publishes one — so `AppReadyMarker` counts this display's fetch, and the app stops reporting itself ready over a ribbon that is still working. Ranked by `comparativeDisplayPhase`, off the shared canvas's `surfaceReadiness` and this display's own fetch state.<br><br>`DisplayStatusPhase`, not `DisplayPhase`: the level owns the rendering backend, so this display can never be the one to report a backend failure. |
| <span id="getter-hiddenfeatureidx">**hiddenFeatureIdx**</span><br><code>ReadonlySet&lt;number&gt;</code> |  |
| <span id="getter-drawnrows">**drawnRows**</span><br><code>DrawnRows &#124; undefined</code> | The alignments whose ribbons the view's `filter` and "Hide this feature" leave drawn, which are the ones the follow places a row by. Not the automatic floor: it reads the zoom the follow moves, so a row placed by it could chase itself. Undefined while neither takes any out |
| <span id="getter-computedcolors">**computedColors**</span><br><code>Uint32Array&lt;ArrayBuffer&gt; &#124; undefined</code> | Main-thread-computed per-instance colors. Recomputes whenever the view's `encoding.color`, featureData, or instanceData descriptors change — this is the gpuProps half of the rpcProps/gpuProps split. Color changes flow through here without touching the RPC.<br><br>`axis.grid` goes through the same color lane: the worker always emits the ticks, and a zero alpha here turns them off without a refetch. |
| <span id="getter-groundcolor">**groundColor**</span><br><code>string</code> | The band this display paints into — see `bandGroundColor`. Read here as well as on the level because the location ticks are packed into the color lane, which is this display's, and the SVG export draws through `renderSvg` without a level to ask. |
| <span id="getter-trackid">**trackId**</span><br><code>string</code> |  |
| <span id="getter-trackcolor">**trackColor**</span><br><code>string</code> | This track's slot in the view's palette, used by the `track` field. Assigned by the view, not locally: pinning a color on one track shifts which automatic slots its siblings can take. |
| <span id="getter-filterextras">**filterExtras**</span><br><code>FilterExtras</code> | The fields a `filter` reads beyond the color inputs: each alignment's length on its own axis, and this track. |
| <span id="getter-renderinstancedata">**renderInstanceData**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ colors: Uint32Array&lt;…&gt;; bp1: Float32Array&lt;…&gt;; … } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ colors: Uint32Array&lt;ArrayBuffer&gt;; bp1: Float32Array&lt;ArrayBufferLike&gt;; bp2: Float32Array&lt;ArrayBufferLike&gt;; bp3: Float32Array&lt;ArrayBufferLike&gt;; bp4: Float32Array&lt;ArrayBufferLike&gt;; base0: number; base1: number; kinds: Uint8Array&lt;ArrayBufferLike&gt;; instanceCount: number; placementFeatureIdx?: Uint32Array&lt;ArrayBufferLike&gt;; featureCorners?: CornerLanes; instanceFeatureIdx: Uint32Array&lt;ArrayBufferLike&gt;; instancePlacementIdx?: Uint32Array&lt;ArrayBufferLike&gt;; } &#124; undefined</code></pre></dialog></span> | Instance data with main-thread-computed colors substituted in. The view's upload autorun reads this, so any color change re-fires upload without an RPC round-trip. |
| <span id="getter-tooltiplines">**tooltipLines**</span><br><code>string[] &#124; undefined</code> | The hovered ribbon's tooltip, as lines, or undefined when nothing is hovered. A gene with more than one partner has them named, as far as the loaded links reach. Lines rather than an HTML string — see `getTooltipLines`, and `DotplotDisplay.tooltipLines` for the twin. |
| <span id="getter-fetchband">**fetchBand**</span><br><code>{ heightPx: number; }</code> | The band shape a fetch merges sheared match tiles against: the height rounded up to a power of two, so a resize refetches once per doubling and the worker judges a gap at the tallest band the key admits. |
| <span id="getter-connectedviews">**connectedViews**</span><br><code>RowPair &#124; undefined</code> | the level's `connectedRows` |
| <span id="getter-bpperpxbucketkey">**bpPerPxBucketKey**</span><br><code>string &#124; undefined</code> | Stable key over the log2 zoom bucket of both connected views. The fetch autorun tracks this (a computed compares its string output) instead of raw bpPerPx, so it only refetches when zoom crosses a doubling rather than on every settled zoom within a bucket. |
| <span id="getter-lodtier">**lodTier**</span><br><code>LodTier</code> | The detail tier this level's fetch asks the adapter for, resolved here on the main thread so it can enter `currentFetchKey`.<br><br>It cannot be resolved adapter-side from `bpPerPx`: the refetch key contains only `bpPerPxBucketKey`, a log2 bucket, and the default 10000 threshold sits *inside* bucket 13 (8192..16384). Zooming across the threshold within one bucket changes nothing the key can see, so the view would keep drawing the coarse tier's gap-free ribbons while reporting itself current.<br><br>The zoom fed in is `min` of both axes, because CIGAR detail is worth drawing when the band is wide on EITHER axis — buildSyntenyGeometry's MIN_CIGAR_PX_WIDTH gate uses `max(widthPx0, widthPx1)` — so dropping to coarse is only safe once BOTH axes are past the threshold. Taking the query axis alone would lose indel detail on a band whose query is zoomed out but whose target is zoomed in.<br><br>The tier the adapter will serve, once `lodTierInfo` has landed: a file with no coarse tier is 'fine' at any zoom, and the threshold is clamped up to the file's `--coarse` bound. |
| <span id="getter-coarsewalkisapproximate">**coarseWalkIsApproximate**</span><br><code>boolean</code> | True while the served tier is the coarse one and the zoom is finer than the fold's `--coarse` bound, which only a pinned "Alignment blocks only" reaches. A walk through a coarse CIGAR is within that bound of the alignment's real path, and the bound is sub-pixel at or past it and visible below it, so the follow reports a placement walked there as approximate. |
| <span id="getter-fetchregions">**fetchRegions**</span><br><code>Region[]</code> | The query axis's (v0) fetch window, and the regions the fetch actually sends: the settled row widened by the pan buffer and snapped outward to a grid of buffers (`rowFetchRegions`), so a pan within the buffer neither refetches nor exposes an unfetched strip. The worker emits geometry for exactly this window, so the two cannot disagree. The target axis is not scoped — the fetch is one-dimensional (query regions in, every mate out) — so its window is `targetWindowRegions`. |
| <span id="getter-targetwindowregions">**targetWindowRegions**</span><br><code>Region[]</code> | The target axis's (v1) snapped window: what the LOWER row can pan across before the fetch key rolls over, in the key and sent to the worker either way, because `buildSyntenyGeometry` emits detail for it exactly as it does for the query window. What the bidirectional setting decides is only whether the worker also QUERIES it, recovering the alignments anchored there whose query end is on a contig the row above is not displaying.<br><br>THE EMIT, not the projection: corners are stored base-relative and the `panPx` uniforms compensate a pan at draw time, which is the whole reason panning does not inherently need a refetch. And "the lower row" rather than `v1`, which the worker spells the other way round — `executeSyntenyFeaturesAndPositions` binds `v1 = queryView`. |
| <span id="getter-lowerrowfetchregions">**lowerRowFetchRegions**</span><br><code>Region[]</code> | What the worker queries the lower row for, when `lowerRowQueried`: the contigs of `targetWindowRegions` wide enough for the row to draw. The upper row's query already answers for a ribbon to a thinner one, which goes without its off-screen marks and saves a lookup per contig |
| <span id="getter-fetchregionskey">**fetchRegionsKey**</span><br><code>string &#124; undefined</code> | Stable key over the *snapped* fetch window of both connected views. The fetch autorun tracks this (through `currentFetchKey`) so a scroll/zoom that moves either snapped window refetches, while a sub-buffer pan (identical snapped windows) does not — a MobX computed only notifies when its string output changes. Built from the same `fetchRegions` the worker is handed, so the key can't describe a window the fetch didn't use. |
| <span id="getter-hoveredfeatureid">**hoveredFeatureId**</span><br><code>number</code> | The hovered instance as a 1-based featureId (0 = "no hit"), the id the shaders and the painter compare against. Matches the `instanceFeatureIdx[i] + 1` mapping in interleaveInstances and the pick engine. |
| <span id="getter-clickedfeatureid">**clickedFeatureId**</span><br><code>number</code> | The clicked twin, re-resolved from the stored name; a payload that dropped the feature answers 0. Its own computed rather than a field of `renderParams`, which moves on every pan frame — the outline cell is keyed on this, so that would re-upload it per pointermove. |
| <span id="getter-renderparams">**renderParams**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ yTop: number; height: number; alpha: number; … } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ yTop: number; height: number; alpha: number; fadeThinAlignments: boolean; hoveredFeatureId: number; hoveredStretch: HoveredStretch; clickedFeatureId: number; offsetPx0: number; offsetPx1: number; bpPerPx0: number; bpPerPx1: number; drawCurves: boolean; } &#124; undefined</code></pre></dialog></span> | Per-track render params consumed by the view's aggregator. yTop is 0 here: the level's canvas is the band, and only the multiway display stacks tracks within one. |
| <span id="getter-outlinekey">**outlineKey**</span><br><code>number</code> | Stable key for this display's outline cell, beside the `displayKey` its ribbons upload under. Two cells rather than one so a click re-uploads the handful of records the outline traces instead of the track's whole buffer — hashed from a separate name for the same reason `displayKey` is hashed rather than indexed. |
| <span id="getter-ribboncell">**ribbonCell**</span><br><code>SyntenyCell &#124; undefined</code> | This display's ribbons as the band's backend holds them. Built here rather than in the level's map so the wrapper's identity is this display's: a sibling's refetch rebuilds that map, and a fresh wrapper per entry would re-upload every track on it. |
| <span id="getter-outlinecell">**outlineCell**</span><br><code>SyntenyCell &#124; undefined</code> | The clicked ribbon's outline cell, or nothing while no ribbon is selected. Its identity changes on a selection, a refetch and a recolor, which is when the packed bytes it copies out stop describing it. A pan or a hover leaves it unchanged, because `clickedFeatureId` is a separate computed. |

<details class="inherited-members" data-pagefind-ignore>
<summary>32 inherited getters from 5 models</summary>

From [LodTierInfoMixin](../lodtierinfomixin): <span id="getter-adapterheader">[`adapterHeader`](../lodtierinfomixin#getter-adapterheader)</span>, <span id="getter-lodtierinfo">[`lodTierInfo`](../lodtierinfomixin#getter-lodtierinfo)</span>

From [ComparativeFetchMixin](../comparativefetchmixin): <span id="getter-hasdrawable">[`hasDrawable`](../comparativefetchmixin#getter-hasdrawable)</span>, <span id="getter-loading">[`loading`](../comparativefetchmixin#getter-loading)</span>, <span id="getter-refetching">[`refetching`](../comparativefetchmixin#getter-refetching)</span>, <span id="getter-svgready">[`svgReady`](../comparativefetchmixin#getter-svgready)</span>

From [KeyedFetchMixin](../keyedfetchmixin): <span id="getter-datasuperseded">[`dataSuperseded`](../keyedfetchmixin#getter-datasuperseded)</span>, <span id="getter-currentfetchkey">[`currentFetchKey`](../keyedfetchmixin#getter-currentfetchkey)</span>, <span id="getter-datacurrent">[`dataCurrent`](../keyedfetchmixin#getter-datacurrent)</span>

From [FetchMixin](../fetchmixin): <span id="getter-isloading">[`isLoading`](../fetchmixin#getter-isloading)</span>, <span id="getter-isloadingorcanceled">[`isLoadingOrCanceled`](../fetchmixin#getter-isloadingorcanceled)</span>, <span id="getter-awaitingprerequisite">[`awaitingPrerequisite`](../fetchmixin#getter-awaitingprerequisite)</span>, <span id="getter-awaitingdependentdata">[`awaitingDependentData`](../fetchmixin#getter-awaitingdependentdata)</span>, <span id="getter-fetchheld">[`fetchHeld`](../fetchmixin#getter-fetchheld)</span>, <span id="getter-settingsfetchinputs">[`settingsFetchInputs`](../fetchmixin#getter-settingsfetchinputs)</span>

From [BaseDisplay](../basedisplay): <span id="getter-parenttrack">[`parentTrack`](../basedisplay#getter-parenttrack)</span>, <span id="getter-selectedfeatureid">[`selectedFeatureId`](../basedisplay#getter-selectedfeatureid)</span>, <span id="getter-renderingcomponent">[`RenderingComponent`](../basedisplay#getter-renderingcomponent)</span>, <span id="getter-displayblurb">[`DisplayBlurb`](../basedisplay#getter-displayblurb)</span>, <span id="getter-adapterconfig">[`adapterConfig`](../basedisplay#getter-adapterconfig)</span>, <span id="getter-isminimized">[`isMinimized`](../basedisplay#getter-isminimized)</span>, <span id="getter-hoveredfeature">[`hoveredFeature`](../basedisplay#getter-hoveredfeature)</span>, <span id="getter-featurenoun">[`featureNoun`](../basedisplay#getter-featurenoun)</span>, <span id="getter-featurewidgettype">[`featureWidgetType`](../basedisplay#getter-featurewidgettype)</span>, <span id="getter-livenotices">[`liveNotices`](../basedisplay#getter-livenotices)</span>, <span id="getter-plotkeys">[`plotKeys`](../basedisplay#getter-plotkeys)</span>, <span id="getter-plot">[`plot`](../basedisplay#getter-plot)</span>, <span id="getter-confignotices">[`configNotices`](../basedisplay#getter-confignotices)</span>, <span id="getter-notices">[`notices`](../basedisplay#getter-notices)</span>, <span id="getter-cornernotices">[`cornerNotices`](../basedisplay#getter-cornernotices)</span>, <span id="getter-plotexamples">[`plotExamples`](../basedisplay#getter-plotexamples)</span>, <span id="getter-configdocsurl">[`configDocsUrl`](../basedisplay#getter-configdocsurl)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-pickin">**pickIn**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(lanes: NameLanes, picked?: readonly string[]) =&gt; PickLane &#124; …</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(lanes: NameLanes, picked?: readonly string[]) =&gt; PickLane &#124; undefined</code></pre></dialog></span> | Which picked sequence each alignment of `lanes` lies on, or undefined where this level picks none out. `picked` is all of them unless said |
| <span id="method-getfeature">**getFeature**</span><br><code>(index: number) =&gt; FeatPos &#124; undefined</code> | The parent feature under an INSTANCE index, which the pick engine and the hover and click state hold; `getFeatureAtIndex` takes a feature index |
| <span id="method-getstretch">**getStretch**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(index, within?) =&gt; SyntenyBlockSide[] &#124; …</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(index: number, within?: SyntenyPickWithin) =&gt; SyntenyBlockSide[] &#124; undefined</code></pre></dialog></span> | Both sides of the stretch of matches under an INSTANCE index, or undefined where the feature is drawn as one block or the pointer was on an indel. The hover names it and a click centers on it. |

<details class="inherited-members" data-pagefind-ignore>
<summary>8 inherited methods from one model</summary>

From [BaseDisplay](../basedisplay): <span id="method-renderingprops">[`renderingProps`](../basedisplay#method-renderingprops)</span>, <span id="method-trackmenuitems">[`trackMenuItems`](../basedisplay#method-trackmenuitems)</span>, <span id="method-exportcandidates">[`exportCandidates`](../basedisplay#method-exportcandidates)</span>, <span id="method-exportedfeatures">[`exportedFeatures`](../basedisplay#method-exportedfeatures)</span>, <span id="method-configproblemsof">[`configProblemsOf`](../basedisplay#method-configproblemsof)</span>, <span id="method-liftplot">[`liftPlot`](../basedisplay#method-liftplot)</span>, <span id="method-plotproblems">[`plotProblems`](../basedisplay#method-plotproblems)</span>, <span id="method-plotwrites">[`plotWrites`](../basedisplay#method-plotwrites)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setrpcdata">**setRpcData**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(featureData, instanceData, regionSignature) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(featureData: SyntenyFeatureData &#124; undefined, instanceData: SyntenyGeometry &#124; undefined, regionSignature: string) =&gt; void</code></pre></dialog></span> | Set both feature and instance data in one MST action so downstream autoruns (upload, render) fire once per RPC completion, not twice.<br><br>The hover index and the context menu both describe the fetch being replaced and are dropped. The clicked feature is not: it is a name, and `clickedFeatureId` re-resolves it against whatever landed. |
| <span id="action-hidefeature">**hideFeature**</span><br><code>(feature: FeatPos) =&gt; void</code> |  |
| <span id="action-showallhidden">**showAllHidden**</span><br><code>() =&gt; void</code> |  |
| <span id="action-sethoveredinstanceidx">**setHoveredInstanceIdx**</span><br><code>(idx: number, within?: SyntenyPickWithin) =&gt; void</code> | Point the hover at one GPU instance, or -1 for none. The level's `setHoveredFeature` calls this, from a pick hit. |
| <span id="action-setclickedinstance">**setClickedInstance**</span><br><code>(idx: number) =&gt; void</code> | Point the click at one GPU instance, or -1 for none. Stores the feature behind it, not the index. |
| <span id="action-opencontextmenu">**openContextMenu**</span><br><code>(anchor: ClickCoord) =&gt; void</code> |  |
| <span id="action-closecontextmenu">**closeContextMenu**</span><br><code>() =&gt; void</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>18 inherited actions from 5 models</summary>

From [LodTierInfoMixin](../lodtierinfomixin): <span id="action-setadapterheader">[`setAdapterHeader`](../lodtierinfomixin#action-setadapterheader)</span>

From [ComparativeFetchMixin](../comparativefetchmixin): <span id="action-setassembliesswapped">[`setAssembliesSwapped`](../comparativefetchmixin#action-setassembliesswapped)</span>

From [KeyedFetchMixin](../keyedfetchmixin): <span id="action-commitfetchresult">[`commitFetchResult`](../keyedfetchmixin#action-commitfetchresult)</span>, <span id="action-reload">[`reload`](../keyedfetchmixin#action-reload)</span>

From [FetchMixin](../fetchmixin): <span id="action-seterror">[`setError`](../fetchmixin#action-seterror)</span>, <span id="action-setstatusmessage">[`setStatusMessage`](../fetchmixin#action-setstatusmessage)</span>, <span id="action-stopactivefetch">[`stopActiveFetch`](../fetchmixin#action-stopactivefetch)</span>, <span id="action-openstatusstream">[`openStatusStream`](../fetchmixin#action-openstatusstream)</span>, <span id="action-cancelfetch">[`cancelFetch`](../fetchmixin#action-cancelfetch)</span>, <span id="action-cancelfetchbyuser">[`cancelFetchByUser`](../fetchmixin#action-cancelfetchbyuser)</span>, <span id="action-beforedestroy">[`beforeDestroy`](../fetchmixin#action-beforedestroy)</span>, <span id="action-beginfetch">[`beginFetch`](../fetchmixin#action-beginfetch)</span>, <span id="action-endfetch">[`endFetch`](../fetchmixin#action-endfetch)</span>, <span id="action-lapseheldfetch">[`lapseHeldFetch`](../fetchmixin#action-lapseheldfetch)</span>, <span id="action-runfetch">[`runFetch`](../fetchmixin#action-runfetch)</span>

From [BaseDisplay](../basedisplay): <span id="action-clearhoveredfeature">[`clearHoveredFeature`](../basedisplay#action-clearhoveredfeature)</span>, <span id="action-applydisplaysettings">[`applyDisplaySettings`](../basedisplay#action-applydisplaysettings)</span>, <span id="action-applyplot">[`applyPlot`](../basedisplay#action-applyplot)</span>

</details>
