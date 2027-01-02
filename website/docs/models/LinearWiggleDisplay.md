---
id: linearwiggledisplay
title: LinearWiggleDisplay
description: "The quantitative display: one plot per rendering, drawn over one source or over many."
sidebar_label: Display -> LinearWiggleDisplay
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `wiggle` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/wiggle/src/LinearWiggleDisplay/model.ts).

The quantitative display: one plot per rendering, drawn over one source or
over many. `rows: 'source'` puts each source in a separate row, with the
clustering sidebar, row labels and separators beside them, and holds the
arrangement a reader sets; unset, every source shares one plot box.

## Example usage

A complete `QuantitativeTrack` config to paste into `tracks`:

```js
{
  type: 'QuantitativeTrack',
  trackId: 'coverage',
  name: 'Coverage',
  assemblyNames: ['hg38'],
  adapter: { type: 'BigWigAdapter', uri: 'https://example.com/coverage.bw' },
  displays: [
    {
      type: 'LinearWiggleDisplay',
      displayId: 'coverage-LinearWiggleDisplay',
      height: 100,
    },
  ],
}
```

The two row-ordering triggers are display *properties*, not config slots, so
they go on the display node in a session — `defaultSession` here, and the
same shape a `session=spec-` link uses. Written in the track config's
`displays` entry they would be dropped as unknown slots.

`runClustering` is a transient declarative launch spec, the same idea as
`LinearGenomeView`'s `init`: it runs the real "Cluster columns" RPC once
automatically (no dialog) as soon as subtrack data is available, then clears
itself so a saved session never re-triggers it. `sortRowsBy` is the other
one, and the declarative form of the right-click "Sort rows by score here" —
where clustering orders rows by the whole region in view, this ranks them by
the score each has at one base, so a cohort can open already ranked at a
candidate locus with the surrounding context still on screen. Use one or the
other; whichever applies last owns the row order.

```js
defaultSession: {
  name: 'Copy number at CCL3L1',
  views: [
    {
      type: 'LinearGenomeView',
      assembly: 'hg38',
      loc: 'chr17:36,080,000-36,270,000',
      tracks: [
        {
          trackId: 'pur_copynumber_1000g',
          type: 'LinearWiggleDisplay',
          sortRowsBy: { refName: 'chr17', pos: 36180000 },
        },
      ],
    },
  ],
}
```

The configuration slots for this model are documented on its [config schema page](../../config/linearwiggledisplay).

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-type">**type**</span><br><code>"LinearWiggleDisplay"</code> | Always `"LinearWiggleDisplay"`, the name a snapshot selects this model by. |
| <span id="property-configuration">**configuration**</span><br><code><a href="../../config/linearwiggledisplay">LinearWiggleDisplayConfig</a></code> | The config node this model reads its settings from, through `getConf`. Its slots are documented on its [config schema page](../../config/linearwiggledisplay). |

<details class="inherited-members" data-pagefind-ignore>
<summary>6 inherited properties from 4 models</summary>

From [TreeSidebarMixin](../treesidebarmixin): <span id="property-runclustering">[`runClustering`](../treesidebarmixin#property-runclustering)</span>, <span id="property-clusterregion">[`clusterRegion`](../treesidebarmixin#property-clusterregion)</span>, <span id="property-sortrowsby">[`sortRowsBy`](../treesidebarmixin#property-sortrowsby)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="property-parkedcolors">[`parkedColors`](../parkedcolormixin#property-parkedcolors)</span>

From [TrackHeightMixin](../trackheightmixin): <span id="property-panelheight">[`panelHeight`](../trackheightmixin#property-panelheight)</span>

From [BaseDisplay](../basedisplay): <span id="property-id">[`id`](../basedisplay#property-id)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-lastgroupingfield">**lastGroupingField**</span><br><code>string</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>31 inherited volatiles from 10 models</summary>

From [ContextMenuMixin](../contextmenumixin): <span id="volatile-contextmenuinfo">[`contextMenuInfo`](../contextmenumixin#volatile-contextmenuinfo)</span>

From [TreeSidebarMixin](../treesidebarmixin): <span id="volatile-rownarrowingresets">[`rowNarrowingResets`](../treesidebarmixin#volatile-rownarrowingresets)</span>, <span id="volatile-hoveredtreenode">[`hoveredTreeNode`](../treesidebarmixin#volatile-hoveredtreenode)</span>, <span id="volatile-treecanvas">[`treeCanvas`](../treesidebarmixin#volatile-treecanvas)</span>, <span id="volatile-mouseovercanvas">[`mouseoverCanvas`](../treesidebarmixin#volatile-mouseovercanvas)</span>

From [LegendMixin](../legendmixin): <span id="volatile-dismissedlegendsections">[`dismissedLegendSections`](../legendmixin#volatile-dismissedlegendsections)</span>

From [StoredHoverMixin](../storedhovermixin): <span id="volatile-storedhoveredfeature">[`storedHoveredFeature`](../storedhovermixin#volatile-storedhoveredfeature)</span>

From [ScoreScaleMixin](../scorescalemixin): <span id="volatile-unclippedfencequantile">[`unclippedFenceQuantile`](../scorescalemixin#volatile-unclippedfencequantile)</span>

From [MultiRegionDisplayMixin](../multiregiondisplaymixin): <span id="volatile-loadedregions">[`loadedRegions`](../multiregiondisplaymixin#volatile-loadedregions)</span>, <span id="volatile-lastfetch">[`lastFetch`](../multiregiondisplaymixin#volatile-lastfetch)</span>

From [FetchMixin](../fetchmixin): <span id="volatile-activesignal">[`activeSignal`](../fetchmixin#volatile-activesignal)</span>, <span id="volatile-fetchgeneration">[`fetchGeneration`](../fetchmixin#volatile-fetchgeneration)</span>, <span id="volatile-reloadcounter">[`reloadCounter`](../fetchmixin#volatile-reloadcounter)</span>, <span id="volatile-statuswindow">[`statusWindow`](../fetchmixin#volatile-statuswindow)</span>, <span id="volatile-error">[`error`](../fetchmixin#volatile-error)</span>, <span id="volatile-statusmessage">[`statusMessage`](../fetchmixin#volatile-statusmessage)</span>, <span id="volatile-statusprogress">[`statusProgress`](../fetchmixin#volatile-statusprogress)</span>, <span id="volatile-fetchcanceled">[`fetchCanceled`](../fetchmixin#volatile-fetchcanceled)</span>, <span id="volatile-fetchrotation">[`fetchRotation`](../fetchmixin#volatile-fetchrotation)</span>, <span id="volatile-clickrotation">[`clickRotation`](../fetchmixin#volatile-clickrotation)</span>

From [RenderLifecycleMixin](../renderlifecyclemixin): <span id="volatile-canvasdrawn">[`canvasDrawn`](../renderlifecyclemixin#volatile-canvasdrawn)</span>, <span id="volatile-paintcount">[`paintCount`](../renderlifecyclemixin#volatile-paintcount)</span>, <span id="volatile-currentrenderingbackend">[`currentRenderingBackend`](../renderlifecyclemixin#volatile-currentrenderingbackend)</span>, <span id="volatile-rendertick">[`renderTick`](../renderlifecyclemixin#volatile-rendertick)</span>, <span id="volatile-rendererror">[`renderError`](../renderlifecyclemixin#volatile-rendererror)</span>, <span id="volatile-offscreen">[`offScreen`](../renderlifecyclemixin#volatile-offscreen)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="volatile-forceloadtrack">[`forceLoadTrack`](../regiontoolargemixin#volatile-forceloadtrack)</span>, <span id="volatile-byteestimate">[`byteEstimate`](../regiontoolargemixin#volatile-byteestimate)</span>, <span id="volatile-gatemeasuredviewportkey">[`gateMeasuredViewportKey`](../regiontoolargemixin#volatile-gatemeasuredviewportkey)</span>

From [TrackHeightMixin](../trackheightmixin): <span id="volatile-scrolltop">[`scrollTop`](../trackheightmixin#volatile-scrolltop)</span>, <span id="volatile-hostheight">[`hostHeight`](../trackheightmixin#volatile-hostheight)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-rpcdatamap">**rpcDataMap**</span><br><code>ReadonlyMap&lt;number, WiggleDataResult&gt;</code> | The fetched scores, keyed by displayedRegionIndex — the foundation's per-region store, narrowed. |
| <span id="getter-currentadapterdata">**currentAdapterData**</span><br><code>ReadonlyMap&lt;number, WiggleDataResult&gt;</code> | The scores fetched under the adapter config the track has now. An edit of its subtracks leaves the others held until the first refetched region lands. |
| <span id="getter-resolution">**resolution**</span><br><code>number</code> | Points per pixel the fetch asks for, clamped to what the Resolution menu offers: the slot is reachable from a track config, which runs no setter, and `0` there divides by zero inside the adapter. |
| <span id="getter-origin">**origin**</span><br><code>number</code> | The value bars grow from, which a color scale also reads where its domain is unset. |
| <span id="getter-linewidth">**lineWidth**</span><br><code>number</code> | A line's width, `encoding.strokeWidth` or 1 px while unset. |
| <span id="getter-size">**size**</span><br><code>number</code> | A point's diameter, `encoding.size` or 2 px while unset. |
| <span id="getter-extent">**extent**</span><br><code>"min-max" &#124; "none"</code> |  |
| <span id="getter-renderingtype">**renderingType**</span><br><code>"density" &#124; "line" &#124; "linecenter" &#124; "scatter" &#124; "xyplot"</code> |  |
| <span id="getter-colorsetting">**colorSetting**</span><br><code>ColorSetting</code> | The `encoding.color` channel as written, `value` undefined while nothing names a color and the layout decides (`effectiveColor`). |
| <span id="getter-rowsfield">**rowsField**</span><br><code>string</code> | `rows.field`: `source` for a row per source, a source attribute for a row per value with its sources overlaid, `''` for one shared box. |
| <span id="getter-isrowlayout">**isRowLayout**</span><br><code>boolean</code> | Whether the sources are drawn in rows rather than one shared box: the row labels, the separators and the row-order sort hang off it. |
| <span id="getter-showrowseparators">**showRowSeparators**</span><br><code>boolean</code> |  |
| <span id="getter-isdensitymode">**isDensityMode**</span><br><code>boolean</code> |  |
| <span id="getter-colorkeytitle">**colorKeyTitle**</span><br><code>string</code> | The heading both color keys carry: `encoding.color.legend.title` as written (`''` draws none), else the y axis title the key replaces, else `Score`. |
| <span id="getter-isoverlay">**isOverlay**</span><br><code>boolean</code> | Every source in one plot box. The complement of the row layout, named for what is drawn rather than for the setting that is off. |
| <span id="getter-prefersoffset">**prefersOffset**</span><br><code>boolean</code> | Rows, the "Showing N of M rows" chip a narrowing draws in any layout, or one plot's y-axis; one density plot, or one with `axis.show` off, has nothing else at its top-left. |
| <span id="getter-gateenabled">**gateEnabled**</span><br><code>boolean</code> | On, so an adapter answering `getRegionByteSize` is measured before it reads: a GC track computes from the sequence, and zoomed out it would read the whole chromosome. A bigWig answers no estimate, since its zoom levels already bound a zoomed-out read, and is never gated. |
| <span id="getter-hasresolution">**hasResolution**</span><br><code>boolean</code> | Asked of the display's own adapter, for the GC track the synthesized GCContentAdapter: the resolution slot it gates is passed to whatever this display fetches from. |
| <span id="getter-wigglerownotices">**wiggleRowNotices**</span><br><code>string[]</code> | A `rows.field` no subtrack carries, and a heatmap laying several sources on one strip. The corner notice and the tables both warn with these. |
| <span id="getter-sharednotices">**sharedNotices**</span><br><code>string[]</code> | What the loaded sources said they could not serve, and `rowNotices`. |
| <span id="getter-skippedfeatures">**skippedFeatures**</span><br><code>SkippedFeatures</code> | The loaded features holding no number in `encoding.y`'s field, for the corner's chip. |
| <span id="getter-cornernotices">**cornerNotices**</span><br><code>string[]</code> | The config's lines and `sharedNotices`. The skipped count appears in a separate chip. |
| <span id="getter-livenotices">**liveNotices**</span><br><code>string[]</code> | `sharedNotices`, and a plot whose every loaded feature was skipped. |
| <span id="getter-legendcolor">**legendColor**</span><br><code>string</code> | The one color the circular view's key names this track by (`CircularLegendSource`), which a ring of this display answers where it draws no ramp: the color its sources share, else the positive side, which is the whole plot wherever nothing parts. |
| <span id="getter-legendsources">**legendSources**</span><br><code>{ label: string; color: string; }[]</code> | Each drawn source and the color it paints, for the same key: a ring draws no row labels, so its colors are what tells its sources apart. None where they share one. |
| <span id="getter-tooltipshowsminmax">**tooltipShowsMinMax**</span><br><code>boolean</code> | Whether a summary bin's tooltip lists its min and max: where they are drawn, or where the bar is one of them rather than the mean. |
| <span id="getter-drawnscoresloaded">**drawnScoresLoaded**</span><br><code>boolean</code> | Whether a score the domain reads has landed: a drawn row in a region on screen, as `statsInView` walks them. |
| <span id="getter-clusterinputsready">**clusterInputsReady**</span><br><code>boolean</code> | `TreeSidebarMixin`'s hook: a log track clusters on the heights it draws (`toAxisSpace`), so a domain that is coming is waited for. |
| <span id="getter-rowarrangementplotcolor">**rowArrangementPlotColor**</span><br><code>PlotColorControl</code> | The plot color line the row arrangement drawer shows above the rows, writing each pick at once. Where subtrack colors paint it says so, and a pick there paints the plot its own color again. |
| <span id="getter-plotcoloriscustom">**plotColorIsCustom**</span><br><code>boolean</code> | Whether the plot's color differs from the config's, which is when the drawer of a track with one source offers "Reset to defaults". |
| <span id="getter-uncoloredrowcolor">**uncoloredRowColor**</span><br><code>string</code> | The color a subtrack no row color reaches draws in: the grey beside dealt ones in a shared panel, else the plot's own. |
| <span id="getter-rowcoloroverride">**rowColorOverride**</span><br><code>{ paintRowColors: () =&gt; void; } &#124; undefined</code> | Where a written plot color keeps the row colors off bars, points and lines: `paintRowColors` parks it and writes none, so each subtrack paints its row color, as the drawer's Color by does. |

<details class="inherited-members" data-pagefind-ignore>
<summary>164 inherited getters from 12 models</summary>

From [TreeSidebarMixin](../treesidebarmixin): <span id="getter-showtree">[`showTree`](../treesidebarmixin#getter-showtree)</span>, <span id="getter-showbranchlength">[`showBranchLength`](../treesidebarmixin#getter-showbranchlength)</span>, <span id="getter-showrowlabels">[`showRowLabels`](../treesidebarmixin#getter-showrowlabels)</span>, <span id="getter-treeareawidth">[`treeAreaWidth`](../treesidebarmixin#getter-treeareawidth)</span>, <span id="getter-rowsort">[`rowSort`](../treesidebarmixin#getter-rowsort)</span>, <span id="getter-rowlabels">[`rowLabels`](../treesidebarmixin#getter-rowlabels)</span>, <span id="getter-storedrowtree">[`storedRowTree`](../treesidebarmixin#getter-storedrowtree)</span>, <span id="getter-rowtreeprovenance">[`rowTreeProvenance`](../treesidebarmixin#getter-rowtreeprovenance)</span>, <span id="getter-rowfocus">[`rowFocus`](../treesidebarmixin#getter-rowfocus)</span>, <span id="getter-rowhidden">[`rowHidden`](../treesidebarmixin#getter-rowhidden)</span>, <span id="getter-rowfilter">[`rowFilter`](../treesidebarmixin#getter-rowfilter)</span>, <span id="getter-rowcolorchannel">[`rowColorChannel`](../treesidebarmixin#getter-rowcolorchannel)</span>, <span id="getter-rowcolorpins">[`rowColorPins`](../treesidebarmixin#getter-rowcolorpins)</span>, <span id="getter-rowsubtitlefield">[`rowSubtitleField`](../treesidebarmixin#getter-rowsubtitlefield)</span>, <span id="getter-rowannotationchannels">[`rowAnnotationChannels`](../treesidebarmixin#getter-rowannotationchannels)</span>, <span id="getter-finertreehint">[`finerTreeHint`](../treesidebarmixin#getter-finertreehint)</span>, <span id="getter-svgsidebar">[`svgSidebar`](../treesidebarmixin#getter-svgsidebar)</span>, <span id="getter-baserowcolorchannel">[`baseRowColorChannel`](../treesidebarmixin#getter-baserowcolorchannel)</span>, <span id="getter-baserowcolorsetting">[`baseRowColorSetting`](../treesidebarmixin#getter-baserowcolorsetting)</span>, <span id="getter-rowcoloriscustom">[`rowColorIsCustom`](../treesidebarmixin#getter-rowcoloriscustom)</span>, <span id="getter-rowcolorchoice">[`rowColorChoice`](../treesidebarmixin#getter-rowcolorchoice)</span>, <span id="getter-rowcolorchoiceiscustom">[`rowColorChoiceIsCustom`](../treesidebarmixin#getter-rowcolorchoiceiscustom)</span>, <span id="getter-rowcolorfieldsoffered">[`rowColorFieldsOffered`](../treesidebarmixin#getter-rowcolorfieldsoffered)</span>, <span id="getter-rowarrangementiscustom">[`rowArrangementIsCustom`](../treesidebarmixin#getter-rowarrangementiscustom)</span>, <span id="getter-autoclusterready">[`autoClusterReady`](../treesidebarmixin#getter-autoclusterready)</span>, <span id="getter-rowscontentheight">[`rowsContentHeight`](../treesidebarmixin#getter-rowscontentheight)</span>, <span id="getter-hierarchy">[`hierarchy`](../treesidebarmixin#getter-hierarchy)</span>, <span id="getter-clustered">[`clustered`](../treesidebarmixin#getter-clustered)</span>, <span id="getter-rowsidebarprops">[`rowSidebarProps`](../treesidebarmixin#getter-rowsidebarprops)</span>, <span id="getter-sidebarbounds">[`sidebarBounds`](../treesidebarmixin#getter-sidebarbounds)</span>, <span id="getter-awaitingdependentdata">[`awaitingDependentData`](../treesidebarmixin#getter-awaitingdependentdata)</span>, <span id="getter-spatialindex">[`spatialIndex`](../treesidebarmixin#getter-spatialindex)</span>, <span id="getter-clusterpartition">[`clusterPartition`](../treesidebarmixin#getter-clusterpartition)</span>, <span id="getter-treelessbandcount">[`treelessBandCount`](../treesidebarmixin#getter-treelessbandcount)</span>, <span id="getter-baserowfilter">[`baseRowFilter`](../treesidebarmixin#getter-baserowfilter)</span>, <span id="getter-rowbandingnotices">[`rowBandingNotices`](../treesidebarmixin#getter-rowbandingnotices)</span>, <span id="getter-rownarrowingiscustom">[`rowNarrowingIsCustom`](../treesidebarmixin#getter-rownarrowingiscustom)</span>, <span id="getter-rownarrowingclears">[`rowNarrowingClears`](../treesidebarmixin#getter-rownarrowingclears)</span>, <span id="getter-rownarrowingnotices">[`rowNarrowingNotices`](../treesidebarmixin#getter-rownarrowingnotices)</span>, <span id="getter-rowtreenotices">[`rowTreeNotices`](../treesidebarmixin#getter-rowtreenotices)</span>, <span id="getter-rowsettingnotices">[`rowSettingNotices`](../treesidebarmixin#getter-rowsettingnotices)</span>, <span id="getter-rownotices">[`rowNotices`](../treesidebarmixin#getter-rownotices)</span>, <span id="getter-rownarrowinghint">[`rowNarrowingHint`](../treesidebarmixin#getter-rownarrowinghint)</span>, <span id="getter-svgtracklabelnote">[`svgTrackLabelNote`](../treesidebarmixin#getter-svgtracklabelnote)</span>, <span id="getter-treeonfinerrows">[`treeOnFinerRows`](../treesidebarmixin#getter-treeonfinerrows)</span>, <span id="getter-treehasbranchlengths">[`treeHasBranchLengths`](../treesidebarmixin#getter-treehasbranchlengths)</span>, <span id="getter-staletreehint">[`staleTreeHint`](../treesidebarmixin#getter-staletreehint)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="getter-parkedcolor">[`parkedColor`](../parkedcolormixin#getter-parkedcolor)</span>, <span id="getter-parkedidentity">[`parkedIdentity`](../parkedcolormixin#getter-parkedidentity)</span>

From [LegendMixin](../legendmixin): <span id="getter-showlegend">[`showLegend`](../legendmixin#getter-showlegend)</span>, <span id="getter-showlegendinexport">[`showLegendInExport`](../legendmixin#getter-showlegendinexport)</span>, <span id="getter-colorscales">[`colorScales`](../legendmixin#getter-colorscales)</span>, <span id="getter-legendright">[`legendRight`](../legendmixin#getter-legendright)</span>, <span id="getter-legendtop">[`legendTop`](../legendmixin#getter-legendtop)</span>, <span id="getter-legendspec">[`legendSpec`](../legendmixin#getter-legendspec)</span>, <span id="getter-haslegendkey">[`hasLegendKey`](../legendmixin#getter-haslegendkey)</span>, <span id="getter-keydrawnbyhost">[`keyDrawnByHost`](../legendmixin#getter-keydrawnbyhost)</span>

From [StoredHoverMixin](../storedhovermixin): <span id="getter-hoveredfeature">[`hoveredFeature`](../storedhovermixin#getter-hoveredfeature)</span>

From [YFieldConfigMixin](../yfieldconfigmixin): <span id="getter-axisreacheszero">[`axisReachesZero`](../yfieldconfigmixin#getter-axisreacheszero)</span>, <span id="getter-scoreaxislabel">[`scoreAxisLabel`](../yfieldconfigmixin#getter-scoreaxislabel)</span>, <span id="getter-yfield">[`yField`](../yfieldconfigmixin#getter-yfield)</span>, <span id="getter-summaryfield">[`summaryField`](../yfieldconfigmixin#getter-summaryfield)</span>

From [ScoreScaleMixin](../scorescalemixin): <span id="getter-defaultscoredomain">[`defaultScoreDomain`](../scorescalemixin#getter-defaultscoredomain)</span>, <span id="getter-valuescales">[`valueScales`](../scorescalemixin#getter-valuescales)</span>, <span id="getter-autoscalerange">[`autoscaleRange`](../scorescalemixin#getter-autoscalerange)</span>, <span id="getter-scaletype">[`scaleType`](../scorescalemixin#getter-scaletype)</span>, <span id="getter-scalezero">[`scaleZero`](../scorescalemixin#getter-scalezero)</span>, <span id="getter-fencequantile">[`fenceQuantile`](../scorescalemixin#getter-fencequantile)</span>, <span id="getter-clipfencequantile">[`clipFenceQuantile`](../scorescalemixin#getter-clipfencequantile)</span>, <span id="getter-symlogconstant">[`symlogConstant`](../scorescalemixin#getter-symlogconstant)</span>, <span id="getter-domainmin">[`domainMin`](../scorescalemixin#getter-domainmin)</span>, <span id="getter-domainmax">[`domainMax`](../scorescalemixin#getter-domainmax)</span>, <span id="getter-autoscalegroup">[`autoscaleGroup`](../scorescalemixin#getter-autoscalegroup)</span>, <span id="getter-scaletitle">[`scaleTitle`](../scorescalemixin#getter-scaletitle)</span>, <span id="getter-grid">[`grid`](../scorescalemixin#getter-grid)</span>, <span id="getter-showaxis">[`showAxis`](../scorescalemixin#getter-showaxis)</span>, <span id="getter-scorerules">[`scoreRules`](../scorescalemixin#getter-scorerules)</span>, <span id="getter-axisguide">[`axisGuide`](../scorescalemixin#getter-axisguide)</span>, <span id="getter-scorerulesdrawn">[`scoreRulesDrawn`](../scorescalemixin#getter-scorerulesdrawn)</span>, <span id="getter-resolveddomainmin">[`resolvedDomainMin`](../scorescalemixin#getter-resolveddomainmin)</span>, <span id="getter-resolveddomainmax">[`resolvedDomainMax`](../scorescalemixin#getter-resolveddomainmax)</span>, <span id="getter-autoscaleddomain">[`autoscaledDomain`](../scorescalemixin#getter-autoscaleddomain)</span>, <span id="getter-pinsdomain">[`pinsDomain`](../scorescalemixin#getter-pinsdomain)</span>, <span id="getter-followsdata">[`followsData`](../scorescalemixin#getter-followsdata)</span>, <span id="getter-zeroapplies">[`zeroApplies`](../scorescalemixin#getter-zeroapplies)</span>, <span id="getter-axes">[`axes`](../scorescalemixin#getter-axes)</span>

From [MultiRegionDisplayMixin](../multiregiondisplaymixin): <span id="getter-host">[`host`](../multiregiondisplaymixin#getter-host)</span>, <span id="getter-canvaswidthpx">[`canvasWidthPx`](../multiregiondisplaymixin#getter-canvaswidthpx)</span>, <span id="getter-settledsubpixelbinbp">[`settledSubPixelBinBp`](../multiregiondisplaymixin#getter-settledsubpixelbinbp)</span>, <span id="getter-canrender">[`canRender`](../multiregiondisplaymixin#getter-canrender)</span>, <span id="getter-renderscanvas">[`rendersCanvas`](../multiregiondisplaymixin#getter-renderscanvas)</span>, <span id="getter-trackvisibleregions">[`trackVisibleRegions`](../multiregiondisplaymixin#getter-trackvisibleregions)</span>, <span id="getter-viewportwithinloadeddata">[`viewportWithinLoadedData`](../multiregiondisplaymixin#getter-viewportwithinloadeddata)</span>, <span id="getter-loadingonscreen">[`loadingOnScreen`](../multiregiondisplaymixin#getter-loadingonscreen)</span>, <span id="getter-fetchoutrun">[`fetchOutrun`](../multiregiondisplaymixin#getter-fetchoutrun)</span>, <span id="getter-viewportempty">[`viewportEmpty`](../multiregiondisplaymixin#getter-viewportempty)</span>, <span id="getter-fetchsuspended">[`fetchSuspended`](../multiregiondisplaymixin#getter-fetchsuspended)</span>, <span id="getter-layoutready">[`layoutReady`](../multiregiondisplaymixin#getter-layoutready)</span>, <span id="getter-datasuperseded">[`dataSuperseded`](../multiregiondisplaymixin#getter-datasuperseded)</span>, <span id="getter-fetchheld">[`fetchHeld`](../multiregiondisplaymixin#getter-fetchheld)</span>, <span id="getter-renderblocks">[`renderBlocks`](../multiregiondisplaymixin#getter-renderblocks)</span>, <span id="getter-fetchinputs">[`fetchInputs`](../multiregiondisplaymixin#getter-fetchinputs)</span>, <span id="getter-regionpayloads">[`regionPayloads`](../multiregiondisplaymixin#getter-regionpayloads)</span>, <span id="getter-hasregiondata">[`hasRegionData`](../multiregiondisplaymixin#getter-hasregiondata)</span>, <span id="getter-stalesettingsdrawn">[`staleSettingsDrawn`](../multiregiondisplaymixin#getter-stalesettingsdrawn)</span>, <span id="getter-datacurrent">[`dataCurrent`](../multiregiondisplaymixin#getter-datacurrent)</span>, <span id="getter-loadedassembly">[`loadedAssembly`](../multiregiondisplaymixin#getter-loadedassembly)</span>, <span id="getter-phaseviewportcurrent">[`phaseViewportCurrent`](../multiregiondisplaymixin#getter-phaseviewportcurrent)</span>, <span id="getter-svgready">[`svgReady`](../multiregiondisplaymixin#getter-svgready)</span>, <span id="getter-datasettled">[`dataSettled`](../multiregiondisplaymixin#getter-datasettled)</span>, <span id="getter-gateremeasurepending">[`gateRemeasurePending`](../multiregiondisplaymixin#getter-gateremeasurepending)</span>, <span id="getter-paintinert">[`paintInert`](../multiregiondisplaymixin#getter-paintinert)</span>, <span id="getter-paintsuperseded">[`paintSuperseded`](../multiregiondisplaymixin#getter-paintsuperseded)</span>, <span id="getter-displayphase">[`displayPhase`](../multiregiondisplaymixin#getter-displayphase)</span>

From [FetchMixin](../fetchmixin): <span id="getter-isloading">[`isLoading`](../fetchmixin#getter-isloading)</span>, <span id="getter-isloadingorcanceled">[`isLoadingOrCanceled`](../fetchmixin#getter-isloadingorcanceled)</span>, <span id="getter-fetchinert">[`fetchInert`](../fetchmixin#getter-fetchinert)</span>, <span id="getter-awaitingprerequisite">[`awaitingPrerequisite`](../fetchmixin#getter-awaitingprerequisite)</span>, <span id="getter-settingsfetchinputs">[`settingsFetchInputs`](../fetchmixin#getter-settingsfetchinputs)</span>

From [RenderLifecycleMixin](../renderlifecyclemixin): <span id="getter-painted">[`painted`](../renderlifecyclemixin#getter-painted)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="getter-bytegateadapterconfig">[`byteGateAdapterConfig`](../regiontoolargemixin#getter-bytegateadapterconfig)</span>, <span id="getter-densitytoolarge">[`densityTooLarge`](../regiontoolargemixin#getter-densitytoolarge)</span>, <span id="getter-bytegateadapterpath">[`byteGateAdapterPath`](../regiontoolargemixin#getter-bytegateadapterpath)</span>, <span id="getter-adapterfetchsizelimit">[`adapterFetchSizeLimit`](../regiontoolargemixin#getter-adapterfetchsizelimit)</span>, <span id="getter-gateviewportspanbp">[`gateViewportSpanBp`](../regiontoolargemixin#getter-gateviewportspanbp)</span>, <span id="getter-gateviewport">[`gateViewport`](../regiontoolargemixin#getter-gateviewport)</span>, <span id="getter-configuredfetchsizelimit">[`configuredFetchSizeLimit`](../regiontoolargemixin#getter-configuredfetchsizelimit)</span>, <span id="getter-writtenfetchsizelimit">[`writtenFetchSizeLimit`](../regiontoolargemixin#getter-writtenfetchsizelimit)</span>, <span id="getter-configforceload">[`configForceLoad`](../regiontoolargemixin#getter-configforceload)</span>, <span id="getter-aboveforceloadfloor">[`aboveForceLoadFloor`](../regiontoolargemixin#getter-aboveforceloadfloor)</span>, <span id="getter-gateexempt">[`gateExempt`](../regiontoolargemixin#getter-gateexempt)</span>, <span id="getter-estimatedfetchbytes">[`estimatedFetchBytes`](../regiontoolargemixin#getter-estimatedfetchbytes)</span>, <span id="getter-gatebytelimit">[`gateByteLimit`](../regiontoolargemixin#getter-gatebytelimit)</span>, <span id="getter-gateactive">[`gateActive`](../regiontoolargemixin#getter-gateactive)</span>, <span id="getter-gatemeasurementstale">[`gateMeasurementStale`](../regiontoolargemixin#getter-gatemeasurementstale)</span>, <span id="getter-densitygateactive">[`densityGateActive`](../regiontoolargemixin#getter-densitygateactive)</span>, <span id="getter-toolargestatus">[`tooLargeStatus`](../regiontoolargemixin#getter-toolargestatus)</span>, <span id="getter-regiontoolarge">[`regionTooLarge`](../regiontoolargemixin#getter-regiontoolarge)</span>, <span id="getter-regiontoolargereason">[`regionTooLargeReason`](../regiontoolargemixin#getter-regiontoolargereason)</span>, <span id="getter-zoomcanreleasegate">[`zoomCanReleaseGate`](../regiontoolargemixin#getter-zoomcanreleasegate)</span>, <span id="getter-gateskipsmeasuredviewport">[`gateSkipsMeasuredViewport`](../regiontoolargemixin#getter-gateskipsmeasuredviewport)</span>

From [TrackHeightMixin](../trackheightmixin): <span id="getter-heldpanelheight">[`heldPanelHeight`](../trackheightmixin#getter-heldpanelheight)</span>, <span id="getter-configuredheight">[`configuredHeight`](../trackheightmixin#getter-configuredheight)</span>, <span id="getter-requestedheight">[`requestedHeight`](../trackheightmixin#getter-requestedheight)</span>, <span id="getter-allottedheight">[`allottedHeight`](../trackheightmixin#getter-allottedheight)</span>, <span id="getter-height">[`height`](../trackheightmixin#getter-height)</span>, <span id="getter-resizing">[`resizing`](../trackheightmixin#getter-resizing)</span>, <span id="getter-scrollcontentheight">[`scrollContentHeight`](../trackheightmixin#getter-scrollcontentheight)</span>, <span id="getter-scrollviewportheight">[`scrollViewportHeight`](../trackheightmixin#getter-scrollviewportheight)</span>, <span id="getter-scrollableheight">[`scrollableHeight`](../trackheightmixin#getter-scrollableheight)</span>

From [BaseDisplay](../basedisplay): <span id="getter-parenttrack">[`parentTrack`](../basedisplay#getter-parenttrack)</span>, <span id="getter-selectedfeatureid">[`selectedFeatureId`](../basedisplay#getter-selectedfeatureid)</span>, <span id="getter-renderingcomponent">[`RenderingComponent`](../basedisplay#getter-renderingcomponent)</span>, <span id="getter-displayblurb">[`DisplayBlurb`](../basedisplay#getter-displayblurb)</span>, <span id="getter-adapterconfig">[`adapterConfig`](../basedisplay#getter-adapterconfig)</span>, <span id="getter-isminimized">[`isMinimized`](../basedisplay#getter-isminimized)</span>, <span id="getter-featurenoun">[`featureNoun`](../basedisplay#getter-featurenoun)</span>, <span id="getter-featurewidgettype">[`featureWidgetType`](../basedisplay#getter-featurewidgettype)</span>, <span id="getter-plotkeys">[`plotKeys`](../basedisplay#getter-plotkeys)</span>, <span id="getter-plot">[`plot`](../basedisplay#getter-plot)</span>, <span id="getter-confignotices">[`configNotices`](../basedisplay#getter-confignotices)</span>, <span id="getter-notices">[`notices`](../basedisplay#getter-notices)</span>, <span id="getter-plotexamples">[`plotExamples`](../basedisplay#getter-plotexamples)</span>, <span id="getter-configdocsurl">[`configDocsUrl`](../basedisplay#getter-configdocsurl)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-exportedfeatures">**exportedFeatures**</span><br><code>(features: Feature[]) =&gt; Feature[]</code> | The exported features this display draws: those of a subtrack no filter, focus or subtree hides, each scored by the field plotted (`exportedWiggleFeatures`). Asked of the rows hidden rather than the rows shown, so an export before the first fetch lists its subtracks keeps every feature. |
| <span id="method-scoremarksat">**scoreMarksAt**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>({ refName, start, end, }: Omit&lt;…&gt;) =&gt; ScoreMark[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>({ refName, start, end, }: Omit&lt;Region, "assemblyName"&gt;) =&gt; ScoreMark[]</code></pre></dialog></span> | Every value drawn at a locus, with its y in the display's own px: what a screenshot callout naming a score lands on. An empty span is the base after it. |
| <span id="method-configproblemsof">**configProblemsOf**</span><br><code>(conf: AnyConfigurationModel) =&gt; string[]</code> | The schema's rules, then what the plot cannot paint as written: threshold cuts past eight, and a gradient on a line. |
| <span id="method-trackmenuitems">**trackMenuItems**</span><br><code>() =&gt; MenuItem[]</code> |  |
| <span id="method-contextmenuitems">**contextMenuItems**</span><br><code>() =&gt; MenuItem[]</code> | Right-click menu, built from the column under the click. The position is captured here rather than read inside the onClick, because `closeContextMenu` runs first when an item is clicked. |

<details class="inherited-members" data-pagefind-ignore>
<summary>17 inherited methods from 6 models</summary>

From [TreeSidebarMixin](../treesidebarmixin): <span id="method-svgsidebarwidth">[`svgSidebarWidth`](../treesidebarmixin#method-svgsidebarwidth)</span>, <span id="method-rowcolorfor">[`rowColorFor`](../treesidebarmixin#method-rowcolorfor)</span>, <span id="method-orderdropsrowtree">[`orderDropsRowTree`](../treesidebarmixin#method-orderdropsrowtree)</span>, <span id="method-unreadfilterfieldnotice">[`unreadFilterFieldNotice`](../treesidebarmixin#method-unreadfilterfieldnotice)</span>, <span id="method-rowannotationnotices">[`rowAnnotationNotices`](../treesidebarmixin#method-rowannotationnotices)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="method-parkedcolorof">[`parkedColorOf`](../parkedcolormixin#method-parkedcolorof)</span>

From [LegendMixin](../legendmixin): <span id="method-colorscalesin">[`colorScalesIn`](../legendmixin#method-colorscalesin)</span>, <span id="method-legendspecin">[`legendSpecIn`](../legendmixin#method-legendspecin)</span>

From [MultiRegionDisplayMixin](../multiregiondisplaymixin): <span id="method-regionhasdata">[`regionHasData`](../multiregiondisplaymixin#method-regionhasdata)</span>, <span id="method-iscachevalid">[`isCacheValid`](../multiregiondisplaymixin#method-iscachevalid)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="method-gatefetchstate">[`gateFetchState`](../regiontoolargemixin#method-gatefetchstate)</span>, <span id="method-resolvedbytelimit">[`resolvedByteLimit`](../regiontoolargemixin#method-resolvedbytelimit)</span>

From [BaseDisplay](../basedisplay): <span id="method-renderingprops">[`renderingProps`](../basedisplay#method-renderingprops)</span>, <span id="method-exportcandidates">[`exportCandidates`](../basedisplay#method-exportcandidates)</span>, <span id="method-liftplot">[`liftPlot`](../basedisplay#method-liftplot)</span>, <span id="method-plotproblems">[`plotProblems`](../basedisplay#method-plotproblems)</span>, <span id="method-plotwrites">[`plotWrites`](../basedisplay#method-plotwrites)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setrpcdata">**setRpcData**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(displayedRegionIndex, data, region) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(displayedRegionIndex: number, data: WiggleDataResult, region: Region) =&gt; void</code></pre></dialog></span> | Stage a region as fetched, with this mixin's payload shape — so a test stands up a loaded display in one call. Production goes through `ctx.commitRegion`. |
| <span id="action-selectfeature">**selectFeature**</span><br><code>(feat: WiggleHoveredFeature) =&gt; void</code> |  |
| <span id="action-setresolution">**setResolution**</span><br><code>(res: number) =&gt; void</code> |  |
| <span id="action-setorigin">**setOrigin**</span><br><code>(val?: number) =&gt; void</code> |  |
| <span id="action-setmark">**setMark**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(mark, interpolate?) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(mark: "bar" &#124; "line" &#124; "point" &#124; "rect", interpolate?: "linear" &#124; "step") =&gt; void</code></pre></dialog></span> | The plot's `mark.type`, and a line's `mark.interpolate`; any other type resets `interpolate`, which only a line reads. |
| <span id="action-sety">**setY**</span><br><code>(field: string) =&gt; void</code> | The field plotted on the value axis: a stored summary (`score`, `minScore`, `maxScore`) or any feature field. |
| <span id="action-setextent">**setExtent**</span><br><code>(val: "min-max" &#124; "none") =&gt; void</code> |  |
| <span id="action-setpointsize">**setPointSize**</span><br><code>(val?: number) =&gt; void</code> |  |
| <span id="action-setstrokewidth">**setStrokeWidth**</span><br><code>(val?: number) =&gt; void</code> |  |
| <span id="action-setrowsfield">**setRowsField**</span><br><code>(field: string) =&gt; void</code> | The layout half of a Plot type leaf — `source` (`Multi-row`), a source attribute (`Rows by group`) or `''` (`Overlapping`), each holding the five plot names. Writes the field alone, so the arrangement survives a trip through the shared plot and comes back with the rows. A grouping field left behind is kept as `lastGroupingField`, which the Plot type menu offers to return to. |
| <span id="action-setrowlayout">**setRowLayout**</span><br><code>(on: boolean) =&gt; void</code> | `setRowsField` as a switch: a row per source, or one shared box. |
| <span id="action-startrenderingbackend">**startRenderingBackend**</span><br><code>(backend: WiggleRenderingBackend) =&gt; void</code> |  |
| <span id="action-setshowrowseparators">**setShowRowSeparators**</span><br><code>(arg: boolean) =&gt; void</code> |  |
| <span id="action-setplot">**setPlot**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>({ mark, rowsField, rowLayout }: {…}) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>({ mark, rowsField, rowLayout }: { mark: WiggleMarkObject; rowsField?: string; rowLayout?: boolean; }) =&gt; void</code></pre></dialog></span> | A Plot type leaf whole: `setMark` then `setRowsField` in one action, so the regions encode once and never as the new plot in the old layout. `rowLayout` is the older spelling (v5.0.0 betas): `true` is `rowsField: 'source'`, `false` is `''`. |
| <span id="action-openplotdialog">**openPlotDialog**</span><br><code>(seed?: Plot) =&gt; void</code> | The arrangement dialog's "Edit plot..." button: the color object and the rows beside it as text, the escape for a ramp, several cut points or a typed row order, none of which the dialog's own controls offer. |
| <span id="action-sortrowsbyscoreat">**sortRowsByScoreAt**</span><br><code>(refName: string, pos: number) =&gt; boolean</code> | Rank the rows by each source's score at one genomic base. Reads the region data already in hand — no refetch, no RPC — and writes the order through `rows.sort`, the same channel clustering and the arrangement dialog write, so "Reset row order" undoes all three.<br><br>Named by coordinate rather than by loaded-region index because both entry points are: the right-click hit resolves to one, and a session's `sortRowsBy` holds one across a reload. Resolving that region and refusing the two cases where a sort would only cost a `rows.sort` write are `sortRowsAtColumn`'s, shared with the multi-row feature display's twin, and so is the returned "did it sort" the declarative entry point reads to decide whether to keep its trigger for a later fetch. |
| <span id="action-fetchneeded">**fetchNeeded**</span><br><code>(needed: IndexedRegion[]) =&gt; Promise&lt;void&gt;</code> |  |
| <span id="action-resetplotcolor">**resetPlotColor**</span><br><code>() =&gt; void</code> | The plot's color back to the config's, and no parked one kept, which the next pick would bring back. |
| <span id="action-rendersvg">**renderSvg**</span><br><code>(opts?: ExportSvgDisplayOptions) =&gt; Promise&lt;ReactNode&gt;</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>85 inherited actions from 12 models</summary>

From [ContextMenuMixin](../contextmenumixin): <span id="action-opencontextmenu">[`openContextMenu`](../contextmenumixin#action-opencontextmenu)</span>, <span id="action-closecontextmenu">[`closeContextMenu`](../contextmenumixin#action-closecontextmenu)</span>

From [TreeSidebarMixin](../treesidebarmixin): <span id="action-setshowtree">[`setShowTree`](../treesidebarmixin#action-setshowtree)</span>, <span id="action-setshowbranchlength">[`setShowBranchLength`](../treesidebarmixin#action-setshowbranchlength)</span>, <span id="action-setshowrowlabels">[`setShowRowLabels`](../treesidebarmixin#action-setshowrowlabels)</span>, <span id="action-settreeareawidth">[`setTreeAreaWidth`](../treesidebarmixin#action-settreeareawidth)</span>, <span id="action-setrunclustering">[`setRunClustering`](../treesidebarmixin#action-setrunclustering)</span>, <span id="action-setclusterregion">[`setClusterRegion`](../treesidebarmixin#action-setclusterregion)</span>, <span id="action-setsortrowsby">[`setSortRowsBy`](../treesidebarmixin#action-setsortrowsby)</span>, <span id="action-sethoveredtreenode">[`setHoveredTreeNode`](../treesidebarmixin#action-sethoveredtreenode)</span>, <span id="action-settreecanvasref">[`setTreeCanvasRef`](../treesidebarmixin#action-settreecanvasref)</span>, <span id="action-setmouseovercanvasref">[`setMouseoverCanvasRef`](../treesidebarmixin#action-setmouseovercanvasref)</span>, <span id="action-setroworder">[`setRowOrder`](../treesidebarmixin#action-setroworder)</span>, <span id="action-setrowlabels">[`setRowLabels`](../treesidebarmixin#action-setrowlabels)</span>, <span id="action-setrowfocus">[`setRowFocus`](../treesidebarmixin#action-setrowfocus)</span>, <span id="action-setrowhidden">[`setRowHidden`](../treesidebarmixin#action-setrowhidden)</span>, <span id="action-setrowfilter">[`setRowFilter`](../treesidebarmixin#action-setrowfilter)</span>, <span id="action-showallrows">[`showAllRows`](../treesidebarmixin#action-showallrows)</span>, <span id="action-showonlyrow">[`showOnlyRow`](../treesidebarmixin#action-showonlyrow)</span>, <span id="action-resetrowarrangement">[`resetRowArrangement`](../treesidebarmixin#action-resetrowarrangement)</span>, <span id="action-setrowcolorchannel">[`setRowColorChannel`](../treesidebarmixin#action-setrowcolorchannel)</span>, <span id="action-setrowcolorpins">[`setRowColorPins`](../treesidebarmixin#action-setrowcolorpins)</span>, <span id="action-restoreroworder">[`restoreRowOrder`](../treesidebarmixin#action-restoreroworder)</span>, <span id="action-setrowcolorchoice">[`setRowColorChoice`](../treesidebarmixin#action-setrowcolorchoice)</span>, <span id="action-colorrowsby">[`colorRowsBy`](../treesidebarmixin#action-colorrowsby)</span>, <span id="action-resetrowdefaults">[`resetRowDefaults`](../treesidebarmixin#action-resetrowdefaults)</span>, <span id="action-focuslegendentry">[`focusLegendEntry`](../treesidebarmixin#action-focuslegendentry)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="action-parkcolor">[`parkColor`](../parkedcolormixin#action-parkcolor)</span>, <span id="action-unparkcolor">[`unparkColor`](../parkedcolormixin#action-unparkcolor)</span>

From [LegendMixin](../legendmixin): <span id="action-setshowlegend">[`setShowLegend`](../legendmixin#action-setshowlegend)</span>, <span id="action-dismisslegendsection">[`dismissLegendSection`](../legendmixin#action-dismisslegendsection)</span>

From [StoredHoverMixin](../storedhovermixin): <span id="action-sethoveredfeature">[`setHoveredFeature`](../storedhovermixin#action-sethoveredfeature)</span>, <span id="action-clearhoveredfeature">[`clearHoveredFeature`](../storedhovermixin#action-clearhoveredfeature)</span>

From [ScoreScaleMixin](../scorescalemixin): <span id="action-setscaletype">[`setScaleType`](../scorescalemixin#action-setscaletype)</span>, <span id="action-setscalezero">[`setScaleZero`](../scorescalemixin#action-setscalezero)</span>, <span id="action-setfencequantile">[`setFenceQuantile`](../scorescalemixin#action-setfencequantile)</span>, <span id="action-setdomainmin">[`setDomainMin`](../scorescalemixin#action-setdomainmin)</span>, <span id="action-setdomainmax">[`setDomainMax`](../scorescalemixin#action-setdomainmax)</span>, <span id="action-setminscore">[`setMinScore`](../scorescalemixin#action-setminscore)</span>, <span id="action-setmaxscore">[`setMaxScore`](../scorescalemixin#action-setmaxscore)</span>, <span id="action-setautoscalegroup">[`setAutoscaleGroup`](../scorescalemixin#action-setautoscalegroup)</span>, <span id="action-setgrid">[`setGrid`](../scorescalemixin#action-setgrid)</span>, <span id="action-setscorerules">[`setScoreRules`](../scorescalemixin#action-setscorerules)</span>, <span id="action-resetyscale">[`resetYScale`](../scorescalemixin#action-resetyscale)</span>

From [MultiRegionDisplayMixin](../multiregiondisplaymixin): <span id="action-setloadedregion">[`setLoadedRegion`](../multiregiondisplaymixin#action-setloadedregion)</span>, <span id="action-evictregionstore">[`evictRegionStore`](../multiregiondisplaymixin#action-evictregionstore)</span>, <span id="action-droploadedregion">[`dropLoadedRegion`](../multiregiondisplaymixin#action-droploadedregion)</span>, <span id="action-cleardisplayspecificdata">[`clearDisplaySpecificData`](../multiregiondisplaymixin#action-cleardisplayspecificdata)</span>, <span id="action-clearsettingsbakeddata">[`clearSettingsBakedData`](../multiregiondisplaymixin#action-clearsettingsbakeddata)</span>, <span id="action-lapseheldfetch">[`lapseHeldFetch`](../multiregiondisplaymixin#action-lapseheldfetch)</span>, <span id="action-clearallrpcdata">[`clearAllRpcData`](../multiregiondisplaymixin#action-clearallrpcdata)</span>, <span id="action-invalidatesettings">[`invalidateSettings`](../multiregiondisplaymixin#action-invalidatesettings)</span>, <span id="action-reload">[`reload`](../multiregiondisplaymixin#action-reload)</span>, <span id="action-fetchregions">[`fetchRegions`](../multiregiondisplaymixin#action-fetchregions)</span>, <span id="action-afterattach">[`afterAttach`](../multiregiondisplaymixin#action-afterattach)</span>

From [FetchMixin](../fetchmixin): <span id="action-seterror">[`setError`](../fetchmixin#action-seterror)</span>, <span id="action-setstatusmessage">[`setStatusMessage`](../fetchmixin#action-setstatusmessage)</span>, <span id="action-stopactivefetch">[`stopActiveFetch`](../fetchmixin#action-stopactivefetch)</span>, <span id="action-openstatusstream">[`openStatusStream`](../fetchmixin#action-openstatusstream)</span>, <span id="action-cancelfetch">[`cancelFetch`](../fetchmixin#action-cancelfetch)</span>, <span id="action-cancelfetchbyuser">[`cancelFetchByUser`](../fetchmixin#action-cancelfetchbyuser)</span>, <span id="action-beforedestroy">[`beforeDestroy`](../fetchmixin#action-beforedestroy)</span>, <span id="action-beginfetch">[`beginFetch`](../fetchmixin#action-beginfetch)</span>, <span id="action-endfetch">[`endFetch`](../fetchmixin#action-endfetch)</span>, <span id="action-runfetch">[`runFetch`](../fetchmixin#action-runfetch)</span>

From [RenderLifecycleMixin](../renderlifecyclemixin): <span id="action-markcanvasdrawn">[`markCanvasDrawn`](../renderlifecyclemixin#action-markcanvasdrawn)</span>, <span id="action-resetcanvasdrawn">[`resetCanvasDrawn`](../renderlifecyclemixin#action-resetcanvasdrawn)</span>, <span id="action-stoprenderingbackend">[`stopRenderingBackend`](../renderlifecyclemixin#action-stoprenderingbackend)</span>, <span id="action-rendernow">[`renderNow`](../renderlifecyclemixin#action-rendernow)</span>, <span id="action-setoffscreen">[`setOffScreen`](../renderlifecyclemixin#action-setoffscreen)</span>, <span id="action-setrendererror">[`setRenderError`](../renderlifecyclemixin#action-setrendererror)</span>, <span id="action-attachrenderingbackend">[`attachRenderingBackend`](../renderlifecyclemixin#action-attachrenderingbackend)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="action-clearbyteestimate">[`clearByteEstimate`](../regiontoolargemixin#action-clearbyteestimate)</span>, <span id="action-cleargatemeasurements">[`clearGateMeasurements`](../regiontoolargemixin#action-cleargatemeasurements)</span>, <span id="action-setforceloadtrack">[`setForceLoadTrack`](../regiontoolargemixin#action-setforceloadtrack)</span>, <span id="action-commitfetchbytes">[`commitFetchBytes`](../regiontoolargemixin#action-commitfetchbytes)</span>, <span id="action-forceload">[`forceLoad`](../regiontoolargemixin#action-forceload)</span>

From [TrackHeightMixin](../trackheightmixin): <span id="action-setscrolltop">[`setScrollTop`](../trackheightmixin#action-setscrolltop)</span>, <span id="action-sethostheight">[`setHostHeight`](../trackheightmixin#action-sethostheight)</span>, <span id="action-setpanelheight">[`setPanelHeight`](../trackheightmixin#action-setpanelheight)</span>, <span id="action-setheight">[`setHeight`](../trackheightmixin#action-setheight)</span>, <span id="action-resizeheight">[`resizeHeight`](../trackheightmixin#action-resizeheight)</span>, <span id="action-applydisplaysettings">[`applyDisplaySettings`](../trackheightmixin#action-applydisplaysettings)</span>, <span id="action-expandtocontentheight">[`expandToContentHeight`](../trackheightmixin#action-expandtocontentheight)</span>

From [BaseDisplay](../basedisplay): <span id="action-applyplot">[`applyPlot`](../basedisplay#action-applyplot)</span>

</details>
