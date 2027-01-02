---
id: dotplotview
title: DotplotView
description: "Plots the alignments between two assemblies, one on each axis, as a dot plot."
sidebar_label: View -> DotplotView
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `dotplot-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/dotplot-view/src/DotplotView/model.ts).

Plots the alignments between two assemblies, one on each axis, as a dot
plot.

## Example usage

Hand-authored under `defaultSession.views`, with every setting written
directly on the view object. `views` lists the two assemblies on the axes and
`tracks` the synteny track(s) to plot (self-vs-self is allowed):

```js
{
  type: 'DotplotView',
  views: [{ assembly: 'hg38' }, { assembly: 'mm10' }],
  tracks: ['hg38_vs_mm10.paf'],
  encoding: { color: 'query' },
}
```

`autoDiagonalize` and a per-axis `loc` on each `views` entry are the other
launch keys; everything else is a property below.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-id">**id**</span><br><code>string</code> · default <code>createElementId()</code> | The identifier references to this node resolve through. A snapshot that leaves it out gets a generated one. |
| <span id="property-type">**type**</span><br><code>"DotplotView"</code> | Always `"DotplotView"`, the name a snapshot selects this model by. |
| <span id="property-height">**height**</span><br><code>number</code> · default <code>600</code> | the height of the plot in pixels |
| <span id="property-assemblynames">**assemblyNames**</span><br><code>string[]</code> · default <code>[]</code> | the two assemblies being compared, horizontal axis first. A spec normally names these per axis instead, as `views[0].assembly` and `views[1].assembly`. |
| <span id="property-indels">**indels**</span><br><code><a href="../../config/syntenyindels">SyntenyIndelsConfig</a></code> · default <code>{}</code> | The insertions and deletions inside each alignment, a [](/docs/config/syntenyindels) part: `{ show: false }` plots each alignment as one straight segment, and `{ encoding: { opacity: 0 } }` leaves each indel a gap in its line; unset draws each indel's line. |
| <span id="property-axis">**axis**</span><br><code><a href="../../config/dotplotaxis">DotplotAxisConfig</a></code> · default <code>{}</code> | Both genome axes' guide, a [](/docs/config/dotplotaxis) object: `grid` extends each axis' ruler ticks across the plot as faint lines, the way LinearGenomeView's `axis.grid` extends its ruler down over the tracks, and `labels` numbers the major ticks. |
| <span id="property-coord">**coord**</span><br><code><a href="../../config/syntenycoord">SyntenyCoordConfig</a></code> · default <code>{}</code> | The coordinate system, a [](/docs/config/syntenycoord) object: `{ ratio: 1 }` keeps hview and vview at one bpPerPx so the plot stays square. Wheel zoom already preserves the ratio; box-zoom and other independent ops trigger an autorun resync. |
| <span id="property-linewidth">**lineWidth**</span><br><code>number</code> · default <code>2.5</code> | Line width in CSS pixels of every alignment in the plot |
| <span id="property-hview">**hview**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>Dotplot1DView &amp; { readonly width: number; … }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code><a href="../dotplot1dview">Dotplot1DView</a> &amp; { readonly width: number; readonly maxBpPerPx: number; readonly labelMarginPx: number; readonly blockLabelKeysToHide: Set&lt;string&gt;; readonly refNameLabelStartsPx: number[]; toScreenPx(alongPx: number): number; fromScreenPx(screenPx: number): number; readonly regionLines: AxisLine[]; readonly gridlines: TickLine[]; }</code></pre></dialog></span> · default <code>{}</code> | the horizontal axis, as a full 1D view state. A spec writes `views[0]` instead, which the launcher resolves into this. |
| <span id="property-vview">**vview**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>Dotplot1DView &amp; { readonly width: number; … }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code><a href="../dotplot1dview">Dotplot1DView</a> &amp; { readonly width: number; readonly maxBpPerPx: number; readonly labelMarginPx: number; readonly blockLabelKeysToHide: Set&lt;string&gt;; readonly refNameLabelStartsPx: number[]; toScreenPx(alongPx: number): number; fromScreenPx(screenPx: number): number; readonly regionLines: AxisLine[]; readonly gridlines: TickLine[]; }</code></pre></dialog></span> · default <code>{}</code> | the vertical axis, the counterpart to `hview`. A spec writes `views[1]`. |
| <span id="property-tracks">**tracks**</span><br><code>TrackModelOf&lt;DisplayModel&gt;[]</code> |  |
| <span id="property-launch">**launch**</span><br><code>LaunchInput&lt;DotplotViewCommands&gt; &#124; undefined</code> | transient launch state: the settings written on the view object that need resolving before they can be view state — the two axis assemblies, track recipes, highlights. `preProcessSnapshot` moves them here off the snapshot, the afterAttach autorun applies them and clears this, so a saved session never retains it. Not written by hand: author every setting directly on the view. |

<details class="inherited-members" data-pagefind-ignore>
<summary>8 inherited properties from 5 models</summary>

From [SyntenyViewMixin](../syntenyviewmixin): <span id="property-data">[`data`](../syntenyviewmixin#property-data)</span>, <span id="property-legend">[`legend`](../syntenyviewmixin#property-legend)</span>

From [TrackColorsMixin](../trackcolorsmixin): <span id="property-encoding">[`encoding`](../trackcolorsmixin#property-encoding)</span>, <span id="property-trackcolors">[`trackColors`](../trackcolorsmixin#property-trackcolors)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="property-parkedcolors">[`parkedColors`](../parkedcolormixin#property-parkedcolors)</span>

From [SyntenyFilterMixin](../syntenyfiltermixin): <span id="property-filter">[`filter`](../syntenyfiltermixin#property-filter)</span>

From [BaseViewModel](../baseviewmodel): <span id="property-displayname">[`displayName`](../baseviewmodel#property-displayname)</span>, <span id="property-minimized">[`minimized`](../baseviewmodel#property-minimized)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-volatilewidth">**volatileWidth**</span><br><code>number &#124; undefined</code> |  |
| <span id="volatile-axisfontfamily">**axisFontFamily**</span><br><code>string &#124; undefined</code> | the font family the axes are measured in: an SVG export's while it lays the figure out, else the app's |
| <span id="volatile-volatileerror">**volatileError**</span><br><code>unknown</code> |  |
| <span id="volatile-cursormode">**cursorMode**</span><br><code>string</code> | these are 'personal preferences', stored in volatile and loaded/written to localStorage |

<details class="inherited-members" data-pagefind-ignore>
<summary>16 inherited volatiles from 6 models</summary>

From [SyntenyViewMixin](../syntenyviewmixin): <span id="volatile-colorlegenddismissedfor">[`colorLegendDismissedFor`](../syntenyviewmixin#volatile-colorlegenddismissedfor)</span>

From [TrackColorsMixin](../trackcolorsmixin): <span id="volatile-seenattributeranges">[`seenAttributeRanges`](../trackcolorsmixin#volatile-seenattributeranges)</span>

From [ImportFormSyntenyMixin](../importformsyntenymixin): <span id="volatile-importformsyntenytrackselections">[`importFormSyntenyTrackSelections`](../importformsyntenymixin#volatile-importformsyntenytrackselections)</span>

From [DiagonalizeProgressMixin](../diagonalizeprogressmixin): <span id="volatile-awaitingautodiagonalize">[`awaitingAutoDiagonalize`](../diagonalizeprogressmixin#volatile-awaitingautodiagonalize)</span>, <span id="volatile-pendingautodiagonalize">[`pendingAutoDiagonalize`](../diagonalizeprogressmixin#volatile-pendingautodiagonalize)</span>, <span id="volatile-diagonalizestatus">[`diagonalizeStatus`](../diagonalizeprogressmixin#volatile-diagonalizestatus)</span>, <span id="volatile-diagonalizecancel">[`diagonalizeCancel`](../diagonalizeprogressmixin#volatile-diagonalizecancel)</span>, <span id="volatile-diagonalizeerror">[`diagonalizeError`](../diagonalizeprogressmixin#volatile-diagonalizeerror)</span>

From [RenderLifecycleMixin](../renderlifecyclemixin): <span id="volatile-canvasdrawn">[`canvasDrawn`](../renderlifecyclemixin#volatile-canvasdrawn)</span>, <span id="volatile-paintcount">[`paintCount`](../renderlifecyclemixin#volatile-paintcount)</span>, <span id="volatile-currentrenderingbackend">[`currentRenderingBackend`](../renderlifecyclemixin#volatile-currentrenderingbackend)</span>, <span id="volatile-rendertick">[`renderTick`](../renderlifecyclemixin#volatile-rendertick)</span>, <span id="volatile-rendererror">[`renderError`](../renderlifecyclemixin#volatile-rendererror)</span>, <span id="volatile-offscreen">[`offScreen`](../renderlifecyclemixin#volatile-offscreen)</span>

From [BaseViewModel](../baseviewmodel): <span id="volatile-problems">[`problems`](../baseviewmodel#volatile-problems)</span>, <span id="volatile-bodymounted">[`bodyMounted`](../baseviewmodel#volatile-bodymounted)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-owntracks">**ownTracks**</span><br><code>TrackModelOf&lt;DisplayModel&gt;[]</code> | The census entry for this view: the tracks it holds itself. Declared rather than derived — see `BaseViewModel.ownTracks`. |
| <span id="getter-width">**width**</span><br><code>number</code> |  |
| <span id="getter-borderx">**borderX**</span><br><code>number</code> | Left margin: fits the vertical (vview) axis labels. Derived purely from that axis's regions + zoom — never from viewWidth — so it can't feed back through viewWidth = width - borderX into a render loop. |
| <span id="getter-bordery">**borderY**</span><br><code>number</code> | Bottom margin: fits the horizontal (hview) axis labels. See borderX. |
| <span id="getter-pendinglaunch">**pendingLaunch**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>LaunchInput&lt;DotplotViewCommands &amp; {…}&gt; &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>LaunchInput&lt;DotplotViewCommands &amp; { unknown?: Record&lt;string, unknown&gt;; malformed?: Record&lt;string, unknown&gt;; legacyInit?: boolean; }&gt; &#124; undefined</code></pre></dialog></span> | the launch state that still has something to apply — the gate every loading and import-form path below reads. |
| <span id="getter-requestedassemblynames">**requestedAssemblyNames**</span><br><code>string[]</code> | the pair a pending launch names, else the pair on the axes |
| <span id="getter-assemblyerrors">**assemblyErrors**</span><br><code>string &#124; undefined</code> |  |
| <span id="getter-assembliesnotfound">**assembliesNotFound**</span><br><code>string &#124; undefined</code> |  |
| <span id="getter-highlights">**highlights**</span><br><code>HighlightType[]</code> | the session's highlights on either axis' assembly |
| <span id="getter-assembliesinitialized">**assembliesInitialized**</span><br><code>boolean</code> |  |
| <span id="getter-axisassemblyerror">**axisAssemblyError**</span><br><code>Error &#124; undefined</code> | A dotplot plots one assembly against another, so anything but two names here cannot lay out. `initializeDisplayedRegions` walks the two axes in step with this array, so one name leaves the other axis with no regions and `initialized` never comes true — the view sat on its spinner saying "Loading" forever, with the assembly it was supposedly waiting for already loaded. With more than two names the view reads the first two, so a third assembly is not plotted and no message says so.<br><br>Only a hand-authored snapshot can reach this — `setAssemblyNames` writes both, and `applyInit` already rejects an init naming one — and this error reports that case. Zero names is not an error: it is the import form. |
| <span id="getter-error">**error**</span><br><code>unknown</code> | The view's terminal state: whatever the import form's submit threw, else a pair of axes that cannot lay out, else whatever the assemblies did, a missing one included. Declared here so every reader below uses the same expression; re-spelling it in `showImportForm` and `showLoading` would mean adding a third source of error in three places. |
| <span id="getter-initialized">**initialized**</span><br><code>boolean</code> |  |
| <span id="getter-hassomethingtoshow">**hasSomethingToShow**</span><br><code>boolean</code> |  |
| <span id="getter-initpending">**initPending**</span><br><code>boolean</code> | An `init` blob that has not been applied yet — `installInitAutorun` clears it as the last thing an apply pass does. The plot is assembling itself: the axes can already exist, and be initialized, while the tracks or the region restriction are still to come, which is why the `settled` gate reads this.<br><br>Read by `settled`, deliberately **not** by `showLoading` — a plot whose axes are up is worth showing while the rest loads. LGV's equivalent is `awaitingInitNavigation`, a narrower thing (init set and nothing on screen at all) that it does fold into `showLoading`; the two differ exactly where a reader would assume they agree. |
| <span id="getter-showimportform">**showImportForm**</span><br><code>boolean</code> | Whether to show the import form |
| <span id="getter-showloading">**showLoading**</span><br><code>boolean</code> | Whether to show a loading indicator instead of the import form or view |
| <span id="getter-loadingassembly">**loadingAssembly**</span><br><code><a href="../assembly">Assembly</a> &#124; undefined</code> | The assembly whose load the spinner is waiting on. |
| <span id="getter-loading">**loading**</span><br><code>ViewLoading &#124; undefined</code> | The loading screen's text while `showLoading`, taken from the assembly being waited on; undefined otherwise. |
| <span id="getter-status">**status**</span><br><code>ViewStatus</code> | The view's lifecycle as one value — ready, error, loading or noRegions — for a host that draws its own chrome and has to render all four. Same shape and same precedence as the linear view's, through `computeViewStatus`. |
| <span id="getter-viewwidth">**viewWidth**</span><br><code>number</code> | Plot area width. Floored at 0: the axis borders have a MIN_BORDER floor, so a container narrower than that would otherwise yield a negative canvas dimension and a negative maxBpPerPx. |
| <span id="getter-viewheight">**viewHeight**</span><br><code>number</code> | Plot area height. Floored at 0, see viewWidth. |
| <span id="getter-gridlinesempty">**gridlinesEmpty**</span><br><code>boolean</code> | The setting is on and neither axis has ruler ticks to extend across the plot. The ticked checkbox then changes nothing, so the menu says why instead of looking broken. The whole-genome view is this. |
| <span id="getter-hasvisibleregions">**hasVisibleRegions**</span><br><code>boolean</code> | Both axes have a region on screen, so the plot has a grid to draw and a first block to anchor its backdrop rect on. The grid reads the two block lists' heads, which only this makes safe. |
| <span id="getter-views">**views**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(Dotplot1DView &amp; { readonly width: number; … })[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(<a href="../dotplot1dview">Dotplot1DView</a> &amp; { readonly width: number; readonly maxBpPerPx: number; readonly labelMarginPx: number; readonly blockLabelKeysToHide: Set&lt;string&gt;; readonly refNameLabelStartsPx: number[]; toScreenPx(alongPx: number): number; fromScreenPx(screenPx: number): number; readonly regionLines: AxisLine[]; readonly gridlines: TickLine[]; })[]</code></pre></dialog></span> |  |
| <span id="getter-drawcigar">**drawCigar**</span><br><code>boolean</code> | `indels.show`: whether each alignment's CIGAR shapes its line. |
| <span id="getter-indelgaps">**indelGaps**</span><br><code>boolean</code> | Whether each indel is left a gap rather than drawn. |
| <span id="getter-axisgrid">**axisGrid**</span><br><code>boolean</code> | `axis.grid`: whether each axis' ticks run across the plot. |
| <span id="getter-axislabels">**axisLabels**</span><br><code>boolean</code> | `axis.labels`: whether each axis numbers its major ticks. |
| <span id="getter-ratio">**ratio**</span><br><code>1 &#124; undefined</code> | `coord.ratio`: 1 while both axes are held at one bp/px. |
| <span id="getter-sharedfitbpperpx">**sharedFitBpPerPx**</span><br><code>number</code> | The zoom-out limit both axes share under `coord.ratio`: one bpPerPx has to fit the LONGER genome, so it is the larger of the two axes' own fits. Read back by each axis as its `maxBpPerPx` (see `axisMaxBpPerPx`), so every route to a zoom — the buttons, the wheel, box-zoom, `showAllRegions` — clamps against the same ceiling. |
| <span id="getter-dotplotdisplays">**dotplotDisplays**</span><br><code><a href="../dotplotdisplay">DotplotDisplayModel</a>[]</code> | Every DotplotDisplay under this view's tracks. Filtered by `type` rather than taken as `tracks[i].displays[0]`: `showTrack` only ever builds one view-compatible display, but a hand-written or legacy session snapshot is hydrated verbatim, and an empty or foreign `displays` array put an `undefined` into this list that every consumer below dereferences — `settled` and `geometryByDisplayKey` both crash the view on it. Same spelling as the synteny level's `linearSyntenyDisplays`.<br><br>Not index-aligned with `tracks`, so a consumer that wants a display's track reads `display.parentTrack` rather than `tracks[i]`. |
| <span id="getter-trackwarnings">**trackWarnings**</span><br><code>TrackWarning[]</code> | Every loaded track's render warnings, under the name to report them by. Shared with the synteny view's own report (see `collectTrackWarnings` for why the name has to come off the display's `parentTrack`), and a cached computed rather than a render-time flatMap: the header that reads it re-renders on every pointermove of a selection drag, and resolving a name is a `getConf` per track. |
| <span id="getter-surfacereadiness">**surfaceReadiness**</span><br><code>ComparativeSurface</code> | The plot rect as the displays drawing onto it see it: first paint, plus the two flags that mean what is on screen is not the answer yet. Published here so a display reads one field, and so `settled` below and every display's `displayPhase` are computed from the same three values. |
| <span id="getter-displayphase">**displayPhase**</span><br><code>DisplayStatusPhase</code> | What the shared canvas publishes as `data-display-phase`: the ranking over the plots drawing onto it. Its twin `settled` below is the stricter question — see `comparativeReadiness`. |
| <span id="getter-settled">**settled**</span><br><code>boolean</code> | Canvas has painted and no display is still fetching, so what's on screen is the final settled content. The `data-display-drawn` on `dotplot_webgl_canvas`, which screenshot capture and the browser-test suites wait on, reads this — so it must mean "done", not just "first paint".<br><br>This differs from "is every display finished" — see `comparativeReadiness`, which holds both and explains why an error answers them differently. |
| <span id="getter-hovereddisplay">**hoveredDisplay**</span><br><code><a href="../dotplotdisplay">DotplotDisplayModel</a> &#124; undefined</code> | The one track that owns the plot's hover, or undefined. At most one can: `setHoveredFeature` points a single display at the hit and clears every other in the same batch.<br><br>Resolved here so the two readers below — and the components — take the view they already have rather than looping the tracks themselves. |
| <span id="getter-hoveredtooltiplines">**hoveredTooltipLines**</span><br><code>string[] &#124; undefined</code> | The hovered alignment's tooltip lines, or undefined when nothing is hovered. |
| <span id="getter-hoveredhighlight">**hoveredHighlight**</span><br><code>DotplotHoverHighlight &#124; undefined</code> | The hovered alignment's restroke geometry — see `DotplotDisplay.hoveredFeatureHighlight`. |
| <span id="getter-hoveredstretchpath">**hoveredStretchPath**</span><br><code>string &#124; undefined</code> | The stretch under the pointer's restroke — see `DotplotDisplay.hoveredStretchPath`. |
| <span id="getter-geometrybydisplaykey">**geometryByDisplayKey**</span><br><code>Map&lt;number, DotplotGeometryData&gt;</code> | Per-display GPU geometry keyed by `displayKey`. The upload autorun diffs this map: new entries upload, vanished entries evict. Drawn in insertion order, so tracks paint bottom-of-the-list last. |
| <span id="getter-plottransform">**plotTransform**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ viewBpH: number; viewBpV: number; bpPerPxHInv: number; … }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ viewBpH: number; viewBpV: number; bpPerPxHInv: number; bpPerPxVInv: number; viewHeight: number; }</code></pre></dialog></span> | The cumBp -> plot px reconstruction, as the numbers everything that draws or hit-tests this plot runs on: the viewport-start cumBp per axis, the inverse bpPerPx per axis, and the plot height the v axis is flipped through (it lays out bottom-up).<br><br>A separate getter, because three readers want exactly these fields: the render state below, the pick's exact test, and `DotplotDisplay.hoveredFeatureHighlight`. Taking them off `dotplotRenderState` also subscribes to `alpha`, `lineWidth` and the display-key list, so an opacity drag rebuilt the hover path.<br><br>`viewHeight` belongs in here and not beside it: this is also what `setupClearHoverOnPlotMove` watches to decide the plot has moved under a stationary cursor, and a height change slides every alignment down the canvas exactly as a pan does. Without it, the hover stays pinned to the alignment it no longer points at. |
| <span id="getter-dotplotblocks">**dotplotBlocks**</span><br><code>RenderBlock[]</code> | One canvas-wide block per loaded display, in the map's insertion order, so tracks paint bottom-of-the-list last. An empty list is a real frame, not a skip: the backend clears before drawing, so painting zero displays wipes the plot when the last track is hidden. |
| <span id="getter-dotplotrenderstate">**dotplotRenderState**</span><br><code>DotplotRenderState</code> | Aggregated per-frame render state — a resolved value, never undefined; "the view isn't measured yet" is the `canRender` precondition below. |
| <span id="getter-canrender">**canRender**</span><br><code>boolean</code> | Render-lifecycle precondition (overrides `RenderLifecycleMixin`'s default-true hook): before the axes have regions and a measured width there is nothing to paint against. With the autorun pair gated here, `dotplotRenderState` can stay a resolved getter. |
| <span id="getter-paintinert">**paintInert**</span><br><code>boolean</code> | Overrides `RenderLifecycleMixin`'s hook: a measured plot with no tracks on it paints nothing this tick and nothing is coming, so it has finished rather than being pending. The backend answers "did content reach the canvas" off the blocks it drew, which is the right answer for a track still fetching and the wrong one for a canvas with nothing to draw on it.<br><br>`initialized` is the other half and is not redundant with `canRender`: an import form has no tracks either, and it is *not* finished — `AppReadyMarkerComparative` pins that its `settled` stays false, and the marker asks its displays rather than this. |

<details class="inherited-members" data-pagefind-ignore>
<summary>37 inherited getters from 7 models</summary>

From [SyntenyViewMixin](../syntenyviewmixin): <span id="getter-haslodcapableadapter">[`hasLodCapableAdapter`](../syntenyviewmixin#getter-haslodcapableadapter)</span>, <span id="getter-resolution">[`resolution`](../syntenyviewmixin#getter-resolution)</span>, <span id="getter-showlegend">[`showLegend`](../syntenyviewmixin#getter-showlegend)</span>, <span id="getter-legendspec">[`legendSpec`](../syntenyviewmixin#getter-legendspec)</span>

From [SyntenyColorsMixin](../syntenycolorsmixin): <span id="getter-defaultopacity">[`defaultOpacity`](../syntenycolorsmixin#getter-defaultopacity)</span>, <span id="getter-opacitysetting">[`opacitySetting`](../syntenycolorsmixin#getter-opacitysetting)</span>, <span id="getter-opacityfade">[`opacityFade`](../syntenycolorsmixin#getter-opacityfade)</span>, <span id="getter-opacitylevel">[`opacityLevel`](../syntenycolorsmixin#getter-opacitylevel)</span>, <span id="getter-opacityfield">[`opacityField`](../syntenycolorsmixin#getter-opacityfield)</span>

From [TrackColorsMixin](../trackcolorsmixin): <span id="getter-colorsetting">[`colorSetting`](../trackcolorsmixin#getter-colorsetting)</span>, <span id="getter-impliedcolorfield">[`impliedColorField`](../trackcolorsmixin#getter-impliedcolorfield)</span>, <span id="getter-colorpaint">[`colorPaint`](../trackcolorsmixin#getter-colorpaint)</span>, <span id="getter-colorvalue">[`colorValue`](../trackcolorsmixin#getter-colorvalue)</span>, <span id="getter-colordomain">[`colorDomain`](../trackcolorsmixin#getter-colordomain)</span>, <span id="getter-colorrange">[`colorRange`](../trackcolorsmixin#getter-colorrange)</span>, <span id="getter-colorableattributes">[`colorableAttributes`](../trackcolorsmixin#getter-colorableattributes)</span>, <span id="getter-attributeranges">[`attributeRanges`](../trackcolorsmixin#getter-attributeranges)</span>, <span id="getter-colorabletracks">[`colorableTracks`](../trackcolorsmixin#getter-colorabletracks)</span>, <span id="getter-trackcolorassignments">[`trackColorAssignments`](../trackcolorsmixin#getter-trackcolorassignments)</span>, <span id="getter-colorfield">[`colorField`](../trackcolorsmixin#getter-colorfield)</span>, <span id="getter-pickedout">[`pickedOut`](../trackcolorsmixin#getter-pickedout)</span>, <span id="getter-pickedfield">[`pickedField`](../trackcolorsmixin#getter-pickedfield)</span>, <span id="getter-hideunlabelled">[`hideUnlabelled`](../trackcolorsmixin#getter-hideunlabelled)</span>, <span id="getter-haslegendkey">[`hasLegendKey`](../trackcolorsmixin#getter-haslegendkey)</span>, <span id="getter-pickedoutchips">[`pickedOutChips`](../trackcolorsmixin#getter-pickedoutchips)</span>, <span id="getter-colorlegendchips">[`colorLegendChips`](../trackcolorsmixin#getter-colorlegendchips)</span>, <span id="getter-colorscales">[`colorScales`](../trackcolorsmixin#getter-colorscales)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="getter-parkedcolor">[`parkedColor`](../parkedcolormixin#getter-parkedcolor)</span>, <span id="getter-parkedidentity">[`parkedIdentity`](../parkedcolormixin#getter-parkedidentity)</span>

From [SyntenyFilterMixin](../syntenyfiltermixin): <span id="getter-predicates">[`predicates`](../syntenyfiltermixin#getter-predicates)</span>, <span id="getter-minlength">[`minLength`](../syntenyfiltermixin#getter-minlength)</span>

From [RenderLifecycleMixin](../renderlifecyclemixin): <span id="getter-renderscanvas">[`rendersCanvas`](../renderlifecyclemixin#getter-renderscanvas)</span>, <span id="getter-paintsuperseded">[`paintSuperseded`](../renderlifecyclemixin#getter-paintsuperseded)</span>, <span id="getter-painted">[`painted`](../renderlifecyclemixin#getter-painted)</span>

From [BaseViewModel](../baseviewmodel): <span id="getter-rendersdisplays">[`rendersDisplays`](../baseviewmodel#getter-rendersdisplays)</span>, <span id="getter-effectivebodymounted">[`effectiveBodyMounted`](../baseviewmodel#getter-effectivebodymounted)</span>, <span id="getter-ownviews">[`ownViews`](../baseviewmodel#getter-ownviews)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-syntenytracks">**syntenyTracks**</span><br><code>() =&gt; ComparativeTrackModel[]</code> | Annotated for the reason `ComparativeTrackModel` documents: the array is `any`. |
| <span id="method-loadedattributeranges">**loadedAttributeRanges**</span><br><code>() =&gt; Record&lt;string, AttributeRange&gt;[]</code> | Each loaded display's observed attribute spans, which the mixin unions into the domain the legend labels its ramp with. |
| <span id="method-pickablegenomes">**pickableGenomes**</span><br><code>() =&gt; PickableGenome[]</code> | The genome on each axis |
| <span id="method-colorsurface">**colorSurface**</span><br><code>() =&gt; "points"</code> | Flat points, never a CIGAR op. |
| <span id="method-getcoords">**getCoords**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(mousedown: Coord, mouseup: Coord) =&gt; {…} &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(mousedown: Coord, mouseup: Coord) =&gt; { x1: PxToBpResult; x2: PxToBpResult; y1: PxToBpResult; y2: PxToBpResult; } &#124; undefined</code></pre></dialog></span> | Both corners of a drag rect, in bp on each axis. Undefined for a drag too small to be a selection — the same threshold the interaction hook uses to tell a drag from a click. |
| <span id="method-pickfeatureat">**pickFeatureAt**</span><br><code>(x: number, y: number) =&gt; DotplotPlotPickHit &#124; undefined</code> | The alignment under a pointer position (plot px, y downward), across every track on the shared canvas, or undefined.<br><br>Resolved on the model rather than through the rendering backend, which is where this departs from synteny's `backend.pick(...)`: dotplot geometry is already here in absolute cumBp (`display.instanceData`), so this answers with no backend attached at all — before the first paint, through a context loss that has not recovered, and in a test with no canvas. (Both of synteny's backends implement `pick`, so its hover is not GPU-only either despite `gpuRenderingBackend`'s name; what it cannot do is answer while nothing is attached. It lives in the backend because the projected geometry it indexes does, so each backend builds a separate index.)<br><br>Nearest wins across tracks too, ties going to the later track (the one drawn on top) — see `pickDotplotFeature` for why a dotplot answers nearest where a ribbon answers topmost. |
| <span id="method-gethhighlightcoords">**getHHighlightCoords**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(region: {…}) =&gt; { width: number; left: number; } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(region: { assemblyName?: string; refName: string; start: number; end: number; }) =&gt; { width: number; left: number; } &#124; undefined</code></pre></dialog></span> | Map a highlight region to {left, width} px on the horizontal axis. left is already screen-offset. Returns undefined when the region isn't on hview's assembly/displayed regions. |
| <span id="method-getvhighlightcoords">**getVHighlightCoords**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(region: {…}) =&gt; { top: number; height: number; } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(region: { assemblyName?: string; refName: string; start: number; end: number; }) =&gt; { top: number; height: number; } &#124; undefined</code></pre></dialog></span> | Map a highlight region to {top, height} px on the vertical axis. Returns undefined when the region isn't on vview's assembly/displayed regions. |
| <span id="method-highlightmenuitems">**highlightMenuItems**</span><br><code>(_highlight: HighlightType) =&gt; MenuItem[]</code> | a highlight chip's menu rows after Dismiss; extend this to add one |
| <span id="method-menuitems">**menuItems**</span><br><code>() =&gt; MenuItem[]</code> | none while the import form shows |

<details class="inherited-members" data-pagefind-ignore>
<summary>8 inherited methods from 4 models</summary>

From [SyntenyColorsMixin](../syntenycolorsmixin): <span id="method-colorabletrackconfigs">[`colorableTrackConfigs`](../syntenycolorsmixin#method-colorabletrackconfigs)</span>, <span id="method-colorableattributenames">[`colorableAttributeNames`](../syntenycolorsmixin#method-colorableattributenames)</span>, <span id="method-legendalpha">[`legendAlpha`](../syntenycolorsmixin#method-legendalpha)</span>

From [TrackColorsMixin](../trackcolorsmixin): <span id="method-legendcigarops">[`legendCigarOps`](../trackcolorsmixin#method-legendcigarops)</span>, <span id="method-offersreferencecolor">[`offersReferenceColor`](../trackcolorsmixin#method-offersreferencecolor)</span>, <span id="method-trackcolorfor">[`trackColorFor`](../trackcolorsmixin#method-trackcolorfor)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="method-parkedcolorof">[`parkedColorOf`](../parkedcolormixin#method-parkedcolorof)</span>

From [SyntenyFilterMixin](../syntenyfiltermixin): <span id="method-lowerbound">[`lowerBound`](../syntenyfiltermixin#method-lowerbound)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-startrenderingbackend">**startRenderingBackend**</span><br><code>(backend: DotplotRenderingBackend) =&gt; void</code> |  |
| <span id="action-sethoveredfeature">**setHoveredFeature**</span><br><code>(hit: DotplotPlotPickHit &#124; undefined) =&gt; void</code> | Point the whole plot's hover state at one pick hit: the track whose geometry was hit takes the segment index, every other track clears, so `undefined` (a miss) clears the plot. An action rather than a loop in the pointer handler so the N writes run in one MobX batch — and so nothing outside the model has to resolve a `displayKey` to a display. Same shape as the synteny level's `setHoveredFeature`. |
| <span id="action-setcursormode">**setCursorMode**</span><br><code>(mode: CursorMode) =&gt; void</code> |  |
| <span id="action-setdrawcigar">**setDrawCigar**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-setaxisgrid">**setAxisGrid**</span><br><code>(grid: boolean) =&gt; void</code> |  |
| <span id="action-setaxislabels">**setAxisLabels**</span><br><code>(labels: boolean) =&gt; void</code> |  |
| <span id="action-setratio">**setRatio**</span><br><code>(ratio: 1 &#124; undefined) =&gt; void</code> |  |
| <span id="action-setlinewidth">**setLineWidth**</span><br><code>(value: number) =&gt; void</code> |  |
| <span id="action-clearview">**clearView**</span><br><code>() =&gt; void</code> | returns to the import form |
| <span id="action-setwidth">**setWidth**</span><br><code>(newWidth: number) =&gt; number</code> |  |
| <span id="action-setaxisfontfamily">**setAxisFontFamily**</span><br><code>(fontFamily?: string) =&gt; void</code> |  |
| <span id="action-setheight">**setHeight**</span><br><code>(newHeight: number) =&gt; number</code> |  |
| <span id="action-seterror">**setError**</span><br><code>(e: unknown) =&gt; void</code> |  |
| <span id="action-setlaunch">**setLaunch**</span><br><code>(launch?: LaunchInput&lt;DotplotViewCommands&gt;) =&gt; void</code> |  |
| <span id="action-zoomout">**zoomOut**</span><br><code>() =&gt; void</code> |  |
| <span id="action-zoomin">**zoomIn**</span><br><code>() =&gt; void</code> |  |
| <span id="action-scrollxy">**scrollXY**</span><br><code>(dx: number, dy: number) =&gt; void</code> | Pan both axes one gesture step. Each delta is in the scroll direction of its axis, not screen px — the vertical axis lays out bottom-up, and both callers (wheel, drag) already hold the flipped value for other reasons.<br><br>One action rather than two `scroll` calls, because an MST action is a MobX action: unbatched, the render autorun would run twice per pointermove and draw a whole frame against a moved h axis and a stale v one. |
| <span id="action-zoomat">**zoomAt**</span><br><code>(factor: number, [x, y]: Coord) =&gt; void</code> | Zoom both axes by `factor`, holding the locus under a plot-area point still. The anchor is the same component-px `Coord` the drag handlers pass around, so each axis converts it with that axis's `fromScreenPx`, as `getCoords` does.<br><br>Multiplying both axes by one factor keeps wheel zoom ratio-preserving, so the aspect lock never has to correct it. One action, for the reason `scrollXY` documents. |
| <span id="action-activatetrackselector">**activateTrackSelector**</span><br><code>() =&gt; Widget</code> |  |
| <span id="action-showtrack">**showTrack**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackId, initialSnapshot?, …) =&gt; ShownTrack &#124; …</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackId: string, initialSnapshot?: object, displayInitialSnapshot?: DisplayInitialSnapshot, inlineConf?: Record&lt;string, unknown&gt;) =&gt; ShownTrack &#124; undefined</code></pre></dialog></span> | `initialSnapshot` is annotated rather than inferred from its default. A bare `{}` accepts a number, so this signature satisfied `applySyntenyTrackSelections`' `(trackId, level) => void` callback — passing `model.showTrack` there typechecked and handed the pair index over as the new track's snapshot. |
| <span id="action-hidetrack">**hideTrack**</span><br><code>(trackId: string) =&gt; boolean</code> |  |
| <span id="action-toggletrack">**toggleTrack**</span><br><code>(trackId: string) =&gt; boolean</code> |  |
| <span id="action-setassemblynames">**setAssemblyNames**</span><br><code>(x: string, y: string) =&gt; void</code> |  |
| <span id="action-zoomintomousecoords">**zoomInToMouseCoords**</span><br><code>(mousedown: Coord, mouseup: Coord) =&gt; void</code> | zooms into clicked and dragged region. Under `coord.ratio` both axes take the larger of the two fits, so the whole box stays in view on the axis whose plot dimension is shorter. |
| <span id="action-addhighlightfrommousecoords">**addHighlightFromMouseCoords**</span><br><code>(mousedown: Coord, mouseup: Coord) =&gt; void</code> | highlights the clicked and dragged region: the x-span becomes a band on the horizontal axis and the y-span a band on the vertical axis, so the drag rect is their intersection |
| <span id="action-showallregions">**showAllRegions**</span><br><code>() =&gt; void</code> |  |
| <span id="action-initializedisplayedregions">**initializeDisplayedRegions**</span><br><code>() =&gt; void</code> |  |
| <span id="action-openincircularsyntenyview">**openInCircularSyntenyView**</span><br><code>() =&gt; void</code> | a circular view of the two axes' genomes with this view's tracks as ribbons, the second genome reordered to follow the first, and this view's color and length filter |
| <span id="action-launchlinearsyntenyview">**launchLinearSyntenyView**</span><br><code>(mousedown: Coord, mouseup: Coord) =&gt; void</code> | opens a linear synteny view on the clicked and dragged region: the horizontal axis' span on the top row, the vertical axis' below, each fitted to this view's width, with every track that has a linear synteny display, painted and filtered by the settings the two views share |
| <span id="action-launchtrack">**launchTrack**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackId, options?, ...extra) =&gt; Promise&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackId: string, options?: LaunchTrackOptions, ...extra: never[]) =&gt; Promise&lt;ShownTrack &#124; undefined&gt;</code></pre></dialog></span> | showTrack for a track whose display state model may be lazily loaded: loads it, then shows |
| <span id="action-launchtoggletrack">**launchToggleTrack**</span><br><code>(trackId: string) =&gt; Promise&lt;boolean&gt;</code> | toggleTrack with launchTrack's loading behavior |
| <span id="action-exportsvg">**exportSvg**</span><br><code>(opts?: ViewExportSvgOptions) =&gt; Promise&lt;string&gt;</code> | renders the view to SVG markup, which it returns; saves it through FileSaver unless `save: false`. One export runs at a time. |
| <span id="action-squareview">**squareView**</span><br><code>() =&gt; void</code> | Set both axes to their average bpPerPx, re-anchoring each on the locus that was at its center. setBpPerPx alone would leave offsetPx untouched while bpPerPx changed under it, scrolling the plot; the centerAt calls hold it still. Also what the aspect-ratio lock applies to absorb divergence from box-zoom and other per-axis operations — deliberately not clamped to either axis's own maxBpPerPx, since a shared bpPerPx that fits the larger genome necessarily exceeds the smaller axis's limit, and it converges in one step where a clamped one would ping-pong between the two maxima. |

<details class="inherited-members" data-pagefind-ignore>
<summary>42 inherited actions from 9 models</summary>

From [SyntenyViewMixin](../syntenyviewmixin): <span id="action-setresolution">[`setResolution`](../syntenyviewmixin#action-setresolution)</span>, <span id="action-setshowlegend">[`setShowLegend`](../syntenyviewmixin#action-setshowlegend)</span>, <span id="action-setlegendshow">[`setLegendShow`](../syntenyviewmixin#action-setlegendshow)</span>, <span id="action-dismisslegendsection">[`dismissLegendSection`](../syntenyviewmixin#action-dismisslegendsection)</span>

From [SyntenyColorsMixin](../syntenycolorsmixin): <span id="action-setopacity">[`setOpacity`](../syntenycolorsmixin#action-setopacity)</span>, <span id="action-setopacityfield">[`setOpacityField`](../syntenycolorsmixin#action-setopacityfield)</span>

From [TrackColorsMixin](../trackcolorsmixin): <span id="action-observeattributeranges">[`observeAttributeRanges`](../trackcolorsmixin#action-observeattributeranges)</span>, <span id="action-resetattributeranges">[`resetAttributeRanges`](../trackcolorsmixin#action-resetattributeranges)</span>, <span id="action-sethideunlabelled">[`setHideUnlabelled`](../trackcolorsmixin#action-sethideunlabelled)</span>, <span id="action-setcolorfield">[`setColorField`](../trackcolorsmixin#action-setcolorfield)</span>, <span id="action-togglepickedout">[`togglePickedOut`](../trackcolorsmixin#action-togglepickedout)</span>, <span id="action-movepickedout">[`movePickedOut`](../trackcolorsmixin#action-movepickedout)</span>, <span id="action-dropparkedpick">[`dropParkedPick`](../trackcolorsmixin#action-dropparkedpick)</span>, <span id="action-clearpickedout">[`clearPickedOut`](../trackcolorsmixin#action-clearpickedout)</span>, <span id="action-setcolorvalue">[`setColorValue`](../trackcolorsmixin#action-setcolorvalue)</span>, <span id="action-opensolidcolordialog">[`openSolidColorDialog`](../trackcolorsmixin#action-opensolidcolordialog)</span>, <span id="action-setcolordomain">[`setColorDomain`](../trackcolorsmixin#action-setcolordomain)</span>, <span id="action-settrackcolor">[`setTrackColor`](../trackcolorsmixin#action-settrackcolor)</span>, <span id="action-cleartrackcolors">[`clearTrackColors`](../trackcolorsmixin#action-cleartrackcolors)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="action-parkcolor">[`parkColor`](../parkedcolormixin#action-parkcolor)</span>, <span id="action-unparkcolor">[`unparkColor`](../parkedcolormixin#action-unparkcolor)</span>

From [SyntenyFilterMixin](../syntenyfiltermixin): <span id="action-setfilter">[`setFilter`](../syntenyfiltermixin#action-setfilter)</span>, <span id="action-setlowerbound">[`setLowerBound`](../syntenyfiltermixin#action-setlowerbound)</span>

From [ImportFormSyntenyMixin](../importformsyntenymixin): <span id="action-setimportformsyntenytrack">[`setImportFormSyntenyTrack`](../importformsyntenymixin#action-setimportformsyntenytrack)</span>, <span id="action-clearimportformsyntenytracks">[`clearImportFormSyntenyTracks`](../importformsyntenymixin#action-clearimportformsyntenytracks)</span>

From [DiagonalizeProgressMixin](../diagonalizeprogressmixin): <span id="action-setawaitingautodiagonalize">[`setAwaitingAutoDiagonalize`](../diagonalizeprogressmixin#action-setawaitingautodiagonalize)</span>, <span id="action-beginautodiagonalize">[`beginAutoDiagonalize`](../diagonalizeprogressmixin#action-beginautodiagonalize)</span>, <span id="action-finishautodiagonalize">[`finishAutoDiagonalize`](../diagonalizeprogressmixin#action-finishautodiagonalize)</span>, <span id="action-setdiagonalizeerror">[`setDiagonalizeError`](../diagonalizeprogressmixin#action-setdiagonalizeerror)</span>, <span id="action-setdiagonalizecancel">[`setDiagonalizeCancel`](../diagonalizeprogressmixin#action-setdiagonalizecancel)</span>, <span id="action-cancelautodiagonalize">[`cancelAutoDiagonalize`](../diagonalizeprogressmixin#action-cancelautodiagonalize)</span>

From [RenderLifecycleMixin](../renderlifecyclemixin): <span id="action-markcanvasdrawn">[`markCanvasDrawn`](../renderlifecyclemixin#action-markcanvasdrawn)</span>, <span id="action-resetcanvasdrawn">[`resetCanvasDrawn`](../renderlifecyclemixin#action-resetcanvasdrawn)</span>, <span id="action-stoprenderingbackend">[`stopRenderingBackend`](../renderlifecyclemixin#action-stoprenderingbackend)</span>, <span id="action-rendernow">[`renderNow`](../renderlifecyclemixin#action-rendernow)</span>, <span id="action-setoffscreen">[`setOffScreen`](../renderlifecyclemixin#action-setoffscreen)</span>, <span id="action-setrendererror">[`setRenderError`](../renderlifecyclemixin#action-setrendererror)</span>, <span id="action-attachrenderingbackend">[`attachRenderingBackend`](../renderlifecyclemixin#action-attachrenderingbackend)</span>

From [BaseViewModel](../baseviewmodel): <span id="action-addproblem">[`addProblem`](../baseviewmodel#action-addproblem)</span>, <span id="action-setdisplayname">[`setDisplayName`](../baseviewmodel#action-setdisplayname)</span>, <span id="action-setbodymounted">[`setBodyMounted`](../baseviewmodel#action-setbodymounted)</span>, <span id="action-setminimized">[`setMinimized`](../baseviewmodel#action-setminimized)</span>

</details>
