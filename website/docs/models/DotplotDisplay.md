---
id: dotplotdisplay
title: DotplotDisplay
description: "Draws a SyntenyTrack as a dot plot inside a DotplotView."
sidebar_label: Display -> DotplotDisplay
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `dotplot-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/dotplot-view/src/DotplotDisplay/stateModelFactory.tsx).

Draws a `SyntenyTrack` as a dot plot inside a `DotplotView`.

The configuration slots for this model are documented on its [config schema page](../../config/dotplotdisplay).

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-type">**type**</span><br><code>"DotplotDisplay"</code> | Always `"DotplotDisplay"`, the name a snapshot selects this model by. |
| <span id="property-configuration">**configuration**</span><br><code><a href="../../config/linearsyntenydisplay">LinearSyntenyDisplayConfig</a></code> | The config node this model reads its settings from, through `getConf`. Its slots are documented on its [config schema page](../../config/dotplotdisplay). |

<details class="inherited-members" data-pagefind-ignore>
<summary>1 inherited property from one model</summary>

From [BaseDisplay](../basedisplay): <span id="property-id">[`id`](../basedisplay#property-id)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-rpcdata">**rpcData**</span><br><code>DotplotRpcData &#124; undefined</code> | RPC-computed feature data |
| <span id="volatile-instancedata">**instanceData**</span><br><code>DotplotInstanceData &#124; undefined</code> | GPU-instance positions produced from rpcData, self-describing via embedded bpPerPx, with no colors in them. Rebuilt only when the data or the zoom changes; the palette is joined on top by the `geometry` getter. |
| <span id="volatile-geometryregionsignature">**geometryRegionSignature**</span><br><code>string &#124; undefined</code> | The `regionSignature` the fetch behind `rpcData` was laid out under — its positions are cumBp over the displayed regions' order, so they draw only while the axes still show it (`geometryCurrent`). The synteny twin stamps the same thing. |
| <span id="volatile-fetchwarnings">**fetchWarnings**</span><br><code>ComparativeWarning[]</code> | What the last completed fetch had to say about itself, written with the data it describes (see `setRpcData`). |
| <span id="volatile-hoveredsegmentidx">**hoveredSegmentIdx**</span><br><code>number</code> | Index into `instanceData`'s per-SEGMENT arrays of the line the pointer is nearest, or -1.<br><br>The segment rather than the feature, even though the tooltip and the highlight are both about the feature: the feature index derives from this one (`hoveredFeatureIdx` below), and the CIGAR operator under the cursor derives from nothing else — a CIGAR-detailed alignment is a staircase of segments and the pointer is on one step of it. `LinearSyntenyDisplay.hoveredInstanceIdx` makes the same choice, with `getFeature` translating.<br><br>It addresses `instanceData`, so both writers of that drop it — a zoom rebuilds the geometry without refetching. |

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
| <span id="getter-view">**view**</span><br><code><a href="../dotplotview">DotplotViewModel</a></code> | The plot this display draws into. One getter rather than a `getContainingView` cast per reader, the same way `LinearSyntenyDisplay.view` answers it.<br><br>This names the view type even though the view names this display back (`dotplotDisplays`). That mutual reference resolves only because both model types are declared as `interface … extends Instance<…>` rather than `type … = Instance<…>` — see ADR-055. |
| <span id="getter-displaykey">**displayKey**</span><br><code>number</code> | Stable slot on the view-shared backend. Hashed from the node id, not taken from the track's index, so hiding or reordering a sibling can't hand this display another's buffer. |
| <span id="getter-fetchlanded">**fetchLanded**</span><br><code>boolean</code> | `ComparativeFetchMixin`'s hook: a fetch has completed (data is present, even if it mapped zero features). Not a feature-count test — an empty-but-finished fetch has landed, otherwise an empty plot spins the loading overlay forever. |
| <span id="getter-hasdrawable">**hasDrawable**</span><br><code>boolean</code> | `ComparativeFetchMixin`'s hook, answered with the instance geometry rather than `fetchLanded` or the `geometry` computed: `svgReady` is polled outside any reactive context, and a `geometry` read there recolors every segment per poll. |
| <span id="getter-computedcolors">**computedColors**</span><br><code>Uint32Array&lt;ArrayBufferLike&gt; &#124; undefined</code> | Main-thread-computed per-segment colors — the gpuProps half of the rpcProps/gpuProps split. A color change recomputes this alone, without re-walking a single CIGAR.<br><br>This getter does not read the opacity level. It rides the shader's `alpha` uniform (and `drawDotplotInstances`' param) off `DotplotView.dotplotRenderState`, so the slider is a redraw, not a recolor — the same split synteny makes. A field's fade is (`opacityFade`). Baking it in would make every drag frame recompute this array, re-pack every instance and re-upload the buffer. |
| <span id="getter-paintedrefnameposition">**paintedRefNamePosition**</span><br><code>RefNamePosition &#124; undefined</code> | Where a refName sits in whichever axis' assembly `encoding.color` names — `Assembly.getRefNamePosition`, alias-aware — which the chromosome-painting modes hand the palette out by. Undefined for every other mode, and while the assembly is still loading — the color function falls back to its hash there.<br><br>It has to come from the assembly rather than from the features, because a color must not change with which chromosomes happen to be in view.<br><br>The dotplot twin of `LinearSyntenyDisplay.paintedRefNamePosition`, off the two axes instead of two stacked levels: 'query' is the horizontal axis (the feature's own refName lane) and 'target' the vertical (the mate's). |
| <span id="getter-paintedfield">**paintedField**</span><br><code>string &#124; undefined</code> | The view's `colorField` as this plot paints it. 'reference' is the horizontal axis, the one diagonalize orders the vertical against, so it paints as 'query' — the dotplot twin of `LinearSyntenyDisplay.paintedField`, which resolves it per level. |
| <span id="getter-trackcolor">**trackColor**</span><br><code>string</code> | This track's slot in the plot's palette, used by the `track` field. Assigned by the view, not locally: pinning a color on one track shifts which automatic slots its siblings can take. |
| <span id="getter-filterextras">**filterExtras**</span><br><code>FilterExtras</code> | What a `filter` reads beyond the color inputs: each alignment's length on the horizontal axis, and this track |
| <span id="getter-trackid">**trackId**</span><br><code>string</code> |  |
| <span id="getter-regionsignature">**regionSignature**</span><br><code>string</code> | Both axes' region sets as one string, from each axis' own precomputed `regionSignature` — the dotplot twin of `LinearSyntenyDisplay.regionSignature`. |
| <span id="getter-geometrycurrent">**geometryCurrent**</span><br><code>boolean</code> | The held positions were laid out under the regions the axes show now. Re-ordering the chromosomes moves every cumBp coordinate and nothing rebuilds them main-thread, so without this the canvas draws the old layout for the debounce plus the round trip — every alignment against the wrong chromosome. `LinearSyntenyDisplay.geometryCurrent` is the same call. |
| <span id="getter-geometry">**geometry**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ colors: Uint32Array&lt;…&gt;; x1: Float64Array&lt;…&gt;; … } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ colors: Uint32Array&lt;ArrayBufferLike&gt;; x1: Float64Array&lt;ArrayBufferLike&gt;; y1: Float64Array&lt;ArrayBufferLike&gt;; x2: Float64Array&lt;ArrayBufferLike&gt;; y2: Float64Array&lt;ArrayBufferLike&gt;; segmentOps: Uint8Array&lt;ArrayBufferLike&gt;; instanceCount: number; baseH: number; baseV: number; instanceFeatureIdx: Uint32Array&lt;ArrayBufferLike&gt;; instancePlacementIdx?: Uint32Array&lt;ArrayBufferLike&gt;; } &#124; undefined</code></pre></dialog></span> | Instance positions joined with the computed colors: what the backends upload and what SVG export draws. The view's upload autorun reads this, so a palette change re-uploads without rebuilding geometry. Undefined while the geometry describes a region order the axes have left. |
| <span id="getter-hoveredfeatureidx">**hoveredFeatureIdx**</span><br><code>number</code> | Index into `rpcData`'s per-FEATURE arrays of the alignment the pointer is over, or -1. Derived rather than stored, so it cannot disagree with `hoveredSegmentIdx` about which alignment that is.<br><br>Not `instanceFeatureIdx[i] ?? i`: an out-of-range segment index reads `undefined` there, and falling back to the raw index would answer with a different feature rather than with nothing. Same reasoning as `LinearSyntenyDisplay.getFeature`.<br><br>Gated on `geometryCurrent` with the drawing: a reorder does not go through `setRpcData`, so a surviving index would name the wrong alignment over a canvas drawing nothing. |
| <span id="getter-tooltiplines">**tooltipLines**</span><br><code>string[] &#124; undefined</code> | The hovered feature's tooltip, as lines, or undefined when nothing is hovered. The dotplot twin of `LinearSyntenyDisplay.tooltipLines`; both feed `ComparativeTooltip`, which renders lines as text nodes — see `getDotplotTooltipLines`. |
| <span id="getter-hoveredfeaturehighlight">**hoveredFeatureHighlight**</span><br><code>DotplotHoverHighlight &#124; undefined</code> | The hovered feature redrawn over the canvas: an SVG path of its segments in plot px, plus its packed color as CSS.<br><br>The hover shading comes entirely from this getter; neither renderer draws it. Synteny boosts alpha and darkens rgb per fragment from a `hoveredFeatureId` uniform, which costs an instance lane, a uniform, a hand-written Canvas2D twin of the same arithmetic, and a broken color run in `drawDotplotInstances`' batcher. Restroking one feature — a handful of segments — over the shared canvas needs none of that, and is backend-agnostic by construction: it draws the same over the GPU canvas and the Canvas2D fallback because it never asks which one painted. `renderSvg` deliberately does not draw it — an off-screen export has no pointer, and a transient hover has no business in a figure.<br><br>The cue is opacity + width, not hue: the plot's `alpha` slider routinely sits at 0.2, so restroking opaque and a few px wider is exactly synteny's "the hovered one goes solid". The highlight adds no color, because every hue is already in use — category10 paints the chromosome modes, and red/blue/black are the strand and default schemes.<br><br>Recomputes on pan (through `plotTransform`'s `viewBpH`/`viewBpV`), so the highlight stays on its feature, and only while something is hovered. `plotTransform` rather than `dotplotRenderState`, which also holds `alpha` and `lineWidth` — an opacity drag would rebuild this path once a frame for a value it does not read. |
| <span id="getter-hoveredsegmentrange">**hoveredSegmentRange**</span><br><code>readonly [number, number] &#124; undefined</code> | The hovered feature's segments as `[start, end)`, or undefined when nothing is hovered or the feature has no segments any more, as when `minAlignmentLength` was raised past it while the pointer sat still. |
| <span id="getter-hoveredstretchpath">**hoveredStretchPath**</span><br><code>string &#124; undefined</code> | The stretch of matches or the indel under the pointer, restroked heavier over `hoveredFeatureHighlight`. Undefined where that stretch is the whole alignment, which the feature's own restroke already is. Its own getter, so a pointer moving segment to segment rebuilds this short path and not the whole alignment's. |
| <span id="getter-fetchregions">**fetchRegions**</span><br><code>Region[]</code> | The h-axis fetch window: the axis widened by the pan buffer and snapped outward to a grid of buffers (`Dotplot1DView.fetchRegions`), so a pan within the buffer neither refetches nor exposes an unfetched strip, and zoomed out it becomes the whole displayed region. The v axis is deliberately not scoped: the fetch is one-dimensional (h regions in, every mate out), so a vertical pan needs no data the h window didn't already bring, and must never trigger a refetch.<br><br>Unlike synteny, nothing culls this window again in the worker — executeDotplotFeaturesAndPositions maps every feature it is handed — so the window's only job is to be a superset of what's on screen. |
| <span id="getter-viewsignature">**viewSignature**</span><br><code>string</code> | `KeyedFetchMixin`'s hook, this display's half of `currentFetchKey`: the fetch-input signature (see fetchKey.ts) for the view's current state. The mixin appends the settings and adapter axes. Reactive: recomputes when either axis's zoom or displayed-region order/orientation changes, or when a pan moves the h axis into a new snapped fetch window. As a computed it only notifies when the string itself changes, which is what lets the fetch autorun track it and stay quiet through sub-buffer pans. |
| <span id="getter-lodtier">**lodTier**</span><br><code>LodTier</code> | The detail tier this plot's fetch asks the adapter for. Resolved here on the main thread, not adapter-side from `bpPerPx`, so it is part of `currentFetchKey` — see `resolveLodTier`. Both axes feed it: CIGAR detail is worth drawing when a block is wide on either one, so dropping to the no-CIGAR tier is only safe once both are past the threshold. The tier the adapter will serve once `lodTierInfo` has landed: a file with no coarse tier is 'fine' at any zoom, and the threshold is clamped up to the file's `--coarse` bound. |
| <span id="getter-displayphase">**displayPhase**</span><br><code>DisplayStatusPhase</code> | The display's own mutually-exclusive state, the way every LGV display publishes one — so `AppReadyMarker` counts this display's fetch, and the app stops reporting itself ready over a plot that is still working. Ranked by `comparativeDisplayPhase`, off the shared canvas's `surfaceReadiness` and this display's own fetch state.<br><br>`DisplayStatusPhase`, not `DisplayPhase`: the view owns the rendering backend, so this display can never be the one to report a backend failure. |
| <span id="getter-warnings">**warnings**</span><br><code>ComparativeWarning[]</code> | Per-render fetch warnings, plus the load-time reversed-assembly hint and a filter naming a field no alignment has. |

<details class="inherited-members" data-pagefind-ignore>
<summary>32 inherited getters from 5 models</summary>

From [LodTierInfoMixin](../lodtierinfomixin): <span id="getter-adapterheader">[`adapterHeader`](../lodtierinfomixin#getter-adapterheader)</span>, <span id="getter-lodtierinfo">[`lodTierInfo`](../lodtierinfomixin#getter-lodtierinfo)</span>

From [ComparativeFetchMixin](../comparativefetchmixin): <span id="getter-loading">[`loading`](../comparativefetchmixin#getter-loading)</span>, <span id="getter-refetching">[`refetching`](../comparativefetchmixin#getter-refetching)</span>, <span id="getter-svgready">[`svgReady`](../comparativefetchmixin#getter-svgready)</span>

From [KeyedFetchMixin](../keyedfetchmixin): <span id="getter-datasuperseded">[`dataSuperseded`](../keyedfetchmixin#getter-datasuperseded)</span>, <span id="getter-currentfetchkey">[`currentFetchKey`](../keyedfetchmixin#getter-currentfetchkey)</span>, <span id="getter-datacurrent">[`dataCurrent`](../keyedfetchmixin#getter-datacurrent)</span>

From [FetchMixin](../fetchmixin): <span id="getter-isloading">[`isLoading`](../fetchmixin#getter-isloading)</span>, <span id="getter-isloadingorcanceled">[`isLoadingOrCanceled`](../fetchmixin#getter-isloadingorcanceled)</span>, <span id="getter-fetchinert">[`fetchInert`](../fetchmixin#getter-fetchinert)</span>, <span id="getter-awaitingprerequisite">[`awaitingPrerequisite`](../fetchmixin#getter-awaitingprerequisite)</span>, <span id="getter-awaitingdependentdata">[`awaitingDependentData`](../fetchmixin#getter-awaitingdependentdata)</span>, <span id="getter-fetchheld">[`fetchHeld`](../fetchmixin#getter-fetchheld)</span>, <span id="getter-settingsfetchinputs">[`settingsFetchInputs`](../fetchmixin#getter-settingsfetchinputs)</span>

From [BaseDisplay](../basedisplay): <span id="getter-parenttrack">[`parentTrack`](../basedisplay#getter-parenttrack)</span>, <span id="getter-selectedfeatureid">[`selectedFeatureId`](../basedisplay#getter-selectedfeatureid)</span>, <span id="getter-renderingcomponent">[`RenderingComponent`](../basedisplay#getter-renderingcomponent)</span>, <span id="getter-displayblurb">[`DisplayBlurb`](../basedisplay#getter-displayblurb)</span>, <span id="getter-adapterconfig">[`adapterConfig`](../basedisplay#getter-adapterconfig)</span>, <span id="getter-isminimized">[`isMinimized`](../basedisplay#getter-isminimized)</span>, <span id="getter-hoveredfeature">[`hoveredFeature`](../basedisplay#getter-hoveredfeature)</span>, <span id="getter-featurenoun">[`featureNoun`](../basedisplay#getter-featurenoun)</span>, <span id="getter-featurewidgettype">[`featureWidgetType`](../basedisplay#getter-featurewidgettype)</span>, <span id="getter-livenotices">[`liveNotices`](../basedisplay#getter-livenotices)</span>, <span id="getter-plotkeys">[`plotKeys`](../basedisplay#getter-plotkeys)</span>, <span id="getter-plot">[`plot`](../basedisplay#getter-plot)</span>, <span id="getter-confignotices">[`configNotices`](../basedisplay#getter-confignotices)</span>, <span id="getter-notices">[`notices`](../basedisplay#getter-notices)</span>, <span id="getter-cornernotices">[`cornerNotices`](../basedisplay#getter-cornernotices)</span>, <span id="getter-plotexamples">[`plotExamples`](../basedisplay#getter-plotexamples)</span>, <span id="getter-configdocsurl">[`configDocsUrl`](../basedisplay#getter-configdocsurl)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-segmentspath">**segmentsPath**</span><br><code>(from: number, to: number) =&gt; string</code> | Segments `[from, to)` as an SVG path in plot px, through the shared reconstruction, so a restroke lands on the pixels the canvas painted. |
| <span id="method-rendersvg">**renderSvg**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(opts: ViewExportSvgOptions &amp; {…}) =&gt; Promise&lt;Element &#124; null&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(opts: ViewExportSvgOptions &amp; { theme?: ThemeOptions; }) =&gt; Promise&lt;Element &#124; null&gt;</code></pre></dialog></span> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>8 inherited methods from one model</summary>

From [BaseDisplay](../basedisplay): <span id="method-renderingprops">[`renderingProps`](../basedisplay#method-renderingprops)</span>, <span id="method-trackmenuitems">[`trackMenuItems`](../basedisplay#method-trackmenuitems)</span>, <span id="method-exportcandidates">[`exportCandidates`](../basedisplay#method-exportcandidates)</span>, <span id="method-exportedfeatures">[`exportedFeatures`](../basedisplay#method-exportedfeatures)</span>, <span id="method-configproblemsof">[`configProblemsOf`](../basedisplay#method-configproblemsof)</span>, <span id="method-liftplot">[`liftPlot`](../basedisplay#method-liftplot)</span>, <span id="method-plotproblems">[`plotProblems`](../basedisplay#method-plotproblems)</span>, <span id="method-plotwrites">[`plotWrites`](../basedisplay#method-plotwrites)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setrpcdata">**setRpcData**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(data, warnings, regionSignature) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(data: DotplotRpcData, warnings: ComparativeWarning[], regionSignature: string) =&gt; void</code></pre></dialog></span> | Commits a fetch result and the warnings it raised, tagged with the key it was fetched for. One action, not three: the warnings describe this result, so writing them separately let a failed refetch leave the last result's warnings standing over data they no longer describe, and each extra action is another round of the view's warning/upload observers per RPC completion. `LinearSyntenyDisplay.setRpcData` takes its feature and instance data together for the same reason.<br><br>This action leaves the loading flags alone: it runs as `installComparativeFetchAutorun`'s `commit`, whose `finally` clears `isLoading` and the status line under the same staleness guard.<br><br>This display does not override `setError`: the two callers that set one (the fetch skeleton's `catch`, `afterAttach`'s) already log it, so an override would print every fetch failure twice, and would have to special-case `undefined` because the skeleton clears the error through the same setter before every fetch. |
| <span id="action-setinstancedata">**setInstanceData**</span><br><code>(data: DotplotInstanceData &#124; undefined) =&gt; void</code> |  |
| <span id="action-sethoveredsegmentidx">**setHoveredSegmentIdx**</span><br><code>(idx: number) =&gt; void</code> | Written by the view's `setHoveredFeature`, which points the whole plot's hover at one hit — never per display from a component, so the N writes form one MobX batch. |

<details class="inherited-members" data-pagefind-ignore>
<summary>18 inherited actions from 5 models</summary>

From [LodTierInfoMixin](../lodtierinfomixin): <span id="action-setadapterheader">[`setAdapterHeader`](../lodtierinfomixin#action-setadapterheader)</span>

From [ComparativeFetchMixin](../comparativefetchmixin): <span id="action-setassembliesswapped">[`setAssembliesSwapped`](../comparativefetchmixin#action-setassembliesswapped)</span>

From [KeyedFetchMixin](../keyedfetchmixin): <span id="action-commitfetchresult">[`commitFetchResult`](../keyedfetchmixin#action-commitfetchresult)</span>, <span id="action-reload">[`reload`](../keyedfetchmixin#action-reload)</span>

From [FetchMixin](../fetchmixin): <span id="action-seterror">[`setError`](../fetchmixin#action-seterror)</span>, <span id="action-setstatusmessage">[`setStatusMessage`](../fetchmixin#action-setstatusmessage)</span>, <span id="action-stopactivefetch">[`stopActiveFetch`](../fetchmixin#action-stopactivefetch)</span>, <span id="action-openstatusstream">[`openStatusStream`](../fetchmixin#action-openstatusstream)</span>, <span id="action-cancelfetch">[`cancelFetch`](../fetchmixin#action-cancelfetch)</span>, <span id="action-cancelfetchbyuser">[`cancelFetchByUser`](../fetchmixin#action-cancelfetchbyuser)</span>, <span id="action-beforedestroy">[`beforeDestroy`](../fetchmixin#action-beforedestroy)</span>, <span id="action-beginfetch">[`beginFetch`](../fetchmixin#action-beginfetch)</span>, <span id="action-endfetch">[`endFetch`](../fetchmixin#action-endfetch)</span>, <span id="action-lapseheldfetch">[`lapseHeldFetch`](../fetchmixin#action-lapseheldfetch)</span>, <span id="action-runfetch">[`runFetch`](../fetchmixin#action-runfetch)</span>

From [BaseDisplay](../basedisplay): <span id="action-clearhoveredfeature">[`clearHoveredFeature`](../basedisplay#action-clearhoveredfeature)</span>, <span id="action-applydisplaysettings">[`applyDisplaySettings`](../basedisplay#action-applydisplaysettings)</span>, <span id="action-applyplot">[`applyPlot`](../basedisplay#action-applyplot)</span>

</details>
