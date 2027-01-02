---
id: lineargenomeview
title: LinearGenomeView
description: "Stacks tracks under a horizontal axis of one or more genomic regions laid end to end, which the user scrolls, zooms and searches."
sidebar_label: View -> LinearGenomeView
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `linear-genome-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-genome-view/src/LinearGenomeView/model.ts).

Stacks tracks under a horizontal axis of one or more genomic regions laid
end to end, which the user scrolls, zooms and searches.

## Example usage

A `LinearGenomeView` is what you hand-author under `defaultSession.views`, and
every setting goes directly on the view object. `assembly`/`loc` fill in
`displayedRegions`/`bpPerPx`/`offsetPx` for you:

```js
defaultSession: {
  name: 'My session',
  views: [
    {
      type: 'LinearGenomeView',
      translation: { frame: true },
      assembly: 'hg38',
      loc: 'chr1:1,000,000-1,100,000',
      tracks: ['genes', 'alignments'],
    },
  ],
}
```

`assembly`, `loc`, `tracks`, `tracklist`, `nav` and `highlight` need
on-attach resolution and are captured into the `launch` property below;
`translation`, `header` and `trackLabels` are plain
view props MST restores natively. Both are written the same way.
At runtime the same model is driven imperatively — every property and action
below is reachable on `viewState.session.views[0]`:

```js
const view = viewState.session.views[0]
await view.navToLocString('chr1:2,000,000-2,100,000')
view.showTrack('alignments')
view.zoomTo(view.bpPerPx * 2) // zoom out 2x
```

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-id">**id**</span><br><code>string</code> · default <code>createElementId()</code> | The identifier references to this node resolve through. A snapshot that leaves it out gets a generated one. |
| <span id="property-type">**type**</span><br><code>"LinearGenomeView"</code> | typed as string rather than the literal, but pass 'LinearGenomeView' |
| <span id="property-windowstartbp">**windowStartBp**</span><br><code>number</code> · default <code>0</code> | Left edge of the viewport in linearized bp (the concatenated `displayedRegions`, without padding). May be negative when scrolled past the left end. |
| <span id="property-windowwidthbp">**windowWidthBp**</span><br><code>number</code> · default <code>0</code> | Width of the viewport in bp; zero until a width has been measured. `bpPerPx` is `windowWidthBp / width`. |
| <span id="property-legacybpperpx">**legacyBpPerPx**</span><br><code>number</code> · default <code>0</code> | Migration only, and permanent: holds the `bpPerPx` of a snapshot written before the window was stored, until the first measure adopts it. |
| <span id="property-displayedregions">**displayedRegions**</span><br><code>Region[]</code> · default <code>[]</code> | currently displayed regions, can be a single chromosome, arbitrary subsections, or the entire set of chromosomes in the genome. The entire set is not advised if your assembly is very fragmented |
| <span id="property-tracks">**tracks**</span><br><code>TrackModelOf&lt;LinearDisplayModel&gt;[]</code> | array of currently displayed tracks state models instances |
| <span id="property-header">**header**</span><br><code><a href="../../config/lineargenomeviewheader">LinearGenomeViewHeaderConfig</a></code> · default <code>{}</code> | the bar above the tracks — location box, navigation buttons — and the overview strip below it, a [](/docs/config/lineargenomeviewheader) object: `{ show: false }` drops both, `{ overview: { show: false } }` the strip alone |
| <span id="property-zoomof">**zoomOf**</span><br><code>string &#124; undefined</code> | id of another LinearGenomeView in the session that this view is a close-up of: the source marks this view's extent, and this view draws a connector strip from that mark down to its own width |
| <span id="property-emptymessage">**emptyMessage**</span><br><code><a href="../../config/viewpart">ViewPartConfig</a></code> · default <code>{}</code> | the "No tracks active" placeholder, a [](/docs/config/viewpart) object: `{ show: false }` suits an embed that opens with no tracks on purpose |
| <span id="property-centerline">**centerLine**</span><br><code><a href="../lineargenomeviewstoredpart">LinearGenomeViewStoredPart</a></code> · default <code>{}</code> | the line down the middle of the view, drawn under `{ show: true }`. A config or a link can set it, and a session saved from the app leaves it out; its default is this browser's last choice. |
| <span id="property-cytobands">**cytobands**</span><br><code><a href="../lineargenomeviewstoredpart">LinearGenomeViewStoredPart</a></code> · default <code>{}</code> | the ideogram bands in the overview, left out under `{ show: false }`; the default is this browser's last choice. The `effectiveShowCytobands` getter is whether they draw, which also takes an assembly that has them. |
| <span id="property-tracklabels">**trackLabels**</span><br><code>"" &#124; "hidden" &#124; "offset" &#124; "overlapping"</code> · default <code>storedTrackLabels()</code> | how to display the track labels: "overlapping", "offset", "hidden", or "" for the LinearGenomeViewPlugin config default (see `effectiveTrackLabels` and https://jbrowse.org/jb2/docs/config/lineargenomeviewconfigschema/) |
| <span id="property-axis">**axis**</span><br><code><a href="../../config/lineargenomeviewaxis">LinearGenomeViewAxisConfig</a></code> · default <code>{}</code> | The ruler's guide, a [](/docs/config/lineargenomeviewaxis) object: `{ grid: false }` stops its ticks running down through the tracks. |
| <span id="property-translation">**translation**</span><br><code><a href="../lineargenomeviewtranslation">LinearGenomeViewTranslation</a></code> · default <code>{}</code> | how coding features show their translation: `{ frame: true }` colors CDS segments by reading frame |
| <span id="property-trackoutlines">**trackOutlines**</span><br><code><a href="../lineargenomeviewstoredpart">LinearGenomeViewStoredPart</a></code> · default <code>{}</code> | the border around each track, left out under `{ show: false }`; the default is this browser's last choice |
| <span id="property-scalebaronly">**scalebarOnly**</span><br><code>boolean</code> · default <code>false</code> | when true, only the header and coordinate scalebar are rendered |
| <span id="property-launch">**launch**</span><br><code>LaunchInput&lt;InitState&gt; &#124; undefined</code> | transient launch state (assembly, location, track recipes, highlights), applied and cleared by the afterAttach autorun. Not written by hand: author every setting directly on the view. |

<details class="inherited-members" data-pagefind-ignore>
<summary>2 inherited properties from one model</summary>

From [BaseViewModel](../baseviewmodel): <span id="property-displayname">[`displayName`](../baseviewmodel#property-displayname)</span>, <span id="property-minimized">[`minimized`](../baseviewmodel#property-minimized)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-tracklabelbands">**trackLabelBands**</span><br><code>ObservableMap&lt;string, number&gt;</code> | Height of each track's in-flow label band, measured by TrackContainer; absent (0) while the label is hidden, overlapping, or not yet measured. |
| <span id="volatile-tracklabelrights">**trackLabelRights**</span><br><code>ObservableMap&lt;string, number&gt;</code> | Right edge of each open track's label in view px, by trackId, as measured |
| <span id="volatile-scrollportexcess">**scrollPortExcess**</span><br><code>number &#124; undefined</code> | How much taller the view's box is than its scroll port, in px; undefined until measured, and for a nested view. |
| <span id="volatile-volatilewidth">**volatileWidth**</span><br><code>number &#124; undefined</code> |  |
| <span id="volatile-draggingtrackid">**draggingTrackId**</span><br><code>string &#124; undefined</code> |  |
| <span id="volatile-searchpicker">**searchPicker**</span><br><code>SearchHits &#124; undefined</code> | Set by a search whose hits name more than one place, until the user picks one or closes it. |
| <span id="volatile-lasttrackdragy">**lastTrackDragY**</span><br><code>number &#124; undefined</code> |  |
| <span id="volatile-volatileerror">**volatileError**</span><br><code>unknown</code> |  |
| <span id="volatile-coarsedynamicblocks">**coarseDynamicBlocks**</span><br><code>ContentBlock[]</code> |  |
| <span id="volatile-coarsetotalbp">**coarseTotalBp**</span><br><code>number</code> |  |
| <span id="volatile-coarsebpperpx">**coarseBpPerPx**</span><br><code>number</code> |  |
| <span id="volatile-coarseoffsetpx">**coarseOffsetPx**</span><br><code>number</code> | the scroll offset the coarse blocks were laid out at, in px at `coarseBpPerPx` |
| <span id="volatile-leftoffset">**leftOffset**</span><br><code>BpOffset &#124; undefined</code> |  |
| <span id="volatile-rightoffset">**rightOffset**</span><br><code>BpOffset &#124; undefined</code> |  |
| <span id="volatile-isscalebarrefnamemenuopen">**isScalebarRefNameMenuOpen**</span><br><code>boolean</code> |  |
| <span id="volatile-volatileguides">**volatileGuides**</span><br><code>VolatileGuide[]</code> | temporary vertical guides that can be set by displays (e.g., LD display hover) |

<details class="inherited-members" data-pagefind-ignore>
<summary>2 inherited volatiles from one model</summary>

From [BaseViewModel](../baseviewmodel): <span id="volatile-problems">[`problems`](../baseviewmodel#volatile-problems)</span>, <span id="volatile-bodymounted">[`bodyMounted`](../baseviewmodel#volatile-bodymounted)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-axisgrid">**axisGrid**</span><br><code>boolean</code> | `axis.grid`: whether the ruler's ticks run down through the tracks. |
| <span id="getter-showheader">**showHeader**</span><br><code>boolean</code> | `header.show` |
| <span id="getter-showheaderoverview">**showHeaderOverview**</span><br><code>boolean</code> | `header.overview.show`, which draws only while the header does |
| <span id="getter-showemptymessage">**showEmptyMessage**</span><br><code>boolean</code> | `emptyMessage.show` |
| <span id="getter-showcenterline">**showCenterLine**</span><br><code>boolean</code> | `centerLine.show` |
| <span id="getter-showcytobands">**showCytobands**</span><br><code>boolean</code> | `cytobands.show` |
| <span id="getter-showtrackoutlines">**showTrackOutlines**</span><br><code>boolean</code> | `trackOutlines.show` |
| <span id="getter-hideheader">**hideHeader**</span><br><code>boolean</code> | v4's name, which plugins read; use `showHeader` |
| <span id="getter-hideheaderoverview">**hideHeaderOverview**</span><br><code>boolean</code> | v4's name, which plugins read; use `showHeaderOverview` |
| <span id="getter-hidenotracksactive">**hideNoTracksActive**</span><br><code>boolean</code> | v4's name, which plugins read; use `showEmptyMessage` |
| <span id="getter-pendinglaunch">**pendingLaunch**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>LaunchInput&lt;InitState &amp; { unknown?: Record&lt;…&gt;; … }&gt; &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>LaunchInput&lt;InitState &amp; { unknown?: Record&lt;string, unknown&gt;; malformed?: Record&lt;string, unknown&gt;; legacyInit?: boolean; }&gt; &#124; undefined</code></pre></dialog></span> | the launch state that still has something to apply |
| <span id="getter-bpperpx">**bpPerPx**</span><br><code>number</code> | corresponds roughly to the zoom level, base-pairs per pixel. Zero before a width is measured. |
| <span id="getter-offsetpx">**offsetPx**</span><br><code>number</code> | corresponds roughly to the horizontal scroll of the LGV |
| <span id="getter-minimumblockwidth">**minimumBlockWidth**</span><br><code>number</code> | a displayed region narrower than this many pixels draws as an elided block |
| <span id="getter-scrollzoom">**scrollZoom**</span><br><code>boolean</code> | scroll-to-zoom is a global, personal preference resolved from the session; toggling it in any view applies everywhere |
| <span id="getter-pinnedtracks">**pinnedTracks**</span><br><code>TrackModelOf&lt;LinearDisplayModel&gt;[]</code> |  |
| <span id="getter-unpinnedtracks">**unpinnedTracks**</span><br><code>TrackModelOf&lt;LinearDisplayModel&gt;[]</code> |  |
| <span id="getter-effectivetracklabels">**effectiveTrackLabels**</span><br><code>"hidden" &#124; "offset" &#124; "overlapping"</code> | the effective track labels setting, resolving the stored `trackLabels` against the LinearGenomeViewPlugin config default |
| <span id="getter-width">**width**</span><br><code>number</code> |  |
| <span id="getter-trackwidthpx">**trackWidthPx**</span><br><code>number</code> | width minus track outline borders (1px each side when shown) |
| <span id="getter-assemblynames">**assemblyNames**</span><br><code>string[]</code> |  |
| <span id="getter-assemblydisplaynames">**assemblyDisplayNames**</span><br><code>string[]</code> |  |
| <span id="getter-highlights">**highlights**</span><br><code>HighlightType[]</code> | the session's highlights on this view's assemblies |
| <span id="getter-istoplevelview">**isTopLevelView**</span><br><code>boolean</code> | checking if lgv is a 'top-level' view is used for toggling pin track capability, sticky positioning |
| <span id="getter-stickyviewheaders">**stickyViewHeaders**</span><br><code>boolean</code> | only uses sticky view headers when it is a 'top-level' view and session allows it |
| <span id="getter-owntracks">**ownTracks**</span><br><code>TrackModelOf&lt;LinearDisplayModel&gt;[]</code> | The census entry for this view: the tracks it holds itself. |
| <span id="getter-rendersdisplays">**rendersDisplays**</span><br><code>boolean</code> | See `BaseViewModel.rendersDisplays`. |
| <span id="getter-scalebardisplayprefix">**scalebarDisplayPrefix**</span><br><code>string &#124; undefined</code> | Assembly name captioning the scalebar ahead of its refName labels, or undefined. A container view opts its sub-views in by exposing showAssemblyNameInSubviewScalebar. |
| <span id="getter-assembliesnotfound">**assembliesNotFound**</span><br><code>string &#124; undefined</code> |  |
| <span id="getter-assemblyerrors">**assemblyErrors**</span><br><code>string &#124; undefined</code> |  |
| <span id="getter-assembliesinitialized">**assembliesInitialized**</span><br><code>boolean</code> |  |
| <span id="getter-initassembly">**initAssembly**</span><br><code><a href="../assembly">Assembly</a> &#124; undefined</code> | the assembly named by a pending `init`, or undefined when no init is set |
| <span id="getter-launchassemblyname">**launchAssemblyName**</span><br><code>string &#124; undefined</code> | The assembly a pending launch is for: the one it names, else the one the view already shows. |
| <span id="getter-initialized">**initialized**</span><br><code>boolean</code> | False until the view has a measured width; a view that is not on screen gets no assumed width. |
| <span id="getter-hasdisplayedregions">**hasDisplayedRegions**</span><br><code>boolean</code> |  |
| <span id="getter-loadingassembly">**loadingAssembly**</span><br><code><a href="../assembly">Assembly</a> &#124; undefined</code> | The assembly whose load the spinner is waiting on: the one `init` names, else the first displayed assembly that hasn't finished loading. |
| <span id="getter-loading">**loading**</span><br><code>ViewLoading &#124; undefined</code> | The loading screen's text while `showLoading`, taken from the assembly being waited on; undefined otherwise. |
| <span id="getter-hassomethingtoshow">**hasSomethingToShow**</span><br><code>boolean</code> |  |
| <span id="getter-awaitinginitnavigation">**awaitingInitNavigation**</span><br><code>boolean</code> | init is set but its async navigation hasn't populated displayedRegions yet. Unlike dotplot's and synteny's `initPending`, false once there is something on screen. |
| <span id="getter-awaitinginittracks">**awaitingInitTracks**</span><br><code>boolean</code> | a launch still has tracks to open, so the view's empty track list is not yet the user's to fill |
| <span id="getter-showloading">**showLoading**</span><br><code>boolean</code> | Whether to show a loading indicator instead of the import form or view |
| <span id="getter-showimportform">**showImportForm**</span><br><code>boolean</code> | Whether to show the import form |
| <span id="getter-ready">**ready**</span><br><code>boolean</code> | Is there anything to draw yet? Gate anything reading block geometry on this rather than `initialized`, which is true before navigation. A failed load also ends loading, so read `error` to draw it. |
| <span id="getter-status">**status**</span><br><code>ViewStatus</code> | Like `ready`, but reports all four outcomes, for a host that draws its own chrome. Its `ready` is narrower than the getter above. |
| <span id="getter-scalebarheight">**scalebarHeight**</span><br><code>number</code> |  |
| <span id="getter-trackleadingchrome">**trackLeadingChrome**</span><br><code>number</code> | What TrackContainer puts *above* a track's rendering container: the gap over its Paper, and the Paper's own top border when outlines are on. |
| <span id="getter-tracktrailingchrome">**trackTrailingChrome**</span><br><code>number</code> | ...and what it puts below: the resize divider, plus the matching bottom border. |
| <span id="getter-trackchromeheight">**trackChromeHeight**</span><br><code>number</code> | A track's full cost beyond its display height. The track label is not counted: it is measured into `trackLabelBands`. |
| <span id="getter-zoomsource">**zoomSource**</span><br><code>(AbstractViewModel &amp; ZoomLinkable) &#124; undefined</code> | the session's LinearGenomeView this view is a close-up of, while it is shown at the same width |
| <span id="getter-headerheight">**headerHeight**</span><br><code>number</code> |  |
| <span id="getter-trackheights">**trackHeights**</span><br><code>number</code> |  |
| <span id="getter-trackheightswithchrome">**trackHeightsWithChrome**</span><br><code>number</code> |  |
| <span id="getter-height">**height**</span><br><code>number</code> |  |
| <span id="getter-resizabletrackheights">**resizableTrackHeights**</span><br><code>Map&lt;string, number&gt;</code> | The display height of each track a whole-stack resize moves, by track instance id: every shown track that is not minimized. |
| <span id="getter-trackyoffsets">**trackYOffsets**</span><br><code>Map&lt;string, number&gt;</code> | `getTrackYOffset` for every shown track, by trackId, from one walk |
| <span id="getter-totalbp">**totalBp**</span><br><code>number</code> |  |
| <span id="getter-fitbpperpx">**fitBpPerPx**</span><br><code>number</code> |  |
| <span id="getter-maxbpperpx">**maxBpPerPx**</span><br><code>number</code> | The zoom-out limit: the fit for this view's regions, unless a container holds it on a coarser shared scale. |
| <span id="getter-sharedfitbpperpx">**sharedFitBpPerPx**</span><br><code>number</code> | The zoom-out ceiling a containing comparative view holds this row to, or 0 for none. |
| <span id="getter-minbpperpx">**minBpPerPx**</span><br><code>number</code> |  |
| <span id="getter-error">**error**</span><br><code>unknown</code> |  |
| <span id="getter-maxoffset">**maxOffset**</span><br><code>number</code> |  |
| <span id="getter-minoffset">**minOffset**</span><br><code>number</code> |  |
| <span id="getter-displayedregionsorientation">**displayedRegionsOrientation**</span><br><code>RegionsOrientation</code> | Whether the displayed regions read left-to-right, right-to-left, or some of each. |
| <span id="getter-displayedregionstotalpx">**displayedRegionsTotalPx**</span><br><code>number</code> |  |
| <span id="getter-trackmap">**trackMap**</span><br><code>Map&lt;string, TrackModelOf&lt;LinearDisplayModel&gt;&gt;</code> |  |
| <span id="getter-showswholechromosome">**showsWholeChromosome**</span><br><code>boolean</code> |  |
| <span id="getter-canshowcytobands">**canShowCytobands**</span><br><code>boolean</code> | an ideogram only reads correctly against an entire chromosome that has bands; UCSC files give every other sequence one placeholder `gneg` row |
| <span id="getter-effectiveshowcytobands">**effectiveShowCytobands**</span><br><code>boolean</code> | the `showCytobands` setting gated by whether cytobands can be shown and by the header and its overview being on |
| <span id="getter-cytobandoffset">**cytobandOffset**</span><br><code>number</code> | the cytoband is displayed to the right of the chromosome name, and that offset is calculated manually with this method |
| <span id="getter-istrackselectoropen">**isTrackSelectorOpen**</span><br><code>boolean</code> |  |
| <span id="getter-overviewlayout">**overviewLayout**</span><br><code>ViewLayout</code> | geometry of the overview scalebar |
| <span id="getter-staticblocks">**staticBlocks**</span><br><code>BlockSet</code> | static blocks avoid re-rendering on a sideways scroll: old blocks are dropped and new ones made at the edges, and tracks may render their data per block |
| <span id="getter-dynamicblocks">**dynamicBlocks**</span><br><code>BlockSet</code> | dynamic blocks represent the exact coordinates of the currently visible genome regions on the screen |
| <span id="getter-overviewblocks">**overviewBlocks**</span><br><code>BaseBlock[]</code> | all overview scalebar blocks (content + elided), laid out on the overviewLayout |
| <span id="getter-overviewregionpxspan">**overviewRegionPxSpan**</span><br><code>PxSpan &#124; undefined</code> | leading/trailing pixel span of the visible regions projected onto the overviewLayout, elided regions included |
| <span id="getter-staticblockstranslatex">**staticBlocksTranslateX**</span><br><code>number</code> | The x shift that maps the **staticBlocks frame** (used by `gridlineTicks`, `scalebarLabels` and `paddingSpans`) onto the viewport: `translateX(view.staticBlocksTranslateX)` on one container. Subtract here in float64: genome pixel offsets such as `-view.offsetPx` are too large for CSS and misplace content. |
| <span id="getter-gridlineticks">**gridlineTicks**</span><br><code>{ x: number; major: boolean; }[]</code> | Gridline tick positions (x relative to the staticBlocks frame), derived from staticBlocks + bpPerPx |
| <span id="getter-scalebarlabels">**scalebarLabels**</span><br><code>{ x: number; label: string; key: string; }[]</code> | Scalebar coordinate labels (x in the staticBlocks frame + display text), aligned with `gridlineTicks`. A run that can hold too few labels to make a ruler goes unnumbered. |
| <span id="getter-scalebarrefnamelabels">**scalebarRefNameLabels**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ labels: ScalebarRefNameLabel[]; … }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ labels: ScalebarRefNameLabel[]; caption: string &#124; undefined; captionSpanPx: number; }</code></pre></dialog></span> | The bold refName labels drawn along the scalebar, as plain data: `{key, refName, displayedRegionIndex, lastDisplayedRegionIndex, sticky, transform, maxWidth, paddingLeft, text}`, one per run of same-refName regions plus a sticky one. Unlike `gridlineTicks`, `transform` is a screen x, already net of `offsetPx`. |
| <span id="getter-paddingspans">**paddingSpans**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>readonly { key: string; x: number; width: number; … }[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>readonly { key: string; x: number; width: number; kind: "boundary" &#124; "elided" &#124; "seam"; }[]</code></pre></dialog></span> | Every span along the row that is not track data, in the staticBlocks frame: `seam` (bar at a region's right edge), `elided` (too narrow to draw) and `boundary` (past the first or last region). |
| <span id="getter-totalwidthpx">**totalWidthPx**</span><br><code>number</code> | Integer-rounded sum of all visible block widths. Use view.width for SVG clip rects and this for paint canvas sizing. |
| <span id="getter-totalwidthpxwithoutborders">**totalWidthPxWithoutBorders**</span><br><code>number</code> | Like totalWidthPx but excluding inter-region boundary blocks |
| <span id="getter-visiblebp">**visibleBp**</span><br><code>number</code> |  |
| <span id="getter-hasvisiblecontent">**hasVisibleContent**</span><br><code>boolean</code> | Whether any part of a displayed region falls inside the viewport |
| <span id="getter-visibleregions">**visibleRegions**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ assemblyName: string; refName: string; start: number; … }[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ assemblyName: string; refName: string; start: number; end: number; }[]</code></pre></dialog></span> | What is on screen, as regions that address whole bases |
| <span id="getter-visibleblocks">**visibleBlocks**</span><br><code>VisibleBlock[]</code> | Returns the currently visible content blocks with screen pixel positions and displayedRegionIndex guaranteed |
| <span id="getter-contentrightedgepx">**contentRightEdgePx**</span><br><code>number</code> | Right edge (px, viewport-relative) of the on-screen content, clamped to the track. A scalar so a reader does not re-render on every pan frame, as one reading `visibleBlocks` would. |
| <span id="getter-bufferedvisibleregions">**bufferedVisibleRegions**</span><br><code>BufferedVisibleRegion[]</code> | visibleBlocks expanded by a half-screen buffer on each side, clamped to displayedRegion bounds, with integer-rounded coordinates |
| <span id="getter-visiblelocstrings">**visibleLocStrings**</span><br><code>string</code> | a single "combo-locstring" representing all the regions visible on the screen, each naming its assembly in a view of more than one: a location naming none is read on the view's first |
| <span id="getter-settleddynamicblocks">**settledDynamicBlocks**</span><br><code>ContentBlock[]</code> | The coarse blocks once the view has settled, the live ones before that, so that a throttled scan never runs over an empty set. |
| <span id="getter-locationsummary">**locationSummary**</span><br><code>string &#124; undefined</code> | The visible regions in a few words, or undefined for a view of one region, or of two assemblies, which it does not name. Updated every 500ms, as `coarseVisibleLocStrings` is: read off the live position it would say what the settled regions do not. |
| <span id="getter-coarsevisiblelocstrings">**coarseVisibleLocStrings**</span><br><code>string</code> | same as visibleLocStrings, but only updated every 500ms |
| <span id="getter-coarsetotalbpdisplaystr">**coarseTotalBpDisplayStr**</span><br><code>string</code> |  |
| <span id="getter-effectivetotalbp">**effectiveTotalBp**</span><br><code>number</code> | bp of sequence on screen, leaving out the blank margin past the ends of the regions. The stored window until the view initializes. |
| <span id="getter-effectivetotalbpdisplaystr">**effectiveTotalBpDisplayStr**</span><br><code>string</code> |  |
| <span id="getter-zoommarkers">**zoomMarkers**</span><br><code>readonly ZoomMarker[]</code> | where each close-up of this view (a view whose `zoomOf` is this id) sits in this view's pixels, at least a few pixels wide |
| <span id="getter-zoomconnector">**zoomConnector**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ top: {…}; bottom: { leftPx: number; … }; } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ top: { leftPx: number; rightPx: number; }; bottom: { leftPx: number; rightPx: number; }; } &#124; undefined</code></pre></dialog></span> | the trapezoid from this view's marker in its zoom source (top) to this view's full width (bottom), in view-content pixels, while the two views are the same width |
| <span id="getter-highlightchiplefts">**highlightChipLefts**</span><br><code>number[]</code> | x of each highlight's chip, by its index in `highlights`: the band's left edge, or past the first track's label where the two would meet |
| <span id="getter-centerlineinfo">**centerLineInfo**</span><br><code>PxToBpResult &#124; undefined</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>2 inherited getters from one model</summary>

From [BaseViewModel](../baseviewmodel): <span id="getter-effectivebodymounted">[`effectiveBodyMounted`](../baseviewmodel#getter-effectivebodymounted)</span>, <span id="getter-ownviews">[`ownViews`](../baseviewmodel#getter-ownviews)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-refnamemenuitems">**refNameMenuItems**</span><br><code>(refName: string) =&gt; MenuItem[]</code> | What a container view adds to the menu on a chromosome's name, through a subviewRefNameMenuItems of its own. |
| <span id="method-trackheight">**trackHeight**</span><br><code>(track: TrackModelOf&lt;LinearDisplayModel&gt;) =&gt; number</code> | rendered height of a single track, using a fixed height when minimized |
| <span id="method-tracklabelband">**trackLabelBand**</span><br><code>(track: TrackModelOf&lt;LinearDisplayModel&gt;) =&gt; number</code> | the measured in-flow label band above a track's rendering container, 0 until TrackContainer has measured one or when no label is in flow |
| <span id="method-gettrackyoffset">**getTrackYOffset**</span><br><code>(trackId: string) =&gt; number &#124; undefined</code> | Y offset in pixels from the top of the view where a track's rendering container starts, including measured label bands. Returns `undefined` if the track is not present. |
| <span id="method-tracksection">**trackSection**</span><br><code>(id: string) =&gt; TrackModelOf&lt;LinearDisplayModel&gt;[]</code> | the pinned or unpinned sibling list a track renders within; move up/down/top/bottom reorder inside this section |
| <span id="method-gettrack">**getTrack**</span><br><code>(id: string) =&gt; TrackModelOf&lt;LinearDisplayModel&gt; &#124; undefined</code> |  |
| <span id="method-getactivedisplayid">**getActiveDisplayId**</span><br><code>(trackId: string) =&gt; string &#124; undefined</code> | displayId of the active (shown) display for a track in this view |
| <span id="method-trackmodelid">**trackModelId**</span><br><code>(idOrTrackId: string) =&gt; string</code> | The shown track a move action means, given a track model `id` or a `trackId`. Returns the argument unchanged when nothing shown matches. |
| <span id="method-getselectedregions">**getSelectedRegions**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(leftOffset?: BpOffset, rightOffset?: BpOffset) =&gt; {…}[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(leftOffset?: BpOffset, rightOffset?: BpOffset) =&gt; { assemblyName: string; refName: string; start: number; end: number; }[]</code></pre></dialog></span> | Returns the regions the user selected with the rubberband |
| <span id="method-menuitems">**menuItems**</span><br><code>() =&gt; MenuItem[]</code> | return the view menu items |
| <span id="method-highlightssubmenuitems">**highlightsSubMenuItems**</span><br><code>() =&gt; MenuItem[]</code> | the view menu's Highlights submenu; extend this to add a row there |
| <span id="method-rubberbandlaunchmenuitems">**rubberBandLaunchMenuItems**</span><br><code>() =&gt; MenuItem[]</code> | what a plugin can start from the selected region. Extend this rather than `rubberBandMenuItems` so the entries collect under the "Launch" submenu. |
| <span id="method-exportsvg">**exportSvg**</span><br><code>(opts?: ExportSvgOptions) =&gt; Promise&lt;string&gt;</code> | renders the view to SVG markup, which it returns; saves it through FileSaver unless `save: false`. `viewWidth` or `pageWidth` lays the view out at that width for the export. One export runs at a time. |
| <span id="method-rubberbandmenuitems">**rubberBandMenuItems**</span><br><code>() =&gt; MenuItem[]</code> |  |
| <span id="method-bptopx">**bpToPx**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>({ assemblyName, refName, coord, displayedRegionIndex }) =&gt; {…}…</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>({ assemblyName, refName, coord, displayedRegionIndex }: { assemblyName?: string; refName: string; coord: number; displayedRegionIndex?: number; }) =&gt; { index: number; offsetPx: number; } &#124; undefined</code></pre></dialog></span> |  |
| <span id="method-gethighlightcoords">**getHighlightCoords**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(region: HighlightRegion) =&gt; { width: number; … } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(region: HighlightRegion) =&gt; { width: number; left: number; } &#124; undefined</code></pre></dialog></span> | Map a highlight region to its pixel position+width inside the tracks container, undefined where its genome is not shown. One naming no genome is placed by refName alone. |
| <span id="method-nongenomictrackbands">**nonGenomicTrackBands**</span><br><code>() =&gt; { top: number; height: number; }[]</code> | y ranges, from the top of the highlight bands, of tracks whose display sets `drawsGenomicCoordinates` to false; the bands skip them |
| <span id="method-getoverviewhighlightcoords">**getOverviewHighlightCoords**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(region: HighlightRegion) =&gt; { left: number; … } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(region: HighlightRegion) =&gt; { left: number; width: number; } &#124; undefined</code></pre></dialog></span> | like getHighlightCoords but laid out against the overview scalebar and shifted by the cytoband offset |
| <span id="method-centerat">**centerAt**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(coord, refName, displayedRegionIndex?) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(coord: number, refName: string, displayedRegionIndex?: number) =&gt; void</code></pre></dialog></span> | scrolls the view to center on the given bp. if that is not in any of the displayed regions, does nothing |
| <span id="method-pxtobp">**pxToBp**</span><br><code>(px: number) =&gt; PxToBpResult</code> |  |
| <span id="method-rubberbandclickmenuitems">**rubberbandClickMenuItems**</span><br><code>(clickOffset: BpOffset) =&gt; MenuItem[]</code> |  |
| <span id="method-highlightmenuitems">**highlightMenuItems**</span><br><code>(_highlight: HighlightType) =&gt; MenuItem[]</code> | a highlight chip's menu rows after Dismiss; extend this to add one |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-closesearchpicker">**closeSearchPicker**</span><br><code>() =&gt; void</code> | Dismiss the search picker without choosing a place. |
| <span id="action-setshowtrackoutlines">**setShowTrackOutlines**</span><br><code>(arg: boolean) =&gt; void</code> |  |
| <span id="action-setscrollzoom">**setScrollZoom**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-settranslationframe">**setTranslationFrame**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-settranslationaminoacids">**setTranslationAminoAcids**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-setshowcytobands">**setShowCytobands**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-settracklabelband">**setTrackLabelBand**</span><br><code>(trackId: string, band: number) =&gt; void</code> |  |
| <span id="action-settracklabelright">**setTrackLabelRight**</span><br><code>(trackId: string, right: number) =&gt; void</code> |  |
| <span id="action-setscrollportexcess">**setScrollPortExcess**</span><br><code>(px: number &#124; undefined) =&gt; void</code> |  |
| <span id="action-resizetracks">**resizeTracks**</span><br><code>(distance: number, from?: Map&lt;string, number&gt;) =&gt; number</code> | Grow or shrink every unminimized track by `distance` px in all, in proportion to its height above the display minimum. `from` is the heights to scale; a drag passes its starting heights. Returns how far the stack moved. |
| <span id="action-adoptwindow">**adoptWindow**</span><br><code>() =&gt; void</code> | Give a view that holds no window one from its measured width, as part of the undo step it is on: an undo back past the first measure would otherwise leave the view with no window. |
| <span id="action-setwidth">**setWidth**</span><br><code>(newWidth: number) =&gt; void</code> | A resize keeps the window in bp, so `bpPerPx` follows the new width. |
| <span id="action-seterror">**setError**</span><br><code>(error: unknown) =&gt; void</code> |  |
| <span id="action-setisscalebarrefnamemenuopen">**setIsScalebarRefNameMenuOpen**</span><br><code>(isOpen: boolean) =&gt; void</code> |  |
| <span id="action-setshowheader">**setShowHeader**</span><br><code>(show: boolean) =&gt; void</code> |  |
| <span id="action-setshowheaderoverview">**setShowHeaderOverview**</span><br><code>(show: boolean) =&gt; void</code> |  |
| <span id="action-setshowemptymessage">**setShowEmptyMessage**</span><br><code>(show: boolean) =&gt; void</code> |  |
| <span id="action-sethideheader">**setHideHeader**</span><br><code>(hide: boolean) =&gt; void</code> | v4's name, which plugins call; use `setShowHeader` |
| <span id="action-sethideheaderoverview">**setHideHeaderOverview**</span><br><code>(hide: boolean) =&gt; void</code> | v4's name, which plugins call; use `setShowHeaderOverview` |
| <span id="action-sethidenotracksactive">**setHideNoTracksActive**</span><br><code>(hide: boolean) =&gt; void</code> | v4's name, which plugins call; use `setShowEmptyMessage` |
| <span id="action-setscalebaronly">**setScalebarOnly**</span><br><code>(b: boolean) =&gt; void</code> |  |
| <span id="action-setaxisgrid">**setAxisGrid**</span><br><code>(grid: boolean) =&gt; void</code> |  |
| <span id="action-setvolatileguides">**setVolatileGuides**</span><br><code>(guides: VolatileGuide[]) =&gt; void</code> | set temporary vertical guides (e.g., for LD display hover) |
| <span id="action-scrollto">**scrollTo**</span><br><code>(offsetPx: number) =&gt; number</code> |  |
| <span id="action-scrolltobp">**scrollToBp**</span><br><code>(startBp: number) =&gt; number</code> | `scrollTo`'s bp-space twin: place the window's left edge at a linearized bp coordinate, clamped to the same scroll limits. |
| <span id="action-zoomto">**zoomTo**</span><br><code>(bpPerPx: number, offset?: number) =&gt; number</code> |  |
| <span id="action-setoffsets">**setOffsets**</span><br><code>(left?: BpOffset, right?: BpOffset) =&gt; void</code> | sets offsets of rubberband, used in the get sequence dialog can call view.getSelectedRegions(view.leftOffset,view.rightOffset) to compute the selected regions from the offsets |
| <span id="action-setsearchresults">**setSearchResults**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(searchResults, searchQuery, assemblyName, onPick?) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(searchResults: BaseResult[], searchQuery: string, assemblyName: string, onPick?: (result: BaseResult) =&gt; Promise&lt;unknown&gt;) =&gt; void</code></pre></dialog></span> | Raise the picker over search results that name more than one place. |
| <span id="action-search">**search**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(query: string, opts?: {…}) =&gt; Promise&lt;SearchHits&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(query: string, opts?: { signal?: AbortSignal; }) =&gt; Promise&lt;SearchHits&gt;</code></pre></dialog></span> | Search the view's assembly by name, for a host listing the hits itself. |
| <span id="action-showtrack">**showTrack**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackId, initialSnapshot?, …) =&gt; ShownTrack &#124; …</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackId: string, initialSnapshot?: {}, displayInitialSnapshot?: {}, inlineConf?: Record&lt;string, unknown&gt;) =&gt; ShownTrack &#124; undefined</code></pre></dialog></span> |  |
| <span id="action-hidetrack">**hideTrack**</span><br><code>(trackId: string) =&gt; boolean</code> |  |
| <span id="action-fittrackstowindow">**fitTracksToWindow**</span><br><code>() =&gt; void</code> | Resize every unminimized track so the view is exactly as tall as the scroll port it sits in. Does nothing until the view has measured one. |
| <span id="action-launchtrack">**launchTrack**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackId, options?, ...extra) =&gt; Promise&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackId: string, options?: LaunchTrackOptions, ...extra: never[]) =&gt; Promise&lt;ShownTrack &#124; undefined&gt;</code></pre></dialog></span> | showTrack for a track whose display state model may be lazily loaded: loads it, then shows |
| <span id="action-sethighlights">**setHighlights**</span><br><code>(highlights: readonly (string &#124; HighlightInput)[]) =&gt; void</code> | Replace the highlights `highlights` reads, each written as the launch spec's `highlight` writes one: a locstring, or an object whose `assemblyName` defaults to the view's. Throws on one that names no region, writing none. |
| <span id="action-showfiles">**showFiles**</span><br><code>(files: readonly File[]) =&gt; Promise&lt;string[]&gt;</code> | Show files from the user's disk as session tracks, one per data file with its index. Adds nothing when one file has no known type. Resolves the new tracks' ids. |
| <span id="action-movetrack">**moveTrack**</span><br><code>(moving: string, target: string) =&gt; void</code> | Move one shown track to another's position; each is a track model id or a trackId. |
| <span id="action-movetrackdown">**moveTrackDown**</span><br><code>(idOrTrackId: string) =&gt; void</code> |  |
| <span id="action-movetrackup">**moveTrackUp**</span><br><code>(idOrTrackId: string) =&gt; void</code> |  |
| <span id="action-movetracktotop">**moveTrackToTop**</span><br><code>(idOrTrackId: string) =&gt; void</code> |  |
| <span id="action-movetracktobottom">**moveTrackToBottom**</span><br><code>(idOrTrackId: string) =&gt; void</code> |  |
| <span id="action-toggletrack">**toggleTrack**</span><br><code>(trackId: string) =&gt; boolean</code> |  |
| <span id="action-launchtoggletrack">**launchToggleTrack**</span><br><code>(trackId: string) =&gt; Promise&lt;boolean&gt;</code> | toggleTrack with launchTrack's loading behavior |
| <span id="action-settracklabels">**setTrackLabels**</span><br><code>(setting: "hidden" &#124; "offset" &#124; "overlapping") =&gt; void</code> |  |
| <span id="action-setshowcenterline">**setShowCenterLine**</span><br><code>(b: boolean) =&gt; void</code> |  |
| <span id="action-activatetrackselector">**activateTrackSelector**</span><br><code>() =&gt; Widget</code> |  |
| <span id="action-toggletrackselector">**toggleTrackSelector**</span><br><code>() =&gt; Widget</code> |  |
| <span id="action-horizontalscroll">**horizontalScroll**</span><br><code>(distance: number) =&gt; number</code> |  |
| <span id="action-setdraggingtrackid">**setDraggingTrackId**</span><br><code>(idx?: string) =&gt; void</code> |  |
| <span id="action-ontrackdragover">**onTrackDragOver**</span><br><code>(targetId: string, currentY: number) =&gt; void</code> | called while dragging a track over the track at `targetId`; reorders once the cursor has moved far enough (see shouldSwapTracks) to avoid jitter when a short track is dragged over a tall one |
| <span id="action-setlaunch">**setLaunch**</span><br><code>(launch?: LaunchInput&lt;InitState&gt;) =&gt; void</code> |  |
| <span id="action-setcoarsedynamicblocks">**setCoarseDynamicBlocks**</span><br><code>(blocks: BlockSet, bpPerPx: number) =&gt; void</code> |  |
| <span id="action-settlecoarseblocks">**settleCoarseBlocks**</span><br><code>() =&gt; void</code> | Bring the coarse blocks to the current viewport. Call it from any placement that jumps; per-frame paths (drag, spring) must not. |
| <span id="action-slide">**slide**</span><br><code>(viewWidths: number) =&gt; void</code> | perform animated slide |
| <span id="action-zoom">**zoom**</span><br><code>(targetBpPerPx: number) =&gt; void</code> | perform animated zoom |
| <span id="action-cancelslideanimation">**cancelSlideAnimation**</span><br><code>() =&gt; void</code> | cancel an in-flight animated slide, leaving the view where it is |
| <span id="action-cancelzoomanimation">**cancelZoomAnimation**</span><br><code>() =&gt; void</code> | cancel an in-flight animated zoom without changing the zoom |
| <span id="action-moveto">**moveTo**</span><br><code>(start?: BpOffset, end?: BpOffset) =&gt; void</code> | offset is the base-pair-offset in the displayed region, index is the index of the displayed region in the linear genome view |
| <span id="action-setnewview">**setNewView**</span><br><code>(bpPerPx: number, offsetPx: number) =&gt; void</code> | Place the viewport by `bpPerPx` and `offsetPx`. Prefer `setWindow`, since pixels only mean something at the width they were measured at. |
| <span id="action-setwindow">**setWindow**</span><br><code>(windowWidthBp: number, windowStartBp: number) =&gt; void</code> | Place the viewport by the pair it is stored as, the window's width and left edge in bp. Use it to restore a captured viewport. |
| <span id="action-setwindowframe">**setWindowFrame**</span><br><code>(windowWidthBp: number, windowStartBp: number) =&gt; void</code> | `setWindow` without the settle, for a writer that runs per animation frame |
| <span id="action-setdisplayedregions">**setDisplayedRegions**</span><br><code>(regions: Region[]) =&gt; void</code> | Replace the displayed regions, and settle the coarse blocks, which are keyed by `displayedRegionIndex`. |
| <span id="action-clampzoomtoceiling">**clampZoomToCeiling**</span><br><code>() =&gt; void</code> | Re-assert `maxBpPerPx` over the current zoom after a container's shared ceiling falls. Requires an `initialized` view. |
| <span id="action-showallregions">**showAllRegions**</span><br><code>() =&gt; void</code> |  |
| <span id="action-fitallregions">**fitAllRegions**</span><br><code>() =&gt; void</code> | Fit the displayed regions to the width exactly, edge to edge, where `showAllRegions` leaves a margin. |
| <span id="action-horizontallyflip">**horizontallyFlip**</span><br><code>() =&gt; void</code> |  |
| <span id="action-showallregionsinassembly">**showAllRegionsInAssembly**</span><br><code>(assemblyName?: string) =&gt; void</code> | the assembly's whole genome: its assembled molecules where it knows them, else every region (`Assembly.wholeGenomeRegions`) |
| <span id="action-showeveryregioninassembly">**showEveryRegionInAssembly**</span><br><code>(assemblyName?: string) =&gt; void</code> | every region of the assembly, the alt and unplaced contigs the whole genome leaves out included |
| <span id="action-clearview">**clearView**</span><br><code>() =&gt; void</code> | this "clears the view" and makes the view return to the import form |
| <span id="action-navto">**navTo**</span><br><code>(query: NavLocation, grow?: number) =&gt; void</code> | Navigate to a location based on its refName and optionally start, end, and assemblyName. Will not try to change displayed regions, use `navToLocations` instead. Throws if the location is not entirely within a displayedRegion. |
| <span id="action-navtomultiple">**navToMultiple**</span><br><code>(locations: NavLocation[], grow?: number) =&gt; void</code> | Navigate to the range from the first location's left edge to the last one's right edge, without changing displayed regions (use navToLocations for that). Throws if navigation is unsuccessful. |
| <span id="action-showregions">**showRegions**</span><br><code>(regions: Region[], location?: NavLocation) =&gt; void</code> | Replace the region list and place the viewport in one step. With no location named it fits the regions edge to edge. |
| <span id="action-navtolocstring">**navToLocString**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(input, optAssemblyName?, grow?, opts?) =&gt; Promise&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(input: string, optAssemblyName?: string, grow?: number, opts?: { showHitTrack?: boolean; }) =&gt; Promise&lt;boolean&gt;</code></pre></dialog></span> | Navigate to the given locstring, will change displayed regions if needed, and wait for assemblies to be initialized |
| <span id="action-navtolocations">**navToLocations**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(regions, assemblyName?, grow?) =&gt; Promise&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(regions: ParsedLocString[], assemblyName?: string, grow?: number) =&gt; Promise&lt;boolean&gt;</code></pre></dialog></span> | Similar to `navToLocString`, but accepts a list of parsed location objects instead of a locstring. Will try to perform `setDisplayedRegions` if changing regions |
| <span id="action-navtolocation">**navToLocation**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(parsedLocString, assemblyName?, grow?) =&gt; Promise&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(parsedLocString: ParsedLocString, assemblyName?: string, grow?: number) =&gt; Promise&lt;boolean&gt;</code></pre></dialog></span> | Similar to `navToLocString`, but accepts a parsed location object instead of a locstring. Will try to perform `setDisplayedRegions` if changing regions |
| <span id="action-highlightcurrentregion">**highlightCurrentRegion**</span><br><code>() =&gt; void</code> | adds the region in view to the session's highlights |
| <span id="action-navtohighlight">**navToHighlight**</span><br><code>(highlight: HighlightType) =&gt; Promise&lt;boolean&gt;</code> | navigates to a highlight, zoomed out a little for context |
| <span id="action-navigatenewesthighlight">**navigateNewestHighlight**</span><br><code>() =&gt; Promise&lt;void&gt;</code> | navigates to the most recently added highlight on this view's assemblies |
| <span id="action-editdisplayedregions">**editDisplayedRegions**</span><br><code>(edit: RegionEdit) =&gt; void</code> | a region edit from the ruler's menu as one action, which a synteny stack's follow reads as the reader's gesture on this row |
| <span id="action-flyto">**flyTo**</span><br><code>(centerBp: number, windowWidthBp: number) =&gt; void</code> | Animate to a window along the Van Wijk arc; the final state is the one `setWindow` would produce. The flight stops when anything else moves the view. |
| <span id="action-flytocenter">**flyToCenter**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(coord, refName, displayedRegionIndex?) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(coord: number, refName: string, displayedRegionIndex?: number) =&gt; void</code></pre></dialog></span> | `centerAt`'s animated twin, at the zoom the view is already on |
| <span id="action-flytofit">**flyToFit**</span><br><code>(centerBp: number, fitWidthBp: number) =&gt; void</code> | A flight to a linear bp centre at the current or in-flight destination zoom, widened where that is narrower than `fitWidthBp` |

<details class="inherited-members" data-pagefind-ignore>
<summary>4 inherited actions from one model</summary>

From [BaseViewModel](../baseviewmodel): <span id="action-addproblem">[`addProblem`](../baseviewmodel#action-addproblem)</span>, <span id="action-setdisplayname">[`setDisplayName`](../baseviewmodel#action-setdisplayname)</span>, <span id="action-setbodymounted">[`setBodyMounted`](../baseviewmodel#action-setbodymounted)</span>, <span id="action-setminimized">[`setMinimized`](../baseviewmodel#action-setminimized)</span>

</details>
