---
id: breakpointsplitview
title: BreakpointSplitView
description: "Stacks linear genome views of the regions on each side of a structural-variant breakpoint, and draws the reads and variant calls that join them across the panels."
sidebar_label: View -> BreakpointSplitView
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `breakpoint-split-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/breakpoint-split-view/src/BreakpointSplitView/model.ts).

Stacks linear genome views of the regions on each side of a
structural-variant breakpoint, and draws the reads and variant calls that
join them across the panels.

## Example usage

Hand-authored under `defaultSession.views`, with every setting written
directly on the view object. `views` is one entry per stacked panel, each
declaring the `assembly`, a `loc`, and the `tracks` to show. The two panels
flank a structural-variant breakpoint:

```js
{
  type: 'BreakpointSplitView',
  views: [
    { assembly: 'hg38', loc: 'chr1:1,000,000-1,100,000', tracks: ['alignments'] },
    { assembly: 'hg38', loc: 'chr5:2,000,000-2,100,000', tracks: ['alignments'] },
  ],
}
```

Each `tracks` entry can also be a `{ trackId, displaySnapshot }` object to
set per-panel display options (e.g. a shorter alignments height).

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-type">**type**</span><br><code>"BreakpointSplitView"</code> | Always `"BreakpointSplitView"`, the name a snapshot selects this model by. |
| <span id="property-linkviews">**linkViews**</span><br><code>boolean</code> · default <code>false</code> | sync scroll and zoom across the panels, so panning one pans them all |
| <span id="property-interactiveoverlay">**interactiveOverlay**</span><br><code>boolean</code> · default <code>true</code> | let the connection and junction curves drawn between the panels respond to hover and click; off, they are a static overlay |
| <span id="property-showheader">**showHeader**</span><br><code>boolean</code> · default <code>true</code> | show the view's own header bar, above the panels' own |
| <span id="property-views">**views**</span><br><code><a href="../lineargenomeview">LinearGenomeView</a>[]</code> |  |
| <span id="property-launch">**launch**</span><br><code>LaunchInput&lt;BreakpointSplitViewCommands&gt; &#124; undefined</code> | transient launch state: the declarative panels written on the view object as `views`, which need a measured width before they can be built rows. `preProcessSnapshot` moves them here off the snapshot, the afterAttach autorun applies them and clears this, so a saved session never retains it. Not written by hand: author every setting directly on the view. |

<details class="inherited-members" data-pagefind-ignore>
<summary>3 inherited properties from one model</summary>

From [BaseViewModel](../baseviewmodel): <span id="property-id">[`id`](../baseviewmodel#property-id)</span>, <span id="property-displayname">[`displayName`](../baseviewmodel#property-displayname)</span>, <span id="property-minimized">[`minimized`](../baseviewmodel#property-minimized)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-width">**width**</span><br><code>number &#124; undefined</code> | undefined until `ViewContainer` measures the view; an autorun passes it to every panel, including panels opened after the measure |
| <span id="volatile-matchedtrackfeatures">**matchedTrackFeatures**</span><br><code>Record&lt;string, Feature[][]&gt;</code> | each variant track's overlay records, keyed by trackId, one array per panel |
| <span id="volatile-overlayloadedkey">**overlayLoadedKey**</span><br><code>OverlayFetchKey &#124; undefined</code> | `overlayFetchKey` as it stood when `matchedTrackFeatures` was committed; dropped by `reload` |
| <span id="volatile-overlayerror">**overlayError**</span><br><code>unknown</code> | the overlay fetch's failure, cleared when the next run starts |
| <span id="volatile-reloadcounter">**reloadCounter**</span><br><code>number</code> | The pure "go again" signal the shared fetch skeleton reads above every gate, bumped by `reload()`: after a failure every other input of the overlay fetch is unchanged, so nothing else can rewake it. The Retry on the failure notification is what spends it. |
| <span id="volatile-fetchstatus">**fetchStatus**</span><br><code>StatusChannel</code> | What the overlay-feature fetch is doing, for the corner chip. A `StatusChannel` rather than the `statusMessage`/`statusProgress`/ `setStatusMessage` trio a display declares: this is a view with one operation to narrate, and the trio is a status vocabulary it has no other use for. |
| <span id="volatile-hoveredoverlay">**hoveredOverlay**</span><br><code>OverlayHover &#124; undefined</code> | Which overlay curve the pointer is on, and the reason it lives here rather than in each overlay's React state: a hover the viewport can invalidate needs one place to be cleared from, and `overlayTransformKey` and the `afterAttach` reaction clear it here. |

<details class="inherited-members" data-pagefind-ignore>
<summary>2 inherited volatiles from one model</summary>

From [BaseViewModel](../baseviewmodel): <span id="volatile-problems">[`problems`](../baseviewmodel#volatile-problems)</span>, <span id="volatile-bodymounted">[`bodyMounted`](../baseviewmodel#volatile-bodymounted)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-ownviews">**ownViews**</span><br><code><a href="../lineargenomeview">LinearGenomeView</a>[]</code> | The census entry for this view: its panels are separate views, and it holds no tracks outside them. |
| <span id="getter-scrollzoom">**scrollZoom**</span><br><code>boolean</code> | scroll-to-zoom is a global, personal preference resolved from the session; toggling it in any view applies everywhere |
| <span id="getter-pendinglaunch">**pendingLaunch**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>LaunchInput&lt;BreakpointSplitViewCommands &amp; {…}&gt; &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>LaunchInput&lt;BreakpointSplitViewCommands &amp; { unknown?: Record&lt;string, unknown&gt;; malformed?: Record&lt;string, unknown&gt;; legacyInit?: boolean; }&gt; &#124; undefined</code></pre></dialog></span> | the launch state that still has something to apply — the gate the loading and import-form paths below read. |
| <span id="getter-hassomethingtoshow">**hasSomethingToShow**</span><br><code>boolean</code> |  |
| <span id="getter-initialized">**initialized**</span><br><code>boolean</code> | True on the import form too: with no panels and none pending there is nothing left to initialize, and `AppReadyMarker` reads a false here as the app still loading — which held `data-app-phase` at `loading` for as long as an empty split view stayed open. |
| <span id="getter-effectivetracklabels">**effectiveTrackLabels**</span><br><code>"hidden" &#124; "offset" &#124; "overlapping"</code> | the track label mode the panels share, which the export dialog opens on; `offset` when they differ |
| <span id="getter-error">**error**</span><br><code>unknown</code> | Resolved, like LGV's and linear-comparative's: it folds in the sub-views, and `initialized` waits on their assemblies. Without them a failed assembly leaves `initialized` false forever with nothing to report, and an SVG export waiting on it hangs behind the dialog's spinner instead of raising the error (see `awaitViewInitialized`). |
| <span id="getter-showloading">**showLoading**</span><br><code>boolean</code> | Spinner instead of content, i.e. sub-views exist but haven't loaded their assemblies yet. Named to match LGV/dotplot/synteny/circular, since ViewContainer reads this name to publish `data-view-phase`. |
| <span id="getter-loadingassembly">**loadingAssembly**</span><br><code><a href="../assembly">Assembly</a> &#124; undefined</code> | The assembly whose load the spinner is waiting on. Delegated to the first sub-view that hasn't initialized, since each LGV already resolves this for itself; before the sub-views exist, `init` is what names them. |
| <span id="getter-loading">**loading**</span><br><code>ViewLoading &#124; undefined</code> | The loading screen's text while `showLoading`, taken from the assembly being waited on; undefined otherwise. |
| <span id="getter-showimportform">**showImportForm**</span><br><code>boolean</code> | A failed assembly counts: the views it left behind never initialize, so there is nothing to show and no second attempt coming in this session. The form — which reports `error` in its banner — is then the only way forward, matching LGV/synteny/dotplot/circular rather than spinning on a `showLoading` that can never resolve. |
| <span id="getter-assemblies">**assemblies**</span><br><code>(<a href="../assembly">Assembly</a> &#124; undefined)[]</code> | One assembly per row, index-aligned with `views`.<br><br>Per row and not one for the view, because the rows are independently assembly-picked (the import form has an assembly selector per row, and `init` holds one per entry). Resolving every row's refNames through row 0's assembly is right only while they all name the same one: on a genuinely cross-assembly view the strict resolver returns `undefined` for every contig belonging to any other row, so the overlay would draw no connectors at all.<br><br>A row whose assembly has not loaded is `undefined` rather than a hole, so a level index stays a level index; its features drop, as they do for any unresolvable refName. |
| <span id="getter-matchedtracks">**matchedTracks**</span><br><code>OverlayTrack[]</code> | The tracks open in every row, in the first row's order |
| <span id="getter-overlaytracks">**overlayTracks**</span><br><code>OverlayTrack[]</code> | The matched tracks the overlay draws for — alignments and variants. |
| <span id="getter-fetchedtracks">**fetchedTracks**</span><br><code>OverlayTrack[]</code> | The overlay tracks the overlay fetch asks for: the variant tracks. An alignments track's reads come from the track's display instead. |
| <span id="getter-fetchinert">**fetchInert**</span><br><code>boolean</code> | Same name and same meaning as `FetchMixin.fetchInert`, on a view rather than a display: with no variant track matched across the rows there is nothing for the overlay fetch to ask for, so `prepare` declines instead of running an empty fetch and commit on every pan. |
| <span id="getter-overlayfetchtracks">**overlayFetchTracks**</span><br><code>OverlayTrack[]</code> | The variant tracks the overlay fetch asks for now: a track whose banner has replaced its features is left out, which also drops any features left from before it went over its limit. |
| <span id="getter-overlayfetchinputs">**overlayFetchInputs**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ tracks: OverlayTrack[]; regionsPerView: ContentBlock[][]; … }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ tracks: OverlayTrack[]; regionsPerView: ContentBlock[][]; filters: SerializedFilterChain[][]; }</code></pre></dialog></span> | What the overlay fetch asks for now. The blocks are read only when a track remains, so with every track over its limit a pan does not spin the fetch. |
| <span id="getter-overlayfetchkey">**overlayFetchKey**</span><br><code>OverlayFetchKey</code> | `overlayFetchInputs` as plain data, compared structurally against `overlayLoadedKey` |
| <span id="getter-overlaysvgready">**overlaySvgReady**</span><br><code>boolean</code> | The overlay has nothing more to load: no track to fetch for, the fetch failed, or `matchedTrackFeatures` was committed for the current inputs. What an export awaits before drawing the overlay. |
| <span id="getter-overlaytransformkey">**overlayTransformKey**</span><br><code>string</code> | Every number that moves the overlay under a stationary cursor, in one value — what `installClearHoverOnSurfaceMove` watches.<br><br>Per row, `offsetPx` and `bpPerPx`, which covers a pan or a zoom from any entry point: the wheel, the header buttons, a locstring search, or a `linkViews` echo of the row next to it. Per matched track and per row, where the track sits and the body's `scrollTop` and `height`, since a pileup scrolls and a track above it resizes under a pointer that never moved, plus `regionTooLarge`, whose flip swaps the body for the banner and back.<br><br>Scoped to what places the overlay tracks: a track below them growing moves nothing the overlay draws on, and clearing the hover for it would read as a flicker. |
| <span id="getter-variantjunctionsbytrack">**variantJunctionsByTrack**</span><br><code>Map&lt;string, Feature[][]&gt;</code> | Each fetched variant track's records paired into junctions, keyed by trackId. A function of the fetched features alone, kept apart from `overlayMatches` so a track resize re-runs only the layout half. |
| <span id="getter-readchainsbytrack">**readChainsByTrack**</span><br><code>Map&lt;string, ReadChain[]&gt;</code> | Each alignments track's split reads and discordant pairs, read off the displays in every row and resolved into connections, keyed by trackId. Reads no row, so a resize or a scroll leaves it alone. |
| <span id="getter-overlaymatches">**overlayMatches**</span><br><code>Map&lt;string, OverlayMatch&gt;</code> | Every overlay track's connections with their layout rects, keyed by trackId. Cached, so scrolling within loaded data does not look a row up again. |
| <span id="getter-drawnconnectionsbytrack">**drawnConnectionsByTrack**</span><br><code>Map&lt;string, DrawnConnection[]&gt;</code> | The alignment connectors the overlay draws, classified, keyed by trackId: what the overlay paints and the connection key lists. |

<details class="inherited-members" data-pagefind-ignore>
<summary>3 inherited getters from one model</summary>

From [BaseViewModel](../baseviewmodel): <span id="getter-rendersdisplays">[`rendersDisplays`](../baseviewmodel#getter-rendersdisplays)</span>, <span id="getter-effectivebodymounted">[`effectiveBodyMounted`](../baseviewmodel#getter-effectivebodymounted)</span>, <span id="getter-owntracks">[`ownTracks`](../baseviewmodel#getter-owntracks)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-exportsvg">**exportSvg**</span><br><code>(opts?: ExportSvgOptions) =&gt; Promise&lt;string&gt;</code> | renders the view to SVG markup, which it returns; saves it through FileSaver unless `save: false`. A `pageWidth` lays every row out to fill a figure that wide, and puts the on-screen width back after. One export runs at a time. |
| <span id="method-getmatchedtracks">**getMatchedTracks**</span><br><code>(trackConfigId: string) =&gt; OverlayTrack[]</code> | Get tracks with a given trackId across multiple views. Callers that index the result by view level (getTrackOverlayData, getMatchedFeaturesInLayout) rely on it staying aligned with `views` — which holds only because overlays are driven by `overlayMatches`, whose trackIds come from `matchedTracks` (the intersect across all views), so the track is present in every view and `filter` drops nothing. Don't level-index the result for an arbitrary trackId. |
| <span id="method-connectorrows">**connectorRows**</span><br><code>(trackId: string) =&gt; ConnectorRow[]</code> | Per row, whether the track is minimized and whether the track's pileup draws a junction's connector, so the overlay leaves it out. Reads no scroll or zoom. |
| <span id="method-readsources">**readSources**</span><br><code>(trackId: string) =&gt; (ReadSource &#124; undefined)[]</code> | The reads each row's alignments display lays out, one entry per row. |
| <span id="method-connectionstylerin">**connectionStylerIn**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackId, theme) =&gt; ({ connection: {…}, }: DrawnConnection) =&gt;…</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackId: string, theme: JBrowsePalette) =&gt; ({ connection: { e1, e2, isSplit, hiddenSegmentsBetween }, }: DrawnConnection) =&gt; ConnectionStyle</code></pre></dialog></span> | Each drawn connection's color and key label in `theme`, and how its ends relate, as the alignments display in the row of its first end paints it, so a curve between panels agrees with the arcs and connectors inside them: one through regions not shown greys as the display's does (`throughHiddenStyle`). |
| <span id="method-gettrackoverlaydata">**getTrackOverlayData**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackId, yOffsetsOverride?) =&gt; {…}</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackId: string, yOffsetsOverride?: (number &#124; undefined)[]) =&gt; { tracks: OverlayTrack[]; levels: OverlayLevel[]; layouts: ViewLayout[]; getX: (level: number, refName: string, coord: number) =&gt; { x: number; reversed: boolean; } &#124; undefined; getY: (level: number, layout: LayoutRecord, at?: number) =&gt; number; }</code></pre></dialog></span> | Per-render precompute for an overlay track. Resolves an OverlayLevel of geometry per view level, then returns getX/getY closures for converting feature layout records to SVG coordinates.<br><br>`yOffsetsOverride` — SVG export: fixed track tops. Each track keeps its scroll, which the exported bodies draw at too. Live rendering stacks each view's `height` and reads its `getTrackYOffset`, which the LGV keeps equal to the pixels (its label bands are measured into the model), so the overlay re-renders from MobX alone rather than polling the DOM. |
| <span id="method-getmatchedfeaturesinlayout">**getMatchedFeaturesInLayout**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackConfigId: string, features: Feature[][]) =&gt; {…}[][]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackConfigId: string, features: Feature[][]) =&gt; { feature: Feature; layout: LayoutRecord; level: number; }[][]</code></pre></dialog></span> |  |
| <span id="method-menuitems">**menuItems**</span><br><code>() =&gt; MenuItem[]</code> |  |
| <span id="method-rubberbandmenuitems">**rubberBandMenuItems**</span><br><code>() =&gt; MenuItem[]</code> |  |
| <span id="method-rubberbandclickmenuitemsatpx">**rubberbandClickMenuItemsAtPx**</span><br><code>(px: number) =&gt; MenuItem[]</code> | What a bare click on the shared rubberband strip offers: one row per panel, each holding that panel's own click menu at the base it paints under `px`. A pixel rather than an offset, since each panel maps it through that panel's `pxToBp`. |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setwidth">**setWidth**</span><br><code>(newWidth: number) =&gt; void</code> |  |
| <span id="action-sethoveredoverlay">**setHoveredOverlay**</span><br><code>(arg: OverlayHover &#124; undefined) =&gt; void</code> | `undefined` when the pointer leaves a curve, and when the picture moves out from under it — see `overlayTransformKey`. |
| <span id="action-setinteractiveoverlay">**setInteractiveOverlay**</span><br><code>(arg: boolean) =&gt; void</code> |  |
| <span id="action-setlinkviews">**setLinkViews**</span><br><code>(arg: boolean) =&gt; void</code> |  |
| <span id="action-setscrollzoom">**setScrollZoom**</span><br><code>(arg: boolean) =&gt; void</code> |  |
| <span id="action-setshowheader">**setShowHeader**</span><br><code>(arg: boolean) =&gt; void</code> |  |
| <span id="action-setmatchedtrackfeatures">**setMatchedTrackFeatures**</span><br><code>(obj: Record&lt;string, Feature[][]&gt;) =&gt; void</code> |  |
| <span id="action-commitoverlayfeatures">**commitOverlayFeatures**</span><br><code>(obj: Record&lt;string, Feature[][]&gt;, key: OverlayFetchKey) =&gt; void</code> | the overlay fetch's commit: the features and the key they were fetched for, in one transaction |
| <span id="action-setoverlayerror">**setOverlayError**</span><br><code>(error: unknown) =&gt; void</code> |  |
| <span id="action-reload">**reload**</span><br><code>() =&gt; void</code> | Re-run the overlay-feature fetch with no input change — what the Retry on its failure notification calls. Drops the loaded key, so an export started after it waits for the refetch. |
| <span id="action-reversevieworder">**reverseViewOrder**</span><br><code>() =&gt; void</code> |  |
| <span id="action-squareview">**squareView**</span><br><code>() =&gt; void</code> |  |
| <span id="action-setlaunch">**setLaunch**</span><br><code>(launch?: LaunchInput&lt;BreakpointSplitViewCommands&gt;) =&gt; void</code> |  |
| <span id="action-setviews">**setViews**</span><br><code>(viewInits: LinearGenomeViewPanelInit[]) =&gt; void</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>4 inherited actions from one model</summary>

From [BaseViewModel](../baseviewmodel): <span id="action-addproblem">[`addProblem`](../baseviewmodel#action-addproblem)</span>, <span id="action-setdisplayname">[`setDisplayName`](../baseviewmodel#action-setdisplayname)</span>, <span id="action-setbodymounted">[`setBodyMounted`](../baseviewmodel#action-setbodymounted)</span>, <span id="action-setminimized">[`setMinimized`](../baseviewmodel#action-setminimized)</span>

</details>
