---
id: chordsyntenydisplay
title: ChordSyntenyDisplay
description: "Draws a SyntenyTrack in a CircularView, with a ribbon joining the two spans of each alignment."
sidebar_label: Display -> ChordSyntenyDisplay
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `circular-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/circular-view/src/ChordSyntenyDisplay/models/stateModelFactory.ts).

Draws a `SyntenyTrack` in a `CircularView`, with a ribbon joining the two
spans of each alignment.

## Example usage

The circular-view display for a `SyntenyTrack`: each alignment is drawn as a
ribbon between its span on one side and its mate's span on the other, so an
inversion reads as a twist. The track config below is what creates it; its
colors are the config slots on [](/docs/config/chordsyntenydisplay):

```js
{
  type: 'SyntenyTrack',
  trackId: 'volvox_self',
  name: 'Volvox self-alignment',
  assemblyNames: ['volvox', 'volvox'],
  adapter: {
    type: 'PAFAdapter',
    uri: 'https://example.com/volvox_self.paf',
    queryAssembly: 'volvox',
    targetAssembly: 'volvox',
  },
  displays: [
    {
      type: 'ChordSyntenyDisplay',
      displayId: 'volvox_self-ChordSyntenyDisplay',
    },
  ],
}
```

A track aligning two assemblies needs both of them on the circle, which is
the view's `assembly: ['hg38', 'mm39']` — see the
[synteny track guide](/docs/config_guides/synteny_track).

The configuration slots for this model are documented on its [config schema page](../../config/chordsyntenydisplay).

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-type">**type**</span><br><code>"ChordSyntenyDisplay"</code> | Always `"ChordSyntenyDisplay"`, the name a snapshot selects this model by. |
| <span id="property-configuration">**configuration**</span><br><code><a href="../../config/chordsyntenydisplay">ChordSyntenyDisplayConfig</a></code> | The config node this model reads its settings from, through `getConf`. Its slots are documented on its [config schema page](../../config/chordsyntenydisplay). |

<details class="inherited-members" data-pagefind-ignore>
<summary>1 inherited property from one model</summary>

From [BaseDisplay](../basedisplay): <span id="property-id">[`id`](../basedisplay#property-id)</span>

</details>

## Volatiles

<details class="inherited-members" data-pagefind-ignore open>
<summary>8 inherited volatiles from 3 models</summary>

From [BaseChordDisplay](../basechorddisplay): <span id="volatile-features">[`features`](../basechorddisplay#volatile-features)</span>, <span id="volatile-reloadcounter">[`reloadCounter`](../basechorddisplay#volatile-reloadcounter)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="volatile-forceloadtrack">[`forceLoadTrack`](../regiontoolargemixin#volatile-forceloadtrack)</span>, <span id="volatile-byteestimate">[`byteEstimate`](../regiontoolargemixin#volatile-byteestimate)</span>, <span id="volatile-gatemeasuredviewportkey">[`gateMeasuredViewportKey`](../regiontoolargemixin#volatile-gatemeasuredviewportkey)</span>

From [BaseDisplay](../basedisplay): <span id="volatile-error">[`error`](../basedisplay#volatile-error)</span>, <span id="volatile-statusmessage">[`statusMessage`](../basedisplay#volatile-statusmessage)</span>, <span id="volatile-statusprogress">[`statusProgress`](../basedisplay#volatile-statusprogress)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-ready">**ready**</span><br><code>boolean</code> | `loaded`, and no reorder this launch asked for still owed. Ribbons drawn before it would be drawn against the arcs it is about to move; a reorder that failed keeps this false and shows as `displayPhase` error, so a capture never commits the hairball |
| <span id="getter-displayerror">**displayError**</span><br><code>unknown</code> | the fetch's error, or else the owed reorder's |
| <span id="getter-featurenoun">**featureNoun**</span><br><code>string</code> |  |
| <span id="getter-attributeranges">**attributeRanges**</span><br><code>Record&lt;string, AttributeRange&gt;</code> | the span or label list each color channel covers over the held alignments, which the view's ramps and key scale to |
| <span id="getter-channelnames">**channelNames**</span><br><code>string[]</code> | the color channels the view's modes can paint: the preset measurements and the columns the adapter declares |
| <span id="getter-alignmentends">**alignmentEnds**</span><br><code>AlignmentEnds[]</code> | each held alignment's two ends by its place in `features`, on the circle's assemblies and in their canonical refNames: resolved once per fetch, which everything placing, coloring or reordering the alignments reads |
| <span id="getter-colorinputs">**colorInputs**</span><br><code>ColorFunctionInputs</code> | the held alignments as the lanes a color or a filter reads |
| <span id="getter-filterextras">**filterExtras**</span><br><code>{ trackId: string; lengthOf: (i: number) =&gt; number; }</code> | what a filter reads beyond `colorInputs`: this track, and each alignment's length |
| <span id="getter-warnings">**warnings**</span><br><code>ComparativeWarning[]</code> | a filter naming a field no alignment has, which the view's controls report |
| <span id="getter-bpperpx">**bpPerPx**</span><br><code>number</code> | bp per pixel along the chord circle |
| <span id="getter-alignmentspans">**alignmentSpans**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ first: {…}; second: { starts: Float64Array&lt;…&gt;; … }; }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ first: { starts: Float64Array&lt;ArrayBuffer&gt;; ends: Float64Array&lt;ArrayBuffer&gt;; refNameIds: Uint32Array&lt;ArrayBuffer&gt;; }; second: { starts: Float64Array&lt;ArrayBuffer&gt;; ends: Float64Array&lt;ArrayBuffer&gt;; refNameIds: Uint32Array&lt;ArrayBuffer&gt;; }; }</code></pre></dialog></span> | each alignment's span on the first genome and on the second, which is the same again for one with no mate. A sequence is told by its assembly too, since two genomes share the name chr1 |
| <span id="getter-floorzoom">**floorZoom**</span><br><code>number</code> | the circle's zoom as the automatic floor reads it, in half doublings |
| <span id="getter-shortfloor">**shortFloor**</span><br><code>ShortFloor</code> | the alignments hidden as too short to see at this zoom, of those the view's `filter` admits. A picked sequence it would take half or more of draws whole |
| <span id="getter-untangled">**untangled**</span><br><code>boolean</code> | whether hiding them left few enough ribbons that none need fading |
| <span id="getter-alignmentaxes">**alignmentAxes**</span><br><code>[AxisSpans, AxisSpans]</code> | both spans of each alignment at the zoom the floor reads |
| <span id="getter-drawnpredicates">**drawnPredicates**</span><br><code>FieldPredicate[]</code> | what a ribbon must pass to be drawn: the view's `filter` and the automatic floor |
| <span id="getter-ribboncolors">**ribbonColors**</span><br><code>Uint32Array&lt;ArrayBufferLike&gt;</code> | each alignment's packed color under the view's `encoding.color`, by its place in `features`. A chromosome mode paints the ideogram color of the chromosome it joins, so a ribbon matches the arc it leaves; a label the view hides paints at zero alpha |
| <span id="getter-shapealpha">**shapeAlpha**</span><br><code>number</code> | the fill opacity every resting ribbon draws at, the view's `opacityLevel`; a ribbon's own color alpha (an `encoding.color.value`'s, an `encoding.opacity` field's fade) rides its lane |
| <span id="getter-ribbonfeet">**ribbonFeet**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ x1: Float32Array&lt;…&gt;; x2: Float32Array&lt;…&gt;; … }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ x1: Float32Array&lt;ArrayBuffer&gt;; x2: Float32Array&lt;ArrayBuffer&gt;; y1: Float32Array&lt;ArrayBuffer&gt;; y2: Float32Array&lt;ArrayBuffer&gt;; xGaps: Uint32Array&lt;ArrayBuffer&gt;; yGaps: Uint32Array&lt;ArrayBuffer&gt;; xSlice: Int32Array&lt;ArrayBuffer&gt;; ySlice: Int32Array&lt;ArrayBuffer&gt;; strand: Float32Array&lt;ArrayBuffer&gt;; }</code></pre></dialog></span> | every held alignment's feet on the circle's unrolled axis and the slice index of each end, -1 off the circle, by its place in `features`: rebuilt by a fetch or a change to the regions, never by a recolor, a zoom or a rotation |
| <span id="getter-leftgrey">**leftGrey**</span><br><code>((i: number) =&gt; boolean) &#124; undefined</code> | whether an alignment is one a pick leaves grey, undefined for no pick |
| <span id="getter-ribbonpicks">**ribbonPicks**</span><br><code>Uint32Array&lt;ArrayBufferLike&gt;</code> | the alignments the canvas draws, by their place in `features`, those a pick leaves grey first and then the widest, so every narrower ribbon draws over them: both ends on the circle, and not hidden by the view's color or its `filter`, which `ribbonColors` paints at zero alpha |
| <span id="getter-ribbonlanes">**ribbonLanes**</span><br><code>RibbonLanes</code> | the drawn alignments as the ribbon mark's lanes, each in its color at that color's own alpha |
| <span id="getter-paintedassemblyname">**paintedAssemblyName**</span><br><code>string &#124; undefined</code> | the genome whose ideogram this track paints: the second of the two it joins on the circle, none for a genome aligned to itself |
| <span id="getter-paintspans">**paintSpans**</span><br><code>ReadonlyMap&lt;number, PaintRun[]&gt;</code> | the stretches of each painted-genome slice covered by the drawn ribbons, by slice index, each in the ideogram color of the first genome's chromosome it comes from; what `ideogramPaint` bins, and unchanged by a zoom |
| <span id="getter-ideogrampaint">**ideogramPaint**</span><br><code>ReadonlyMap&lt;string, PaintRun[]&gt;</code> | the painted genome's ideogram, by slice key: each stretch in the color of the first genome's chromosome that the drawn ribbons over it mostly come from, one bin per CSS px |
| <span id="getter-drawnlanes">**drawnLanes**</span><br><code>RibbonLanes</code> | the ribbon lanes |
| <span id="getter-cappedmeanspanpx">**cappedMeanSpanPx**</span><br><code>number</code> | the drawn alignments' mean span on screen, each counted at no more than the width the thin fade stops caring about, which the view's 'auto' fade is decided on |
| <span id="getter-legendcolor">**legendColor**</span><br><code>string &#124; undefined</code> | the ribbon fill the circle's key shows: the one color every ribbon paints when the view's mode has no key of its own |
| <span id="getter-partnerspansbyslice">**partnerSpansBySlice**</span><br><code>ReadonlyMap&lt;number, PartnerSpan[]&gt;</code> | each drawn alignment's stretch on each slice it touches, by slice index, named by the chromosome at its other end, with that chromosome's genome where the track joins two |
| <span id="getter-chordcell">**chordCell**</span><br><code>ChordCell &#124; undefined</code> | what the view's canvas draws for this display: its lanes while it is ready, nothing while its loading or error ring covers the circle |
| <span id="getter-shapestestid">**shapesTestId**</span><br><code>string</code> | the test id on the ribbon paths' group, on screen and in the export |

<details class="inherited-members" data-pagefind-ignore>
<summary>55 inherited getters from 3 models</summary>

From [BaseChordDisplay](../basechorddisplay): <span id="getter-view">[`view`](../basechorddisplay#getter-view)</span>, <span id="getter-trackname">[`trackName`](../basechorddisplay#getter-trackname)</span>, <span id="getter-trackassemblynames">[`trackAssemblyNames`](../basechorddisplay#getter-trackassemblynames)</span>, <span id="getter-trackregions">[`trackRegions`](../basechorddisplay#getter-trackregions)</span>, <span id="getter-fetchinert">[`fetchInert`](../basechorddisplay#getter-fetchinert)</span>, <span id="getter-loaded">[`loaded`](../basechorddisplay#getter-loaded)</span>, <span id="getter-settingsfetchinputs">[`settingsFetchInputs`](../basechorddisplay#getter-settingsfetchinputs)</span>, <span id="getter-svgready">[`svgReady`](../basechorddisplay#getter-svgready)</span>, <span id="getter-displayphase">[`displayPhase`](../basechorddisplay#getter-displayphase)</span>, <span id="getter-radiuspx">[`radiusPx`](../basechorddisplay#getter-radiuspx)</span>, <span id="getter-curvedepth">[`curveDepth`](../basechorddisplay#getter-curvedepth)</span>, <span id="getter-bezierradius">[`bezierRadius`](../basechorddisplay#getter-bezierradius)</span>, <span id="getter-hoveredfeatureid">[`hoveredFeatureId`](../basechorddisplay#getter-hoveredfeatureid)</span>, <span id="getter-figurestage">[`figureStage`](../basechorddisplay#getter-figurestage)</span>, <span id="getter-laneindexbyid">[`laneIndexById`](../basechorddisplay#getter-laneindexbyid)</span>, <span id="getter-drawncount">[`drawnCount`](../basechorddisplay#getter-drawncount)</span>, <span id="getter-shapes">[`shapes`](../basechorddisplay#getter-shapes)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="getter-gateenabled">[`gateEnabled`](../regiontoolargemixin#getter-gateenabled)</span>, <span id="getter-bytegateadapterconfig">[`byteGateAdapterConfig`](../regiontoolargemixin#getter-bytegateadapterconfig)</span>, <span id="getter-densitytoolarge">[`densityTooLarge`](../regiontoolargemixin#getter-densitytoolarge)</span>, <span id="getter-bytegateadapterpath">[`byteGateAdapterPath`](../regiontoolargemixin#getter-bytegateadapterpath)</span>, <span id="getter-adapterfetchsizelimit">[`adapterFetchSizeLimit`](../regiontoolargemixin#getter-adapterfetchsizelimit)</span>, <span id="getter-gateviewportspanbp">[`gateViewportSpanBp`](../regiontoolargemixin#getter-gateviewportspanbp)</span>, <span id="getter-gateviewport">[`gateViewport`](../regiontoolargemixin#getter-gateviewport)</span>, <span id="getter-configuredfetchsizelimit">[`configuredFetchSizeLimit`](../regiontoolargemixin#getter-configuredfetchsizelimit)</span>, <span id="getter-writtenfetchsizelimit">[`writtenFetchSizeLimit`](../regiontoolargemixin#getter-writtenfetchsizelimit)</span>, <span id="getter-configforceload">[`configForceLoad`](../regiontoolargemixin#getter-configforceload)</span>, <span id="getter-aboveforceloadfloor">[`aboveForceLoadFloor`](../regiontoolargemixin#getter-aboveforceloadfloor)</span>, <span id="getter-gateexempt">[`gateExempt`](../regiontoolargemixin#getter-gateexempt)</span>, <span id="getter-estimatedfetchbytes">[`estimatedFetchBytes`](../regiontoolargemixin#getter-estimatedfetchbytes)</span>, <span id="getter-gatebytelimit">[`gateByteLimit`](../regiontoolargemixin#getter-gatebytelimit)</span>, <span id="getter-gateactive">[`gateActive`](../regiontoolargemixin#getter-gateactive)</span>, <span id="getter-gatemeasurementstale">[`gateMeasurementStale`](../regiontoolargemixin#getter-gatemeasurementstale)</span>, <span id="getter-densitygateactive">[`densityGateActive`](../regiontoolargemixin#getter-densitygateactive)</span>, <span id="getter-toolargestatus">[`tooLargeStatus`](../regiontoolargemixin#getter-toolargestatus)</span>, <span id="getter-regiontoolarge">[`regionTooLarge`](../regiontoolargemixin#getter-regiontoolarge)</span>, <span id="getter-regiontoolargereason">[`regionTooLargeReason`](../regiontoolargemixin#getter-regiontoolargereason)</span>, <span id="getter-zoomcanreleasegate">[`zoomCanReleaseGate`](../regiontoolargemixin#getter-zoomcanreleasegate)</span>, <span id="getter-gateskipsmeasuredviewport">[`gateSkipsMeasuredViewport`](../regiontoolargemixin#getter-gateskipsmeasuredviewport)</span>

From [BaseDisplay](../basedisplay): <span id="getter-parenttrack">[`parentTrack`](../basedisplay#getter-parenttrack)</span>, <span id="getter-selectedfeatureid">[`selectedFeatureId`](../basedisplay#getter-selectedfeatureid)</span>, <span id="getter-renderingcomponent">[`RenderingComponent`](../basedisplay#getter-renderingcomponent)</span>, <span id="getter-displayblurb">[`DisplayBlurb`](../basedisplay#getter-displayblurb)</span>, <span id="getter-adapterconfig">[`adapterConfig`](../basedisplay#getter-adapterconfig)</span>, <span id="getter-isminimized">[`isMinimized`](../basedisplay#getter-isminimized)</span>, <span id="getter-hoveredfeature">[`hoveredFeature`](../basedisplay#getter-hoveredfeature)</span>, <span id="getter-featurewidgettype">[`featureWidgetType`](../basedisplay#getter-featurewidgettype)</span>, <span id="getter-livenotices">[`liveNotices`](../basedisplay#getter-livenotices)</span>, <span id="getter-plotkeys">[`plotKeys`](../basedisplay#getter-plotkeys)</span>, <span id="getter-plot">[`plot`](../basedisplay#getter-plot)</span>, <span id="getter-confignotices">[`configNotices`](../basedisplay#getter-confignotices)</span>, <span id="getter-notices">[`notices`](../basedisplay#getter-notices)</span>, <span id="getter-cornernotices">[`cornerNotices`](../basedisplay#getter-cornernotices)</span>, <span id="getter-plotexamples">[`plotExamples`](../basedisplay#getter-plotexamples)</span>, <span id="getter-configdocsurl">[`configDocsUrl`](../basedisplay#getter-configdocsurl)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-pickin">**pickIn**</span><br><code>(picked?: readonly string[]) =&gt; PickLane &#124; undefined</code> | which picked sequence each alignment lies on, undefined for no pick. `picked` is all of them unless said |
| <span id="method-shapeat">**shapeAt**</span><br><code>(i: number, stage: ChordStage) =&gt; RibbonShape</code> | lane `i` as the SVG side draws it, on `stage` |
| <span id="method-shapelabel">**shapeLabel**</span><br><code>(feature: Feature) =&gt; string</code> |  |
| <span id="method-alignmentsbetween">**alignmentsBetween**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(referenceAssembly, currentAssembly) =&gt; AlignmentData[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(referenceAssembly: string, currentAssembly: string) =&gt; AlignmentData[]</code></pre></dialog></span> | the held alignments joining two assemblies on the circle, in canonical refNames and oriented reference side first, which is what the view's reorder reads instead of fetching the file again |
| <span id="method-partnerspans">**partnerSpans**</span><br><code>(index: number) =&gt; PartnerSpan[]</code> | each drawn alignment's stretch on slice `index`, named by the chromosome at its other end |
| <span id="method-laneat">**laneAt**</span><br><code>(x: number, y: number) =&gt; number &#124; undefined</code> | the topmost ribbon covering a figure point, measured on the unrotated figure so a rotation keeps the held geometry |
| <span id="method-rendersvg">**renderSvg**</span><br><code>() =&gt; Promise&lt;Element &#124; null&gt;</code> |  |
| <span id="method-trackmenuitems">**trackMenuItems**</span><br><code>() =&gt; MenuItem[]</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>18 inherited methods from 3 models</summary>

From [BaseChordDisplay](../basechorddisplay): <span id="method-stageat">[`stageAt`](../basechorddisplay#method-stageat)</span>, <span id="method-shapefor">[`shapeFor`](../basechorddisplay#method-shapefor)</span>, <span id="method-shapesat">[`shapesAt`](../basechorddisplay#method-shapesat)</span>, <span id="method-shapepathfor">[`shapePathFor`](../basechorddisplay#method-shapepathfor)</span>, <span id="method-hitat">[`hitAt`](../basechorddisplay#method-hitat)</span>, <span id="method-assemblyof">[`assemblyOf`](../basechorddisplay#method-assemblyof)</span>, <span id="method-canonicalrefname">[`canonicalRefName`](../basechorddisplay#method-canonicalrefname)</span>, <span id="method-placeend">[`placeEnd`](../basechorddisplay#method-placeend)</span>, <span id="method-axisslice">[`axisSlice`](../basechorddisplay#method-axisslice)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="method-gatefetchstate">[`gateFetchState`](../regiontoolargemixin#method-gatefetchstate)</span>, <span id="method-resolvedbytelimit">[`resolvedByteLimit`](../regiontoolargemixin#method-resolvedbytelimit)</span>

From [BaseDisplay](../basedisplay): <span id="method-renderingprops">[`renderingProps`](../basedisplay#method-renderingprops)</span>, <span id="method-exportcandidates">[`exportCandidates`](../basedisplay#method-exportcandidates)</span>, <span id="method-exportedfeatures">[`exportedFeatures`](../basedisplay#method-exportedfeatures)</span>, <span id="method-configproblemsof">[`configProblemsOf`](../basedisplay#method-configproblemsof)</span>, <span id="method-liftplot">[`liftPlot`](../basedisplay#method-liftplot)</span>, <span id="method-plotproblems">[`plotProblems`](../basedisplay#method-plotproblems)</span>, <span id="method-plotwrites">[`plotWrites`](../basedisplay#method-plotwrites)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-reload">**reload**</span><br><code>() =&gt; void</code> | refetch, and run a reorder this launch still owes, which is how the error ring's Retry reaches a reorder that failed |

<details class="inherited-members" data-pagefind-ignore>
<summary>13 inherited actions from 3 models</summary>

From [BaseChordDisplay](../basechorddisplay): <span id="action-openerrordialog">[`openErrorDialog`](../basechorddisplay#action-openerrordialog)</span>, <span id="action-clickfeature">[`clickFeature`](../basechorddisplay#action-clickfeature)</span>, <span id="action-setfeatures">[`setFeatures`](../basechorddisplay#action-setfeatures)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="action-clearbyteestimate">[`clearByteEstimate`](../regiontoolargemixin#action-clearbyteestimate)</span>, <span id="action-cleargatemeasurements">[`clearGateMeasurements`](../regiontoolargemixin#action-cleargatemeasurements)</span>, <span id="action-setforceloadtrack">[`setForceLoadTrack`](../regiontoolargemixin#action-setforceloadtrack)</span>, <span id="action-commitfetchbytes">[`commitFetchBytes`](../regiontoolargemixin#action-commitfetchbytes)</span>, <span id="action-forceload">[`forceLoad`](../regiontoolargemixin#action-forceload)</span>

From [BaseDisplay](../basedisplay): <span id="action-setstatusmessage">[`setStatusMessage`](../basedisplay#action-setstatusmessage)</span>, <span id="action-seterror">[`setError`](../basedisplay#action-seterror)</span>, <span id="action-clearhoveredfeature">[`clearHoveredFeature`](../basedisplay#action-clearhoveredfeature)</span>, <span id="action-applydisplaysettings">[`applyDisplaySettings`](../basedisplay#action-applydisplaysettings)</span>, <span id="action-applyplot">[`applyPlot`](../basedisplay#action-applyplot)</span>

</details>
