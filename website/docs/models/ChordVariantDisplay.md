---
id: chordvariantdisplay
title: ChordVariantDisplay
description: "Draws the structural variants of a VariantTrack in a CircularView, each translocation as a chord across the circle."
sidebar_label: Display -> ChordVariantDisplay
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `circular-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/circular-view/src/ChordVariantDisplay/models/stateModelFactory.ts).

Draws the structural variants of a `VariantTrack` in a `CircularView`, each
translocation as a chord across the circle.

## Example usage

The circular-view display for a `VariantTrack` of structural variants;
translocations are drawn as chords across the circle. The track config below
is what creates it; its colors are the config slots on
[](/docs/config/chordvariantdisplay):

```js
{
  type: 'VariantTrack',
  trackId: 'sv',
  name: 'Structural variants',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'VcfTabixAdapter',
    uri: 'https://example.com/sv.vcf.gz',
  },
  displays: [
    {
      type: 'ChordVariantDisplay',
      displayId: 'sv-ChordVariantDisplay',
    },
  ],
}
```

The configuration slots for this model are documented on its [config schema page](../../config/chordvariantdisplay).

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-type">**type**</span><br><code>"ChordVariantDisplay"</code> | Always `"ChordVariantDisplay"`, the name a snapshot selects this model by. |
| <span id="property-configuration">**configuration**</span><br><code><a href="../../config/chordvariantdisplay">ChordVariantDisplayConfig</a></code> | The config node this model reads its settings from, through `getConf`. Its slots are documented on its [config schema page](../../config/chordvariantdisplay). |

<details class="inherited-members" data-pagefind-ignore>
<summary>2 inherited properties from 2 models</summary>

From [ParkedColorMixin](../parkedcolormixin): <span id="property-parkedcolors">[`parkedColors`](../parkedcolormixin#property-parkedcolors)</span>

From [BaseDisplay](../basedisplay): <span id="property-id">[`id`](../basedisplay#property-id)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-highlightedfeatureids">**highlightedFeatureIds**</span><br><code>string[] &#124; undefined</code> | ids of the records to keep at full strength while the rest dim; undefined dims nothing. The SV inspector writes the selected record's event here |
| <span id="volatile-visiblefeatureids">**visibleFeatureIds**</span><br><code>string[] &#124; undefined</code> | ids of the records to draw; undefined draws them all. The SV inspector writes the rows its sheet's filters leave here, so a filter change is a redraw and no refetch |

<details class="inherited-members" data-pagefind-ignore>
<summary>8 inherited volatiles from 3 models</summary>

From [BaseChordDisplay](../basechorddisplay): <span id="volatile-features">[`features`](../basechorddisplay#volatile-features)</span>, <span id="volatile-reloadcounter">[`reloadCounter`](../basechorddisplay#volatile-reloadcounter)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="volatile-forceloadtrack">[`forceLoadTrack`](../regiontoolargemixin#volatile-forceloadtrack)</span>, <span id="volatile-byteestimate">[`byteEstimate`](../regiontoolargemixin#volatile-byteestimate)</span>, <span id="volatile-gatemeasuredviewportkey">[`gateMeasuredViewportKey`](../regiontoolargemixin#volatile-gatemeasuredviewportkey)</span>

From [BaseDisplay](../basedisplay): <span id="volatile-error">[`error`](../basedisplay#volatile-error)</span>, <span id="volatile-statusmessage">[`statusMessage`](../basedisplay#volatile-statusmessage)</span>, <span id="volatile-statusprogress">[`statusProgress`](../basedisplay#volatile-statusprogress)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-visibleidset">**visibleIdSet**</span><br><code>Set&lt;string&gt; &#124; undefined</code> |  |
| <span id="getter-gateenabled">**gateEnabled**</span><br><code>boolean</code> | the linear displays' region-too-large gate, over the whole fetch |
| <span id="getter-toolargerelease">**tooLargeRelease**</span><br><code>string</code> | the too-large banner's advice in place of zooming in, which on the circle shrinks no fetch since every displayed region is fetched at once; a file too large for chords, which are for structural variants, draws as a ring through Display types |
| <span id="getter-chordfeet">**chordFeet**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ x: Float32Array&lt;…&gt;; x2: Float32Array&lt;…&gt;; … }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ x: Float32Array&lt;ArrayBuffer&gt;; x2: Float32Array&lt;ArrayBuffer&gt;; xGaps: Uint32Array&lt;ArrayBuffer&gt;; x2Gaps: Uint32Array&lt;ArrayBuffer&gt;; placed: Uint8Array&lt;ArrayBuffer&gt;; junction: string[]; }</code></pre></dialog></span> | every held record's two ends on the circle's unrolled axis, by the record's place in `features`: its own junction and its mate's where it has one, else its start and end. `junction` is the two ends unordered, which a breakend pair's two records share. |
| <span id="getter-colorsetting">**colorSetting**</span><br><code>ColorSetting</code> | `encoding.color` as written |
| <span id="getter-paintedcolorfield">**paintedColorField**</span><br><code>CategoricalField &#124; undefined</code> | the field the chords paint by, undefined for a constant or callback |
| <span id="getter-chordstrokes">**chordStrokes**</span><br><code>Map&lt;Feature, string&gt;</code> | each chord's record's color: its field's value through the scale, or the `value` the color channel answers for it |
| <span id="getter-chordcolorkeys">**chordColorKeys**</span><br><code>string[]</code> | each drawn record's value of the painted field, by lane; empty while the chords paint no field |
| <span id="getter-chordpicks">**chordPicks**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ picked: number[]; features: Feature[]; laneOfId: Map&lt;…&gt;; }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ picked: number[]; features: Feature[]; laneOfId: Map&lt;string, number&gt;; }</code></pre></dialog></span> | the drawn records a chord stands for, one per junction: the first record of a breakend pair draws it, and `laneOfId` sends both records' ids to that lane |
| <span id="getter-dimmedfeatureids">**dimmedFeatureIds**</span><br><code>ReadonlySet&lt;string&gt; &#124; undefined</code> | the drawn records whose chords dim while the SV inspector highlights some: every lane but those a highlighted record, or its breakend twin, draws |
| <span id="getter-chordlanes">**chordLanes**</span><br><code>ChordLanes</code> | the drawn records as the chord mark's lanes, each in its color with the alpha the SV inspector's dimming leaves it |
| <span id="getter-drawnlanes">**drawnLanes**</span><br><code>ChordLanes</code> | the chord lanes, the ones whose ends are under a pixel apart included |
| <span id="getter-laneindexbyid">**laneIndexById**</span><br><code>ReadonlyMap&lt;string, number&gt;</code> | each drawn record's lane by id, a breakend pair's twin included |
| <span id="getter-shapealpha">**shapeAlpha**</span><br><code>number</code> | `encoding.opacity`, over each chord's color's own alpha |
| <span id="getter-chordcell">**chordCell**</span><br><code>ChordCell &#124; undefined</code> | what the view's canvas draws for this display: its lanes while it is ready, nothing while its loading or error ring covers the circle |
| <span id="getter-legendcolor">**legendColor**</span><br><code>string &#124; undefined</code> | the chord color the circle's key shows, when every chord shares one |
| <span id="getter-paintedcolorvalues">**paintedColorValues**</span><br><code>Map&lt;string, number&gt;</code> | each value of the painted field a drawn chord paints, with its color; empty while the chords paint no field. A chord whose ends are under a pixel apart draws nothing, so a zoom that opens it adds its value |
| <span id="getter-colorscales">**colorScales**</span><br><code>ColorScale[]</code> | the key of `paintedColorValues` |
| <span id="getter-legendspec">**legendSpec**</span><br><code>LegendSpec</code> |  |
| <span id="getter-shapestestid">**shapesTestId**</span><br><code>string</code> | the test id on the chord paths' group, on screen and in the export |
| <span id="getter-solidcolor">**solidColor**</span><br><code>string &#124; undefined</code> | the constant `color.value` holds as written, undefined for none or a `jexl:` one |

<details class="inherited-members" data-pagefind-ignore>
<summary>59 inherited getters from 5 models</summary>

From [ColorWritesMixin](../colorwritesmixin): <span id="getter-writtencolor">[`writtenColor`](../colorwritesmixin#getter-writtencolor)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="getter-parkedcolor">[`parkedColor`](../parkedcolormixin#getter-parkedcolor)</span>, <span id="getter-parkedidentity">[`parkedIdentity`](../parkedcolormixin#getter-parkedidentity)</span>

From [BaseChordDisplay](../basechorddisplay): <span id="getter-view">[`view`](../basechorddisplay#getter-view)</span>, <span id="getter-trackname">[`trackName`](../basechorddisplay#getter-trackname)</span>, <span id="getter-trackassemblynames">[`trackAssemblyNames`](../basechorddisplay#getter-trackassemblynames)</span>, <span id="getter-trackregions">[`trackRegions`](../basechorddisplay#getter-trackregions)</span>, <span id="getter-fetchinert">[`fetchInert`](../basechorddisplay#getter-fetchinert)</span>, <span id="getter-loaded">[`loaded`](../basechorddisplay#getter-loaded)</span>, <span id="getter-ready">[`ready`](../basechorddisplay#getter-ready)</span>, <span id="getter-displayerror">[`displayError`](../basechorddisplay#getter-displayerror)</span>, <span id="getter-settingsfetchinputs">[`settingsFetchInputs`](../basechorddisplay#getter-settingsfetchinputs)</span>, <span id="getter-svgready">[`svgReady`](../basechorddisplay#getter-svgready)</span>, <span id="getter-displayphase">[`displayPhase`](../basechorddisplay#getter-displayphase)</span>, <span id="getter-radiuspx">[`radiusPx`](../basechorddisplay#getter-radiuspx)</span>, <span id="getter-curvedepth">[`curveDepth`](../basechorddisplay#getter-curvedepth)</span>, <span id="getter-bezierradius">[`bezierRadius`](../basechorddisplay#getter-bezierradius)</span>, <span id="getter-hoveredfeatureid">[`hoveredFeatureId`](../basechorddisplay#getter-hoveredfeatureid)</span>, <span id="getter-figurestage">[`figureStage`](../basechorddisplay#getter-figurestage)</span>, <span id="getter-drawncount">[`drawnCount`](../basechorddisplay#getter-drawncount)</span>, <span id="getter-shapes">[`shapes`](../basechorddisplay#getter-shapes)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="getter-bytegateadapterconfig">[`byteGateAdapterConfig`](../regiontoolargemixin#getter-bytegateadapterconfig)</span>, <span id="getter-densitytoolarge">[`densityTooLarge`](../regiontoolargemixin#getter-densitytoolarge)</span>, <span id="getter-bytegateadapterpath">[`byteGateAdapterPath`](../regiontoolargemixin#getter-bytegateadapterpath)</span>, <span id="getter-adapterfetchsizelimit">[`adapterFetchSizeLimit`](../regiontoolargemixin#getter-adapterfetchsizelimit)</span>, <span id="getter-gateviewportspanbp">[`gateViewportSpanBp`](../regiontoolargemixin#getter-gateviewportspanbp)</span>, <span id="getter-gateviewport">[`gateViewport`](../regiontoolargemixin#getter-gateviewport)</span>, <span id="getter-configuredfetchsizelimit">[`configuredFetchSizeLimit`](../regiontoolargemixin#getter-configuredfetchsizelimit)</span>, <span id="getter-writtenfetchsizelimit">[`writtenFetchSizeLimit`](../regiontoolargemixin#getter-writtenfetchsizelimit)</span>, <span id="getter-configforceload">[`configForceLoad`](../regiontoolargemixin#getter-configforceload)</span>, <span id="getter-aboveforceloadfloor">[`aboveForceLoadFloor`](../regiontoolargemixin#getter-aboveforceloadfloor)</span>, <span id="getter-gateexempt">[`gateExempt`](../regiontoolargemixin#getter-gateexempt)</span>, <span id="getter-estimatedfetchbytes">[`estimatedFetchBytes`](../regiontoolargemixin#getter-estimatedfetchbytes)</span>, <span id="getter-gatebytelimit">[`gateByteLimit`](../regiontoolargemixin#getter-gatebytelimit)</span>, <span id="getter-gateactive">[`gateActive`](../regiontoolargemixin#getter-gateactive)</span>, <span id="getter-gatemeasurementstale">[`gateMeasurementStale`](../regiontoolargemixin#getter-gatemeasurementstale)</span>, <span id="getter-densitygateactive">[`densityGateActive`](../regiontoolargemixin#getter-densitygateactive)</span>, <span id="getter-toolargestatus">[`tooLargeStatus`](../regiontoolargemixin#getter-toolargestatus)</span>, <span id="getter-regiontoolarge">[`regionTooLarge`](../regiontoolargemixin#getter-regiontoolarge)</span>, <span id="getter-regiontoolargereason">[`regionTooLargeReason`](../regiontoolargemixin#getter-regiontoolargereason)</span>, <span id="getter-zoomcanreleasegate">[`zoomCanReleaseGate`](../regiontoolargemixin#getter-zoomcanreleasegate)</span>, <span id="getter-gateskipsmeasuredviewport">[`gateSkipsMeasuredViewport`](../regiontoolargemixin#getter-gateskipsmeasuredviewport)</span>

From [BaseDisplay](../basedisplay): <span id="getter-parenttrack">[`parentTrack`](../basedisplay#getter-parenttrack)</span>, <span id="getter-selectedfeatureid">[`selectedFeatureId`](../basedisplay#getter-selectedfeatureid)</span>, <span id="getter-renderingcomponent">[`RenderingComponent`](../basedisplay#getter-renderingcomponent)</span>, <span id="getter-displayblurb">[`DisplayBlurb`](../basedisplay#getter-displayblurb)</span>, <span id="getter-adapterconfig">[`adapterConfig`](../basedisplay#getter-adapterconfig)</span>, <span id="getter-isminimized">[`isMinimized`](../basedisplay#getter-isminimized)</span>, <span id="getter-hoveredfeature">[`hoveredFeature`](../basedisplay#getter-hoveredfeature)</span>, <span id="getter-featurenoun">[`featureNoun`](../basedisplay#getter-featurenoun)</span>, <span id="getter-featurewidgettype">[`featureWidgetType`](../basedisplay#getter-featurewidgettype)</span>, <span id="getter-livenotices">[`liveNotices`](../basedisplay#getter-livenotices)</span>, <span id="getter-plotkeys">[`plotKeys`](../basedisplay#getter-plotkeys)</span>, <span id="getter-plot">[`plot`](../basedisplay#getter-plot)</span>, <span id="getter-confignotices">[`configNotices`](../basedisplay#getter-confignotices)</span>, <span id="getter-notices">[`notices`](../basedisplay#getter-notices)</span>, <span id="getter-cornernotices">[`cornerNotices`](../basedisplay#getter-cornernotices)</span>, <span id="getter-plotexamples">[`plotExamples`](../basedisplay#getter-plotexamples)</span>, <span id="getter-configdocsurl">[`configDocsUrl`](../basedisplay#getter-configdocsurl)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-isvisible">**isVisible**</span><br><code>(feature: Feature) =&gt; boolean</code> | whether `visibleFeatureIds` leaves a record drawn |
| <span id="method-shapeat">**shapeAt**</span><br><code>(i: number, stage: ChordStage) =&gt; ChordShape &#124; undefined</code> | lane `i` as the SVG side draws it, on `stage`; undefined for a chord whose ends are under a pixel apart |
| <span id="method-laneat">**laneAt**</span><br><code>(x: number, y: number) =&gt; number &#124; undefined</code> | the chord passing nearest a figure point, within `CHORD_HIT_PX` |
| <span id="method-shapelabel">**shapeLabel**</span><br><code>(feature: Feature) =&gt; string</code> |  |
| <span id="method-swatchcolor">**swatchColor**</span><br><code>(color: string) =&gt; string</code> | a key swatch for `encoding.color`, faded as the chords draw it |
| <span id="method-rendersvg">**renderSvg**</span><br><code>() =&gt; Promise&lt;Element &#124; null&gt;</code> |  |
| <span id="method-trackmenuitems">**trackMenuItems**</span><br><code>() =&gt; MenuItem[]</code> | Color by and Advanced → Edit plot..., which the circular view shows under its Tracks menu |

<details class="inherited-members" data-pagefind-ignore>
<summary>19 inherited methods from 4 models</summary>

From [ParkedColorMixin](../parkedcolormixin): <span id="method-parkedcolorof">[`parkedColorOf`](../parkedcolormixin#method-parkedcolorof)</span>

From [BaseChordDisplay](../basechorddisplay): <span id="method-stageat">[`stageAt`](../basechorddisplay#method-stageat)</span>, <span id="method-shapefor">[`shapeFor`](../basechorddisplay#method-shapefor)</span>, <span id="method-shapesat">[`shapesAt`](../basechorddisplay#method-shapesat)</span>, <span id="method-shapepathfor">[`shapePathFor`](../basechorddisplay#method-shapepathfor)</span>, <span id="method-hitat">[`hitAt`](../basechorddisplay#method-hitat)</span>, <span id="method-assemblyof">[`assemblyOf`](../basechorddisplay#method-assemblyof)</span>, <span id="method-canonicalrefname">[`canonicalRefName`](../basechorddisplay#method-canonicalrefname)</span>, <span id="method-placeend">[`placeEnd`](../basechorddisplay#method-placeend)</span>, <span id="method-axisslice">[`axisSlice`](../basechorddisplay#method-axisslice)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="method-gatefetchstate">[`gateFetchState`](../regiontoolargemixin#method-gatefetchstate)</span>, <span id="method-resolvedbytelimit">[`resolvedByteLimit`](../regiontoolargemixin#method-resolvedbytelimit)</span>

From [BaseDisplay](../basedisplay): <span id="method-renderingprops">[`renderingProps`](../basedisplay#method-renderingprops)</span>, <span id="method-exportcandidates">[`exportCandidates`](../basedisplay#method-exportcandidates)</span>, <span id="method-exportedfeatures">[`exportedFeatures`](../basedisplay#method-exportedfeatures)</span>, <span id="method-configproblemsof">[`configProblemsOf`](../basedisplay#method-configproblemsof)</span>, <span id="method-liftplot">[`liftPlot`](../basedisplay#method-liftplot)</span>, <span id="method-plotproblems">[`plotProblems`](../basedisplay#method-plotproblems)</span>, <span id="method-plotwrites">[`plotWrites`](../basedisplay#method-plotwrites)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-clickfeature">**clickFeature**</span><br><code>(feature: Feature) =&gt; void</code> | what a click on the canvas reaches: the `onChordClick` callback when the config sets one, else the record's details |
| <span id="action-sethighlightedfeatureids">**setHighlightedFeatureIds**</span><br><code>(ids: string[] &#124; undefined) =&gt; void</code> |  |
| <span id="action-setvisiblefeatureids">**setVisibleFeatureIds**</span><br><code>(ids: string[] &#124; undefined) =&gt; void</code> |  |
| <span id="action-opensolidcolordialog">**openSolidColorDialog**</span><br><code>() =&gt; void</code> | the picker Color by's Solid color... opens |

<details class="inherited-members" data-pagefind-ignore>
<summary>21 inherited actions from 5 models</summary>

From [ColorWritesMixin](../colorwritesmixin): <span id="action-colorbyfield">[`colorByField`](../colorwritesmixin#action-colorbyfield)</span>, <span id="action-setcolorvalue">[`setColorValue`](../colorwritesmixin#action-setcolorvalue)</span>, <span id="action-colorbyidentity">[`colorByIdentity`](../colorwritesmixin#action-colorbyidentity)</span>, <span id="action-colorbyscheme">[`colorByScheme`](../colorwritesmixin#action-colorbyscheme)</span>, <span id="action-pickdefaultcolor">[`pickDefaultColor`](../colorwritesmixin#action-pickdefaultcolor)</span>, <span id="action-picksolidcolor">[`pickSolidColor`](../colorwritesmixin#action-picksolidcolor)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="action-parkcolor">[`parkColor`](../parkedcolormixin#action-parkcolor)</span>, <span id="action-unparkcolor">[`unparkColor`](../parkedcolormixin#action-unparkcolor)</span>

From [BaseChordDisplay](../basechorddisplay): <span id="action-openerrordialog">[`openErrorDialog`](../basechorddisplay#action-openerrordialog)</span>, <span id="action-setfeatures">[`setFeatures`](../basechorddisplay#action-setfeatures)</span>, <span id="action-reload">[`reload`](../basechorddisplay#action-reload)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="action-clearbyteestimate">[`clearByteEstimate`](../regiontoolargemixin#action-clearbyteestimate)</span>, <span id="action-cleargatemeasurements">[`clearGateMeasurements`](../regiontoolargemixin#action-cleargatemeasurements)</span>, <span id="action-setforceloadtrack">[`setForceLoadTrack`](../regiontoolargemixin#action-setforceloadtrack)</span>, <span id="action-commitfetchbytes">[`commitFetchBytes`](../regiontoolargemixin#action-commitfetchbytes)</span>, <span id="action-forceload">[`forceLoad`](../regiontoolargemixin#action-forceload)</span>

From [BaseDisplay](../basedisplay): <span id="action-setstatusmessage">[`setStatusMessage`](../basedisplay#action-setstatusmessage)</span>, <span id="action-seterror">[`setError`](../basedisplay#action-seterror)</span>, <span id="action-clearhoveredfeature">[`clearHoveredFeature`](../basedisplay#action-clearhoveredfeature)</span>, <span id="action-applydisplaysettings">[`applyDisplaySettings`](../basedisplay#action-applydisplaysettings)</span>, <span id="action-applyplot">[`applyPlot`](../basedisplay#action-applyplot)</span>

</details>
