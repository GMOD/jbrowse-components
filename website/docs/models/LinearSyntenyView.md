---
id: linearsyntenyview
title: LinearSyntenyView
description: "Stacks a linear genome view per genome, and draws the synteny tracks between adjacent rows as ribbons joining the aligned regions."
sidebar_label: View -> LinearSyntenyView
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/LinearSyntenyView/model.ts).

Stacks a linear genome view per genome, and draws the synteny tracks
between adjacent rows as ribbons joining the aligned regions.

## Example usage

Hand-authored under `defaultSession.views`, with every setting written
directly on the view object. `views` declares the member assemblies (stacked
as linear views) and `tracks` the synteny feature track connecting them with
a ribbon:

```js
{
  type: 'LinearSyntenyView',
  views: [{ assembly: 'hg38' }, { assembly: 'mm10' }],
  tracks: ['hg38_vs_mm10.paf'],
  mark: { interpolate: 'bump' },
  encoding: { color: 'query' },
}
```

The launch keys are `views`, `tracks`, `levelHeights`, `autoDiagonalize`,
`coord` and `collapseEmptyRows`; everything else is a property below and
needs no list to join.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-id">**id**</span><br><code>string</code> · default <code>createElementId()</code> | The identifier references to this node resolve through. A snapshot that leaves it out gets a generated one. |
| <span id="property-type">**type**</span><br><code>"LinearSyntenyView"</code> | Always `"LinearSyntenyView"`, the name a snapshot selects this model by. |
| <span id="property-indels">**indels**</span><br><code><a href="../../config/syntenyindels">SyntenyIndelsConfig</a></code> · default <code>{}</code> | The insertions and deletions inside each alignment, a [](/docs/config/syntenyindels) part: `{ show: false }` draws each alignment as one block. Each indel is a gap unless `{ encoding: { opacity: 1 } }` paints it in its operation's color. |
| <span id="property-mark">**mark**</span><br><code><a href="../../config/syntenymark">SyntenyMarkConfig</a></code> · default <code>{}</code> | How every band's ribbons draw, a [](/docs/config/syntenymark) object: `{ interpolate: 'bump' }` curves their sides. |
| <span id="property-axis">**axis**</span><br><code><a href="../../config/linearsyntenyaxis">LinearSyntenyAxisConfig</a></code> · default <code>{}</code> | Each row's ruler guide, a [](/docs/config/linearsyntenyaxis) object: `{ grid: true }` continues the query row's scalebar ticks down through every band, each joined to the coordinate the alignment pairs it with. |
| <span id="property-offscreen">**offscreen**</span><br><code><a href="../../config/syntenyoffscreen">SyntenyOffscreenConfig</a></code> · default <code>{}</code> | The marks along both edges of each band for the alignments the view cannot draw a ribbon for, a [](/docs/config/syntenyoffscreen) part: `{ show: false }` removes them and the second query per pair of rows they cost. |
| <span id="property-overdrawpx">**overdrawPx**</span><br><code>number</code> · default <code>1000</code> | pixels beyond the visible viewport edge that synteny lines are still drawn. Effective up to the pan buffer (`syntenyPanBufferPx`: 2000px, or half the viewport when that is wider) — the worker emits CIGAR detail and location markers only that far, so a larger value draws ribbons whose detail stops partway along them. |
| <span id="property-launch">**launch**</span><br><code>LaunchInput&lt;LinearSyntenyViewCommands&gt; &#124; undefined</code> | Transient launch state: the settings written on the view object that need resolving before they can be view state — the genome rows to open, the synteny tracks for each band, the shared scale. The afterAttach autorun applies and clears it. Not written by hand: author every setting directly on the view. |
| <span id="property-navigation">**navigation**</span><br><code><a href="../../config/syntenynavigation">SyntenyNavigationConfig</a></code> · default <code>{}</code> | How a move on one row applies to the others, a [](/docs/config/syntenynavigation) object: `{ follow: true }` has the rows follow the `anchor` row through the alignment. |
| <span id="property-coord">**coord**</span><br><code><a href="../../config/syntenycoord">SyntenyCoordConfig</a></code> · default <code>{}</code> | The coordinate system, a [](/docs/config/syntenycoord) object: `{ ratio: 1 }` holds every genome row on one bp/px, the coarsest row's fit, so the rows compare by drawn length instead of each filling its pane. It moves the rows' zoom-out limit (`sharedFit`), so it holds across later zooms. |
| <span id="property-diagonalizeanchorrow">**diagonalizeAnchorRow**</span><br><code>number</code> · default <code>0</code> | Which genome row "Re-order chromosomes" keeps as it is: the rows below it are ordered against the row above them, and the rows above it against the row below. It matters wherever the top row is not the one whose order means something: `linkage_groups/alg_stack` stacks six genomes whose linkage groups are the jellyfish row's chromosomes, and anchored on the top row every row below is ordered off a comb jelly instead. |
| <span id="property-levels">**levels**</span><br><code><a href="../linearsyntenyviewhelper">LinearSyntenyViewHelper</a>[]</code> | One synteny band per adjacent pair of `views`, each holding one track list. The track-selector and add-track widgets address a band through `trackContainerFor`. |
| <span id="property-views">**views**</span><br><code><a href="../lineargenomeview">LinearGenomeView</a>[]</code> | N genome rows, with N-1 synteny `levels` between adjacent pairs (see reconcileLevels). |

<details class="inherited-members" data-pagefind-ignore>
<summary>9 inherited properties from 6 models</summary>

From [SyntenyFadeMixin](../syntenyfademixin): <span id="property-render">[`render`](../syntenyfademixin#property-render)</span>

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
| <span id="volatile-width">**width**</span><br><code>number &#124; undefined</code> |  |
| <span id="volatile-volatileerror">**volatileError**</span><br><code>unknown</code> | View-level failure, e.g. a launch that couldn't be applied. Volatile so a reload retries from a clean slate. |
| <span id="volatile-followreport">**followReport**</span><br><code>FollowReport</code> | What the follow's last settled pass reports, for the header's follow button: rows holding because nothing aligns under the anchor, a row placed proportionally rather than by a CIGAR walk, a level with no synteny track, a multi-contig answer refused as mostly filler. |

<details class="inherited-members" data-pagefind-ignore>
<summary>11 inherited volatiles from 6 models</summary>

From [SyntenyFadeMixin](../syntenyfademixin): <span id="volatile-fadethinlatch">[`fadeThinLatch`](../syntenyfademixin#volatile-fadethinlatch)</span>

From [SyntenyViewMixin](../syntenyviewmixin): <span id="volatile-colorlegenddismissedfor">[`colorLegendDismissedFor`](../syntenyviewmixin#volatile-colorlegenddismissedfor)</span>

From [TrackColorsMixin](../trackcolorsmixin): <span id="volatile-seenattributeranges">[`seenAttributeRanges`](../trackcolorsmixin#volatile-seenattributeranges)</span>

From [ImportFormSyntenyMixin](../importformsyntenymixin): <span id="volatile-importformsyntenytrackselections">[`importFormSyntenyTrackSelections`](../importformsyntenymixin#volatile-importformsyntenytrackselections)</span>

From [DiagonalizeProgressMixin](../diagonalizeprogressmixin): <span id="volatile-awaitingautodiagonalize">[`awaitingAutoDiagonalize`](../diagonalizeprogressmixin#volatile-awaitingautodiagonalize)</span>, <span id="volatile-pendingautodiagonalize">[`pendingAutoDiagonalize`](../diagonalizeprogressmixin#volatile-pendingautodiagonalize)</span>, <span id="volatile-diagonalizestatus">[`diagonalizeStatus`](../diagonalizeprogressmixin#volatile-diagonalizestatus)</span>, <span id="volatile-diagonalizecancel">[`diagonalizeCancel`](../diagonalizeprogressmixin#volatile-diagonalizecancel)</span>, <span id="volatile-diagonalizeerror">[`diagonalizeError`](../diagonalizeprogressmixin#volatile-diagonalizeerror)</span>

From [BaseViewModel](../baseviewmodel): <span id="volatile-problems">[`problems`](../baseviewmodel#volatile-problems)</span>, <span id="volatile-bodymounted">[`bodyMounted`](../baseviewmodel#volatile-bodymounted)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-followsynteny">**followSynteny**</span><br><code>boolean</code> | `navigation.follow` |
| <span id="getter-followanchorindex">**followAnchorIndex**</span><br><code>number</code> | `navigation.anchor` |
| <span id="getter-bandgesturerows">**bandGestureRows**</span><br><code><a href="../lineargenomeview">LinearGenomeView</a>[]</code> | The rows a drag or a wheel on a band moves: every row the follow cannot place. Off, that is every row; on, it is the anchor and any row whose level toward the anchor has no synteny track. |
| <span id="getter-scrollzoom">**scrollZoom**</span><br><code>boolean</code> | scroll-to-zoom is a global, personal preference resolved from the session; toggling it in any view applies everywhere |
| <span id="getter-cansquareview">**canSquareView**</span><br><code>boolean</code> | Whether Square view can answer: the shared scale is unanswered while a row is still loading, and a row squared against its own fit instead cannot be lifted to the shared one afterwards. |
| <span id="getter-effectivetracklabels">**effectiveTrackLabels**</span><br><code>"hidden" &#124; "offset" &#124; "overlapping"</code> | the track label mode the rows share, which the export dialog opens on; `offset` when they differ |
| <span id="getter-initialized">**initialized**</span><br><code>boolean</code> |  |
| <span id="getter-error">**error**</span><br><code>unknown</code> | The view's own failure or the first failed row's, so an export or launcher waiting on a stack with a failed row is told why. |
| <span id="getter-stackerror">**stackError**</span><br><code>unknown</code> | The failure that leaves the stack nothing to show: the view's own, or every row's. One failed row reports itself in its place in the stack. |
| <span id="getter-assemblynames">**assemblyNames**</span><br><code>string[]</code> |  |
| <span id="getter-axisgrid">**axisGrid**</span><br><code>boolean</code> | `axis.grid`: whether the ruler ticks run down through the bands. |
| <span id="getter-offscreendrawn">**offscreenDrawn**</span><br><code>boolean</code> | Whether the `offscreen` part draws. |
| <span id="getter-cigarmode">**cigarMode**</span><br><code>"full" &#124; "matches" &#124; "off"</code> | How the `indels` part draws: `off`, `matches` (gaps) or `full`. |
| <span id="getter-sharedfit">**sharedFit**</span><br><code>SharedFit</code> | The zoom-out limit every row shares while `coord.ratio` is 1 (`sharedFit.ts`). Each row reads it through its `maxBpPerPx`, detecting this view by the presence of this getter. |
| <span id="getter-ratio">**ratio**</span><br><code>1 &#124; undefined</code> | `coord.ratio`: 1 while every row is held at one bp/px. |
| <span id="getter-interpolate">**interpolate**</span><br><code>"bump" &#124; "linear"</code> | The curve every ribbon side takes, `mark.interpolate`. |
| <span id="getter-scaffoldrows">**scaffoldRows**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ assemblyName: string; shown: Region[]; … }[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ assemblyName: string; shown: Region[]; chromosomes: BasicRegion[]; all: BasicRegion[]; }[]</code></pre></dialog></span> | each row's regions beside its assembly's, with and without scaffolds |
| <span id="getter-unplacedscaffolds">**unplacedScaffolds**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ count: number; bp: number; shown: boolean; … } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ count: number; bp: number; shown: boolean; canToggle: boolean; } &#124; undefined</code></pre></dialog></span> | the sequences the rows' assemblies place on no chromosome, undefined where none says which those are |
| <span id="getter-allsyntenydisplays">**allSyntenyDisplays**</span><br><code><a href="../linearsyntenydisplay">LinearSyntenyDisplayModel</a>[]</code> | Every synteny display across every level. |
| <span id="getter-hiddenfeaturecount">**hiddenFeatureCount**</span><br><code>number</code> |  |
| <span id="getter-followpairs">**followPairs**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ level: LinearSyntenyViewHelper; … }[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ level: <a href="../linearsyntenyviewhelper">LinearSyntenyViewHelper</a>; stayingView: <a href="../lineargenomeview">LinearGenomeView</a>; movingView: <a href="../lineargenomeview">LinearGenomeView</a>; toMate: boolean; mateAssembly: string; }[]</code></pre></dialog></span> | Each connected synteny level resolved into the pair of rows a follow moves it between: which row stays, which moves, which axis the anchor window is read off, and the assembly naming the level's lane of an all-vs-all track.<br><br>Ordered outward from the anchor, so each level's staying row is the anchor or a row a nearer level has already placed, and a stack of three or more settles in one pass. |
| <span id="getter-trackwarnings">**trackWarnings**</span><br><code>TrackWarning[]</code> | Every synteny display's data-quality warnings (e.g. a reversed assembly row order), grouped under the track that raised each: what the header's warning button counts and its dialog reports. |
| <span id="getter-trackcontainers">**trackContainers**</span><br><code>TrackContainer[]</code> | Every band's track list, for a reader walking the session for displays. |
| <span id="getter-owntracks">**ownTracks**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ configuration: {…}; displays: { type: string; … }[]; }[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ configuration: { trackId: string; }; displays: { type: string; configuration: AnyConfigurationModel; }[]; }[]</code></pre></dialog></span> | Every track in the view, across its bands. |
| <span id="getter-ownviews">**ownViews**</span><br><code><a href="../lineargenomeview">LinearGenomeView</a>[]</code> |  |
| <span id="getter-pendinglaunch">**pendingLaunch**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>LaunchInput&lt;LinearSyntenyViewCommands &amp; {…}&gt; &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>LaunchInput&lt;LinearSyntenyViewCommands &amp; { unknown?: Record&lt;string, unknown&gt;; malformed?: Record&lt;string, unknown&gt;; legacyInit?: boolean; }&gt; &#124; undefined</code></pre></dialog></span> | the launch state that still has something to apply — the gate the loading and import-form paths below read. |
| <span id="getter-hassomethingtoshow">**hasSomethingToShow**</span><br><code>boolean</code> |  |
| <span id="getter-initpending">**initPending**</span><br><code>boolean</code> | A launch that has not finished applying: the rows can exist, and be initialized, while the synteny tracks are still several awaits away. The levels' `settled` gate reads it. |
| <span id="getter-showassemblynameinsubviewscalebar">**showAssemblyNameInSubviewScalebar**</span><br><code>boolean</code> | Opts each row's scalebar into captioning its refName labels with the assembly name ("hg38" ahead of "chr1"). Read duck-typed by the child LinearGenomeView. |
| <span id="getter-hascigardata">**hasCigarData**</span><br><code>boolean</code> | Whether any synteny display could show CIGAR detail, which gates the CIGAR setting. True while no display has fetched yet, and false with no synteny tracks. |
| <span id="getter-presentcigarkinds">**presentCigarKinds**</span><br><code>number</code> | Union across loaded displays of the CIGAR indel ops drawn on screen, which the legend lists chips for. |
| <span id="getter-autofadewidthpx">**autoFadeWidthPx**</span><br><code>number</code> | The width 'auto' compares against its thresholds: the narrowest capped mean block width of any loaded display with at least `FADE_AUTO_MIN_FEATURES` blocks, or `Infinity` with none. A display whose short alignments are hidden has no tangle left to fade, and the thin ribbons it still draws are the rearrangements to see. |
| <span id="getter-shortalignments">**shortAlignments**</span><br><code>{ hidden: number; total: number; }</code> | The alignments hidden as too short to see, and of how many, over every band |
| <span id="getter-anchorassemblyname">**anchorAssemblyName**</span><br><code>string &#124; undefined</code> | The assembly the 'reference' color field keys on: the one bordering the most synteny levels, ties to the topmost. In a stacked ref-vs-A / ref-vs-B layout that is the shared reference, so a region keeps its color across levels. |
| <span id="getter-showloading">**showLoading**</span><br><code>boolean</code> | Whether to show a loading indicator instead of the import form or view |
| <span id="getter-loadingassembly">**loadingAssembly**</span><br><code><a href="../assembly">Assembly</a> &#124; undefined</code> | The assembly whose load the spinner is waiting on. `init` names them before the rows are built, so it is the source until then. |
| <span id="getter-loading">**loading**</span><br><code>ViewLoading &#124; undefined</code> | The loading screen's text while `showLoading`, taken from the assembly being waited on; undefined otherwise. |
| <span id="getter-showimportform">**showImportForm**</span><br><code>boolean</code> | Whether to show the import form: nothing to show, or a failure that leaves the stack nothing to show (`stackError`), which the form reports in a banner. |
| <span id="getter-status">**status**</span><br><code>ViewStatus</code> | The view's lifecycle as one value — ready, error, loading or noRegions — for a host that draws its own chrome. Same shape and precedence as the linear view's. |

<details class="inherited-members" data-pagefind-ignore>
<summary>36 inherited getters from 7 models</summary>

From [SyntenyFadeMixin](../syntenyfademixin): <span id="getter-antialias">[`antialias`](../syntenyfademixin#getter-antialias)</span>, <span id="getter-declutter">[`declutter`](../syntenyfademixin#getter-declutter)</span>, <span id="getter-fadethinalignments">[`fadeThinAlignments`](../syntenyfademixin#getter-fadethinalignments)</span>

From [SyntenyViewMixin](../syntenyviewmixin): <span id="getter-haslodcapableadapter">[`hasLodCapableAdapter`](../syntenyviewmixin#getter-haslodcapableadapter)</span>, <span id="getter-resolution">[`resolution`](../syntenyviewmixin#getter-resolution)</span>, <span id="getter-showlegend">[`showLegend`](../syntenyviewmixin#getter-showlegend)</span>, <span id="getter-legendspec">[`legendSpec`](../syntenyviewmixin#getter-legendspec)</span>

From [SyntenyColorsMixin](../syntenycolorsmixin): <span id="getter-defaultopacity">[`defaultOpacity`](../syntenycolorsmixin#getter-defaultopacity)</span>, <span id="getter-opacitysetting">[`opacitySetting`](../syntenycolorsmixin#getter-opacitysetting)</span>, <span id="getter-opacityfade">[`opacityFade`](../syntenycolorsmixin#getter-opacityfade)</span>, <span id="getter-opacitylevel">[`opacityLevel`](../syntenycolorsmixin#getter-opacitylevel)</span>, <span id="getter-opacityfield">[`opacityField`](../syntenycolorsmixin#getter-opacityfield)</span>

From [TrackColorsMixin](../trackcolorsmixin): <span id="getter-colorsetting">[`colorSetting`](../trackcolorsmixin#getter-colorsetting)</span>, <span id="getter-impliedcolorfield">[`impliedColorField`](../trackcolorsmixin#getter-impliedcolorfield)</span>, <span id="getter-colorpaint">[`colorPaint`](../trackcolorsmixin#getter-colorpaint)</span>, <span id="getter-colorvalue">[`colorValue`](../trackcolorsmixin#getter-colorvalue)</span>, <span id="getter-colordomain">[`colorDomain`](../trackcolorsmixin#getter-colordomain)</span>, <span id="getter-colorrange">[`colorRange`](../trackcolorsmixin#getter-colorrange)</span>, <span id="getter-colorableattributes">[`colorableAttributes`](../trackcolorsmixin#getter-colorableattributes)</span>, <span id="getter-attributeranges">[`attributeRanges`](../trackcolorsmixin#getter-attributeranges)</span>, <span id="getter-colorabletracks">[`colorableTracks`](../trackcolorsmixin#getter-colorabletracks)</span>, <span id="getter-trackcolorassignments">[`trackColorAssignments`](../trackcolorsmixin#getter-trackcolorassignments)</span>, <span id="getter-colorfield">[`colorField`](../trackcolorsmixin#getter-colorfield)</span>, <span id="getter-pickedout">[`pickedOut`](../trackcolorsmixin#getter-pickedout)</span>, <span id="getter-pickedfield">[`pickedField`](../trackcolorsmixin#getter-pickedfield)</span>, <span id="getter-hideunlabelled">[`hideUnlabelled`](../trackcolorsmixin#getter-hideunlabelled)</span>, <span id="getter-haslegendkey">[`hasLegendKey`](../trackcolorsmixin#getter-haslegendkey)</span>, <span id="getter-pickedoutchips">[`pickedOutChips`](../trackcolorsmixin#getter-pickedoutchips)</span>, <span id="getter-colorlegendchips">[`colorLegendChips`](../trackcolorsmixin#getter-colorlegendchips)</span>, <span id="getter-colorscales">[`colorScales`](../trackcolorsmixin#getter-colorscales)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="getter-parkedcolor">[`parkedColor`](../parkedcolormixin#getter-parkedcolor)</span>, <span id="getter-parkedidentity">[`parkedIdentity`](../parkedcolormixin#getter-parkedidentity)</span>

From [SyntenyFilterMixin](../syntenyfiltermixin): <span id="getter-predicates">[`predicates`](../syntenyfiltermixin#getter-predicates)</span>, <span id="getter-minlength">[`minLength`](../syntenyfiltermixin#getter-minlength)</span>

From [BaseViewModel](../baseviewmodel): <span id="getter-rendersdisplays">[`rendersDisplays`](../baseviewmodel#getter-rendersdisplays)</span>, <span id="getter-effectivebodymounted">[`effectiveBodyMounted`](../baseviewmodel#getter-effectivebodymounted)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-trackcontainerfor">**trackContainerFor**</span><br><code>(id: string) =&gt; TrackContainer &#124; undefined</code> | The level that owns a given track list, by id. The track-selector and add-track widgets target a level through here, since this view holds one track list per band rather than a single list for the view. |
| <span id="method-syntenytracks">**syntenyTracks**</span><br><code>() =&gt; ComparativeTrackModel[]</code> | Every synteny track across every level, in order. |
| <span id="method-loadedattributeranges">**loadedAttributeRanges**</span><br><code>() =&gt; Record&lt;string, AttributeRange&gt;[]</code> | Each loaded display's observed attribute spans, which the mixin unions into the domain the legend labels its ramp with. An off-screen mark wears a category's color but no ramp's, so the marks add labels alone. |
| <span id="method-legendcigarops">**legendCigarOps**</span><br><code>() =&gt; number</code> | Only the indel ops drawn on screen get a chip. |
| <span id="method-offersreferencecolor">**offersReferenceColor**</span><br><code>() =&gt; boolean</code> | A stack of two or more levels shares an anchor assembly. |
| <span id="method-pickablegenomes">**pickableGenomes**</span><br><code>() =&gt; PickableGenome[]</code> | Both rows of a pair. In a stack only the anchor assembly, since a name on any other row is colored on one level and not the next. |
| <span id="method-pickfieldof">**pickFieldOf**</span><br><code>(row: number) =&gt; "query" &#124; "reference" &#124; "target" &#124; undefined</code> | The field that colors every level by this row's sequences, undefined where none does |
| <span id="method-subviewrefnamemenuitems">**subviewRefNameMenuItems**</span><br><code>(view: { id: string; }, refName: string) =&gt; MenuItem[]</code> | Read duck-typed by the child LinearGenomeView: the row a chromosome's name adds to its menu here |
| <span id="method-headermenuitems">**headerMenuItems**</span><br><code>() =&gt; MenuItem[]</code> | The header's ⋮ menu, what acts on the picture now: the zoom actions, Re-order chromosomes, and what varies with the stack under "Rows". Every setting is in `SyntenySettingsMenu`, and what acts on the view as a whole is in `menuItems`. |
| <span id="method-menuitems">**menuItems**</span><br><code>() =&gt; MenuItem[]</code> | The title bar's view menu: each synteny track's menu under "Tracks", then what acts on the view as a whole. |
| <span id="method-rubberbandmenuitems">**rubberBandMenuItems**</span><br><code>() =&gt; MenuItem[]</code> |  |
| <span id="method-rubberbandclickmenuitemsatpx">**rubberbandClickMenuItemsAtPx**</span><br><code>(px: number) =&gt; MenuItem[]</code> | What a bare click on the shared rubberband strip offers: one row per genome row, each holding that row's click menu at the base it paints under `px`. A pixel rather than an offset, since each row maps it through that row's `pxToBp`. |

<details class="inherited-members" data-pagefind-ignore>
<summary>7 inherited methods from 4 models</summary>

From [SyntenyColorsMixin](../syntenycolorsmixin): <span id="method-colorabletrackconfigs">[`colorableTrackConfigs`](../syntenycolorsmixin#method-colorabletrackconfigs)</span>, <span id="method-colorableattributenames">[`colorableAttributeNames`](../syntenycolorsmixin#method-colorableattributenames)</span>, <span id="method-legendalpha">[`legendAlpha`](../syntenycolorsmixin#method-legendalpha)</span>

From [TrackColorsMixin](../trackcolorsmixin): <span id="method-colorsurface">[`colorSurface`](../trackcolorsmixin#method-colorsurface)</span>, <span id="method-trackcolorfor">[`trackColorFor`](../trackcolorsmixin#method-trackcolorfor)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="method-parkedcolorof">[`parkedColorOf`](../parkedcolormixin#method-parkedcolorof)</span>

From [SyntenyFilterMixin](../syntenyfiltermixin): <span id="method-lowerbound">[`lowerBound`](../syntenyfiltermixin#method-lowerbound)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setnavigation">**setNavigation**</span><br><code>(members: { follow?: boolean; anchor?: number; }) =&gt; void</code> | Rewrite members of `navigation`, keeping the rest. |
| <span id="action-setfollowreport">**setFollowReport**</span><br><code>(report: Partial&lt;FollowReport&gt;) =&gt; void</code> | Merge into `followReport`. Declared ahead of afterAttach, which installs the follow that calls it. |
| <span id="action-setfollowsynteny">**setFollowSynteny**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-setfollowanchorindex">**setFollowAnchorIndex**</span><br><code>(idx: number) =&gt; void</code> |  |
| <span id="action-clearclickedfeatures">**clearClickedFeatures**</span><br><code>() =&gt; void</code> | Release the clicked ribbon in every band before a band sets a new one: the drawer shows one feature, so one ribbon is outlined |
| <span id="action-rowtouched">**rowTouched**</span><br><code>(idx: number) =&gt; void</code> | A press or key inside a row, a wheel it zooms or pans on, or a pick from that row's menu: while following, the row the reader is driving leads. A script that navigates a row sets the anchor itself with `setFollowAnchorIndex`. |
| <span id="action-takeoutrows">**takeOutRows**</span><br><code>() =&gt; void</code> |  |
| <span id="action-takeoutlevels">**takeOutLevels**</span><br><code>() =&gt; void</code> | Remove every synteny band, each destroyed once nothing reads it. |
| <span id="action-reconcilelevels">**reconcileLevels**</span><br><code>() =&gt; void</code> | Keep exactly one synteny level per gap between adjacent views, growing or shrinking from the end, and both anchors inside the stack. |
| <span id="action-setwidth">**setWidth**</span><br><code>(newWidth: number) =&gt; void</code> |  |
| <span id="action-seterror">**setError**</span><br><code>(e: unknown) =&gt; void</code> |  |
| <span id="action-setviews">**setViews**</span><br><code>(views: SnapshotIn&lt;<a href="../lineargenomeview">LinearGenomeViewModel</a>&gt;[]) =&gt; void</code> |  |
| <span id="action-addview">**addView**</span><br><code>(view: SnapshotIn&lt;<a href="../lineargenomeview">LinearGenomeViewModel</a>&gt;) =&gt; void</code> | Push a new genome row. The new trailing level starts with no synteny tracks. |
| <span id="action-removerow">**removeRow**</span><br><code>(idx: number) =&gt; void</code> | Drop one genome row and the bands beside it. An interior row leaves one new band between the rows it separated, drawn by a track that connects them where the session has one — a track the removed bands were already showing first, which is what an all-vs-all file gives. |
| <span id="action-reverserows">**reverseRows**</span><br><code>() =&gt; void</code> | Flip the stack top to bottom. Every band keeps the pair of rows it draws between, so its tracks stay with it. |
| <span id="action-setscrollzoom">**setScrollZoom**</span><br><code>(arg: boolean) =&gt; void</code> |  |
| <span id="action-activatetrackselector">**activateTrackSelector**</span><br><code>(level: number) =&gt; Widget</code> |  |
| <span id="action-toggletrack">**toggleTrack**</span><br><code>(trackId: string, level?: number) =&gt; boolean</code> |  |
| <span id="action-showtrack">**showTrack**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackId, level?, initialSnapshot?, …) =&gt; ShownTrack &#124; …</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackId: string, level?: number, initialSnapshot?: object, displayInitialSnapshot?: DisplayInitialSnapshot, inlineConf?: Record&lt;string, unknown&gt;) =&gt; ShownTrack &#124; undefined</code></pre></dialog></span> | No-op for a level that doesn't exist, matching toggleTrack. |
| <span id="action-launchtrack">**launchTrack**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackId, options?, ...extra) =&gt; Promise&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackId: string, options?: LaunchTrackOptions &amp; { level?: number; }, ...extra: never[]) =&gt; Promise&lt;ShownTrack &#124; undefined&gt;</code></pre></dialog></span> | showTrack for a track whose display state model may be lazily loaded: loads it, then shows, on band `level`. Throws on the positional form; a level the stack does not have is refused with an error notification. |
| <span id="action-hidetrack">**hideTrack**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackId: string, band?: number &#124; {…}) =&gt; boolean</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackId: string, band?: number &#124; { level?: number; }) =&gt; boolean</code></pre></dialog></span> | Hides the track on band `level`, 0 by default, written as `launchTrack` takes it or as a bare number, and answers whether that band had it. A level the stack does not have, or another key, is refused with an error notification. |
| <span id="action-panstack">**panStack**</span><br><code>(dx: number) =&gt; void</code> | A band's drag, over `bandGestureRows`. The rows' scrolls nest under this action, so none of them reads as a gesture that would take the anchor. |
| <span id="action-squareview">**squareView**</span><br><code>() =&gt; void</code> | Every row onto the coarsest row's bp/px, each keeping its centre, so every row still shows at least what it did. `coord.ratio` latches, which raises the rows' zoom-out limit to the shared fit: after Show whole genome this draws the genomes to scale, and a row then zooms out no further than that scale until Show whole genome releases it. |
| <span id="action-zoomeveryrowto">**zoomEveryRowTo**</span><br><code>(bpPerPx: number) =&gt; void</code> |  |
| <span id="action-showallregionsacrossrows">**showAllRegionsAcrossRows**</span><br><code>(sameScale: boolean) =&gt; void</code> | Every row onto its whole assembly, either all on one bp/px — the coarsest row's fit, so the largest genome fills its pane and the others draw shorter in proportion — or each fit to its pane. `coord.ratio` latches, so the shared scale holds across later zooms. A row keeps the chromosome order and flips it shows, so this does not undo a Re-order chromosomes; a row narrowed to one contig takes the assembly's order back (`wholeGenomeInShownOrder`). The row's own Show whole genome is the reset to assembly order. |
| <span id="action-setunplacedscaffoldsshown">**setUnplacedScaffoldsShown**</span><br><code>(show: boolean) =&gt; void</code> | Adds the unplaced scaffolds of every row showing its whole genome, or takes every row's away. A row zoomed in keeps its place, and one zoomed out stays so. No setting is kept: the regions the rows show are the answer. |
| <span id="action-setratio">**setRatio**</span><br><code>(ratio: 1 &#124; undefined) =&gt; void</code> |  |
| <span id="action-setdiagonalizeanchorrow">**setDiagonalizeAnchorRow**</span><br><code>(row: number) =&gt; void</code> |  |
| <span id="action-applysharedscale">**applySharedScale**</span><br><code>() =&gt; void</code> | Latch `coord.ratio` and zoom every row onto the shared scale, keeping each row's regions and centre. |
| <span id="action-clearview">**clearView**</span><br><code>() =&gt; void</code> | Back to the import form. Drops `launch` too, which `hasSomethingToShow` keys off while there are no rows. |
| <span id="action-compactallviews">**compactAllViews**</span><br><code>() =&gt; void</code> |  |
| <span id="action-expandallviews">**expandAllViews**</span><br><code>() =&gt; void</code> |  |
| <span id="action-resizealllevelheights">**resizeAllLevelHeights**</span><br><code>(distance: number, levelIdx?: number, from?: number[]) =&gt; number</code> | Resize every synteny band at once by `scaleBandHeights`, choosing the total so the bar under band `levelIdx` moves by `distance`: the bands down to it take exactly that, and the rest keep their proportion to them. `from` is the heights to scale; a drag passes the ones it started with, so whole-pixel rounding does not compound frame by frame. Returns how far that bar can go, which is `distance` unless the floor stopped it. |
| <span id="action-autoscalelevelheights">**autoScaleLevelHeights**</span><br><code>() =&gt; void</code> |  |
| <span id="action-appendrow">**appendRow**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>({ assembly, loc, syntenyTrackId }: {…}) =&gt; Promise&lt;…&gt; &#124; …</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>({ assembly, loc, syntenyTrackId }: { assembly: string; loc?: string; syntenyTrackId?: string; }) =&gt; Promise&lt;ShownTrack &#124; undefined&gt; &#124; undefined</code></pre></dialog></span> | Append an assembly to the bottom of the stack, optionally showing a synteny track on the new level. Returns `launchTrack`'s promise rather than awaiting it, so the action stays synchronous. |
| <span id="action-setinterpolate">**setInterpolate**</span><br><code>(interpolate: "bump" &#124; "linear") =&gt; void</code> |  |
| <span id="action-setcigarmode">**setCigarMode**</span><br><code>(arg: "full" &#124; "matches" &#124; "off") =&gt; void</code> |  |
| <span id="action-setaxisgrid">**setAxisGrid**</span><br><code>(grid: boolean) =&gt; void</code> |  |
| <span id="action-setoffscreendrawn">**setOffscreenDrawn**</span><br><code>(drawn: boolean) =&gt; void</code> |  |
| <span id="action-setoverdrawpx">**setOverdrawPx**</span><br><code>(arg: number) =&gt; void</code> |  |
| <span id="action-showallregions">**showAllRegions**</span><br><code>() =&gt; void</code> | Every row back to its whole assembly, fit to the row's width, which also clears `coord.ratio`. |
| <span id="action-setlaunch">**setLaunch**</span><br><code>(launch?: LaunchInput&lt;LinearSyntenyViewCommands&gt;) =&gt; void</code> |  |
| <span id="action-exportsvg">**exportSvg**</span><br><code>(opts?: ExportSvgOptions) =&gt; Promise&lt;string&gt;</code> | renders the view to SVG markup, which it returns; saves it through FileSaver unless `save: false`. A `pageWidth` lays every row out to fill a figure that wide, and puts the on-screen width back after. One export runs at a time. |
| <span id="action-openincircularsyntenyview">**openInCircularSyntenyView**</span><br><code>() =&gt; void</code> | a circular view of this view's two genomes with its synteny tracks as ribbons, the second genome reordered to follow the first, and this view's color and length filter |

<details class="inherited-members" data-pagefind-ignore>
<summary>38 inherited actions from 9 models</summary>

From [SyntenyFadeMixin](../syntenyfademixin): <span id="action-setantialias">[`setAntialias`](../syntenyfademixin#action-setantialias)</span>, <span id="action-setdeclutter">[`setDeclutter`](../syntenyfademixin#action-setdeclutter)</span>, <span id="action-setfadethinlatch">[`setFadeThinLatch`](../syntenyfademixin#action-setfadethinlatch)</span>

From [SyntenyViewMixin](../syntenyviewmixin): <span id="action-setresolution">[`setResolution`](../syntenyviewmixin#action-setresolution)</span>, <span id="action-setshowlegend">[`setShowLegend`](../syntenyviewmixin#action-setshowlegend)</span>, <span id="action-setlegendshow">[`setLegendShow`](../syntenyviewmixin#action-setlegendshow)</span>, <span id="action-dismisslegendsection">[`dismissLegendSection`](../syntenyviewmixin#action-dismisslegendsection)</span>

From [SyntenyColorsMixin](../syntenycolorsmixin): <span id="action-setopacity">[`setOpacity`](../syntenycolorsmixin#action-setopacity)</span>, <span id="action-setopacityfield">[`setOpacityField`](../syntenycolorsmixin#action-setopacityfield)</span>

From [TrackColorsMixin](../trackcolorsmixin): <span id="action-observeattributeranges">[`observeAttributeRanges`](../trackcolorsmixin#action-observeattributeranges)</span>, <span id="action-resetattributeranges">[`resetAttributeRanges`](../trackcolorsmixin#action-resetattributeranges)</span>, <span id="action-sethideunlabelled">[`setHideUnlabelled`](../trackcolorsmixin#action-sethideunlabelled)</span>, <span id="action-setcolorfield">[`setColorField`](../trackcolorsmixin#action-setcolorfield)</span>, <span id="action-togglepickedout">[`togglePickedOut`](../trackcolorsmixin#action-togglepickedout)</span>, <span id="action-movepickedout">[`movePickedOut`](../trackcolorsmixin#action-movepickedout)</span>, <span id="action-dropparkedpick">[`dropParkedPick`](../trackcolorsmixin#action-dropparkedpick)</span>, <span id="action-clearpickedout">[`clearPickedOut`](../trackcolorsmixin#action-clearpickedout)</span>, <span id="action-setcolorvalue">[`setColorValue`](../trackcolorsmixin#action-setcolorvalue)</span>, <span id="action-opensolidcolordialog">[`openSolidColorDialog`](../trackcolorsmixin#action-opensolidcolordialog)</span>, <span id="action-setcolordomain">[`setColorDomain`](../trackcolorsmixin#action-setcolordomain)</span>, <span id="action-settrackcolor">[`setTrackColor`](../trackcolorsmixin#action-settrackcolor)</span>, <span id="action-cleartrackcolors">[`clearTrackColors`](../trackcolorsmixin#action-cleartrackcolors)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="action-parkcolor">[`parkColor`](../parkedcolormixin#action-parkcolor)</span>, <span id="action-unparkcolor">[`unparkColor`](../parkedcolormixin#action-unparkcolor)</span>

From [SyntenyFilterMixin](../syntenyfiltermixin): <span id="action-setfilter">[`setFilter`](../syntenyfiltermixin#action-setfilter)</span>, <span id="action-setlowerbound">[`setLowerBound`](../syntenyfiltermixin#action-setlowerbound)</span>

From [ImportFormSyntenyMixin](../importformsyntenymixin): <span id="action-setimportformsyntenytrack">[`setImportFormSyntenyTrack`](../importformsyntenymixin#action-setimportformsyntenytrack)</span>, <span id="action-clearimportformsyntenytracks">[`clearImportFormSyntenyTracks`](../importformsyntenymixin#action-clearimportformsyntenytracks)</span>

From [DiagonalizeProgressMixin](../diagonalizeprogressmixin): <span id="action-setawaitingautodiagonalize">[`setAwaitingAutoDiagonalize`](../diagonalizeprogressmixin#action-setawaitingautodiagonalize)</span>, <span id="action-beginautodiagonalize">[`beginAutoDiagonalize`](../diagonalizeprogressmixin#action-beginautodiagonalize)</span>, <span id="action-finishautodiagonalize">[`finishAutoDiagonalize`](../diagonalizeprogressmixin#action-finishautodiagonalize)</span>, <span id="action-setdiagonalizeerror">[`setDiagonalizeError`](../diagonalizeprogressmixin#action-setdiagonalizeerror)</span>, <span id="action-setdiagonalizecancel">[`setDiagonalizeCancel`](../diagonalizeprogressmixin#action-setdiagonalizecancel)</span>, <span id="action-cancelautodiagonalize">[`cancelAutoDiagonalize`](../diagonalizeprogressmixin#action-cancelautodiagonalize)</span>

From [BaseViewModel](../baseviewmodel): <span id="action-addproblem">[`addProblem`](../baseviewmodel#action-addproblem)</span>, <span id="action-setdisplayname">[`setDisplayName`](../baseviewmodel#action-setdisplayname)</span>, <span id="action-setbodymounted">[`setBodyMounted`](../baseviewmodel#action-setbodymounted)</span>, <span id="action-setminimized">[`setMinimized`](../baseviewmodel#action-setminimized)</span>

</details>
