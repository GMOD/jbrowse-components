---
id: multiwaysyntenydisplay
title: MultiWaySyntenyDisplay
description: "Draws a multi-genome ortholog track as one lane per assembly inside a linear genome view, with ribbons joining each gene's placements between adjacent lanes."
sidebar_label: Display -> MultiWaySyntenyDisplay
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/model.ts).

Draws a multi-genome ortholog track as one lane per assembly inside a linear
genome view, with ribbons joining each gene's placements between adjacent
lanes.

The configuration slots for this model are documented on its [config schema page](../../config/multiwaysyntenydisplay).

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-type">**type**</span><br><code>"MultiWaySyntenyDisplay"</code> | Always `"MultiWaySyntenyDisplay"`, the name a snapshot selects this model by. |
| <span id="property-configuration">**configuration**</span><br><code><a href="../../config/multiwaysyntenydisplay">MultiWaySyntenyDisplayConfig</a></code> | The config node this model reads its settings from, through `getConf`. Its slots are documented on its [config schema page](../../config/multiwaysyntenydisplay). |
| <span id="property-hiddenlanenames">**hiddenLaneNames**</span><br><code>readonly string[] &#124; undefined</code> | the lanes a reader hid from the lane menu, by assembly name; the lanes chosen are `rows.kept` |
| <span id="property-frozenlanes">**frozenLanes**</span><br><code>FrozenLanes &#124; undefined</code> |  |
| <span id="property-lanepins">**lanePins**</span><br><code>readonly LanePin[] &#124; undefined</code> | the reader's pins: a lane's contig, or a block on it, and its orientation on a contig against the anchor it was set under |
| <span id="property-cladepick">**cladePick**</span><br><code>CladePick &#124; undefined</code> | a clade picked off the tree, with the lanes it replaced |
| <span id="property-namedpieces">**namedPieces**</span><br><code>readonly FiledPiece[] &#124; undefined</code> | the pieces of each contig a setting names a piece of, as last filed, which a reload files under the same names |

<details class="inherited-members" data-pagefind-ignore>
<summary>3 inherited properties from 3 models</summary>

From [ParkedColorMixin](../parkedcolormixin): <span id="property-parkedcolors">[`parkedColors`](../parkedcolormixin#property-parkedcolors)</span>

From [TrackHeightMixin](../trackheightmixin): <span id="property-panelheight">[`panelHeight`](../trackheightmixin#property-panelheight)</span>

From [BaseDisplay](../basedisplay): <span id="property-id">[`id`](../basedisplay#property-id)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-fetchedfeatures">**fetchedFeatures**</span><br><code>AnchorFetch &#124; undefined</code> |  |
| <span id="volatile-seenattributeranges">**seenAttributeRanges**</span><br><code>Record&lt;string, AttributeRange&gt;</code> |  |
| <span id="volatile-lanegenes">**laneGenes**</span><br><code>LaneFetchState&lt;HeldLaneGenes&gt;</code> |  |
| <span id="volatile-lanedescriptions">**laneDescriptions**</span><br><code>Map&lt;string, AssemblyDescription&gt;</code> |  |
| <span id="volatile-describedlanes">**describedLanes**</span><br><code>Set&lt;string&gt;</code> |  |
| <span id="volatile-lanesbeingdescribed">**lanesBeingDescribed**</span><br><code>Set&lt;string&gt;</code> |  |
| <span id="volatile-releasedlanes">**releasedLanes**</span><br><code>Set&lt;string&gt;</code> |  |
| <span id="volatile-lanelinks">**laneLinks**</span><br><code>LaneFetchState&lt;HeldLaneLinks&gt;</code> | per adjacent mate-lane pair, at the lanes' own coordinates |
| <span id="volatile-lanegroups">**laneGroups**</span><br><code>LaneFetchState&lt;HeldLaneGroups&gt;</code> | per mate lane, a gene table's rows on the lane's own window |
| <span id="volatile-lanetrackdata">**laneTrackData**</span><br><code>LaneFetchState&lt;HeldLaneTrack&gt;</code> |  |
| <span id="volatile-lanetrackhover">**laneTrackHover**</span><br><code>LaneTrackHover &#124; undefined</code> | the lane track mark instance under the pointer |
| <span id="volatile-hovertarget">**hoverTarget**</span><br><code>HoverTarget &#124; undefined</code> |  |
| <span id="volatile-clickedtarget">**clickedTarget**</span><br><code>RibbonRef &#124; undefined</code> |  |
| <span id="volatile-lanedecisions">**laneDecisions**</span><br><code>Map&lt;string, LaneDecision &#124; undefined&gt;</code> |  |
| <span id="volatile-lanedecisionsfrom">**laneDecisionsFrom**</span><br><code>Map&lt;string, LaneDecision &#124; undefined&gt; &#124; undefined</code> | the decisions `laneDecisions` were made from |
| <span id="volatile-renderoriginpx">**renderOriginPx**</span><br><code>number</code> | the view's `offsetPx` the stack was last laid out against |
| <span id="volatile-renderbpperpx">**renderBpPerPx**</span><br><code>number</code> | the view's `bpPerPx` the stack was last laid out at; 0 before the first layout |
| <span id="volatile-lanetransitions">**laneTransitions**</span><br><code>Map&lt;string, LaneTransition&gt;</code> |  |
| <span id="volatile-lanemotionclockms">**laneMotionClockMs**</span><br><code>number</code> |  |
| <span id="volatile-heldlaneorder">**heldLaneOrder**</span><br><code>HeldLaneOrder &#124; undefined</code> | the structure order graph haplotype lanes stack by while nothing pins one, with the window and lane selection it was worked out on |
| <span id="volatile-filedpieces">**filedPieces**</span><br><code>readonly FiledPiece[]</code> | the piece lanes as last filed, whose names a refetch's pieces take |
| <span id="volatile-lanemotionhalfway">**laneMotionHalfway**</span><br><code>ReadonlySet&lt;string&gt;</code> |  |
| <span id="volatile-lanedragpx">**laneDragPx**</span><br><code>ReadonlyMap&lt;string, number&gt;</code> |  |
| <span id="volatile-hoveredtreenode">**hoveredTreeNode**</span><br><code>HoveredTreeNode &#124; undefined</code> |  |
| <span id="volatile-treecanvas">**treeCanvas**</span><br><code>HTMLCanvasElement &#124; null</code> |  |
| <span id="volatile-mouseovercanvas">**mouseoverCanvas**</span><br><code>HTMLCanvasElement &#124; null</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>25 inherited volatiles from 8 models</summary>

From [ContextMenuMixin](../contextmenumixin): <span id="volatile-contextmenuinfo">[`contextMenuInfo`](../contextmenumixin#volatile-contextmenuinfo)</span>

From [LodTierInfoMixin](../lodtierinfomixin): <span id="volatile-adapterheaderread">[`adapterHeaderRead`](../lodtierinfomixin#volatile-adapterheaderread)</span>

From [LegendMixin](../legendmixin): <span id="volatile-dismissedlegendsections">[`dismissedLegendSections`](../legendmixin#volatile-dismissedlegendsections)</span>

From [KeyedFetchMixin](../keyedfetchmixin): <span id="volatile-loadedfetchkey">[`loadedFetchKey`](../keyedfetchmixin#volatile-loadedfetchkey)</span>

From [FetchMixin](../fetchmixin): <span id="volatile-activesignal">[`activeSignal`](../fetchmixin#volatile-activesignal)</span>, <span id="volatile-fetchgeneration">[`fetchGeneration`](../fetchmixin#volatile-fetchgeneration)</span>, <span id="volatile-reloadcounter">[`reloadCounter`](../fetchmixin#volatile-reloadcounter)</span>, <span id="volatile-statuswindow">[`statusWindow`](../fetchmixin#volatile-statuswindow)</span>, <span id="volatile-error">[`error`](../fetchmixin#volatile-error)</span>, <span id="volatile-statusmessage">[`statusMessage`](../fetchmixin#volatile-statusmessage)</span>, <span id="volatile-statusprogress">[`statusProgress`](../fetchmixin#volatile-statusprogress)</span>, <span id="volatile-fetchcanceled">[`fetchCanceled`](../fetchmixin#volatile-fetchcanceled)</span>, <span id="volatile-fetchrotation">[`fetchRotation`](../fetchmixin#volatile-fetchrotation)</span>, <span id="volatile-clickrotation">[`clickRotation`](../fetchmixin#volatile-clickrotation)</span>

From [RenderLifecycleMixin](../renderlifecyclemixin): <span id="volatile-canvasdrawn">[`canvasDrawn`](../renderlifecyclemixin#volatile-canvasdrawn)</span>, <span id="volatile-paintcount">[`paintCount`](../renderlifecyclemixin#volatile-paintcount)</span>, <span id="volatile-currentrenderingbackend">[`currentRenderingBackend`](../renderlifecyclemixin#volatile-currentrenderingbackend)</span>, <span id="volatile-rendertick">[`renderTick`](../renderlifecyclemixin#volatile-rendertick)</span>, <span id="volatile-rendererror">[`renderError`](../renderlifecyclemixin#volatile-rendererror)</span>, <span id="volatile-offscreen">[`offScreen`](../renderlifecyclemixin#volatile-offscreen)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="volatile-forceloadtrack">[`forceLoadTrack`](../regiontoolargemixin#volatile-forceloadtrack)</span>, <span id="volatile-byteestimate">[`byteEstimate`](../regiontoolargemixin#volatile-byteestimate)</span>, <span id="volatile-gatemeasuredviewportkey">[`gateMeasuredViewportKey`](../regiontoolargemixin#volatile-gatemeasuredviewportkey)</span>

From [TrackHeightMixin](../trackheightmixin): <span id="volatile-scrolltop">[`scrollTop`](../trackheightmixin#volatile-scrolltop)</span>, <span id="volatile-hostheight">[`hostHeight`](../trackheightmixin#volatile-hostheight)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-declaredlanes">**declaredLanes**</span><br><code>DeclaredLane[]</code> |  |
| <span id="getter-staranchor">**starAnchor**</span><br><code>string &#124; undefined</code> |  |
| <span id="getter-lgv">**lgv**</span><br><code><a href="../lineargenomeview">LinearGenomeView</a></code> |  |
| <span id="getter-anchorassemblyname">**anchorAssemblyName**</span><br><code>string</code> |  |
| <span id="getter-anchorassembly">**anchorAssembly**</span><br><code><a href="../assembly">Assembly</a> &#124; undefined</code> |  |
| <span id="getter-anchorcanon">**anchorCanon**</span><br><code>(refName: string) =&gt; string</code> | the anchor assembly's canonical spelling of a refName |
| <span id="getter-laneassemblies">**laneAssemblies**</span><br><code>LaneAssemblies</code> | how the session spells a lane's genome and contigs |
| <span id="getter-trackassemblynames">**trackAssemblyNames**</span><br><code>string[]</code> |  |
| <span id="getter-adaptergenomes">**adapterGenomes**</span><br><code>string[]</code> | the genomes the adapter answers for, as it spells them: its config's, else the lanes its file declares, else the track's |
| <span id="getter-currentfetch">**currentFetch**</span><br><code>AnchorFetch</code> | the held anchor fetch, empty while none is held or the view's anchor differs from the fetch's |
| <span id="getter-anchorrecordsloaded">**anchorRecordsLoaded**</span><br><code>boolean</code> |  |
| <span id="getter-features">**features**</span><br><code>Feature[]</code> |  |
| <span id="getter-featureops">**featureOps**</span><br><code>AlignmentOpsById</code> |  |
| <span id="getter-windowskippers">**windowSkippers**</span><br><code>readonly string[]</code> | the lanes that pass over the whole fetched window with no step in it |
| <span id="getter-assemblygaps">**assemblyGaps**</span><br><code>readonly AssemblyGap[]</code> | the gaps in the lanes' assemblies over the fetched window, which no lane states a change across |
| <span id="getter-hoveredgroupkey">**hoveredGroupKey**</span><br><code>string &#124; undefined</code> |  |
| <span id="getter-resolution">**resolution**</span><br><code>LodMode</code> |  |
| <span id="getter-ribboncolor">**ribbonColor**</span><br><code>string</code> |  |
| <span id="getter-lanechoice">**laneChoice**</span><br><code>readonly string[]</code> | `rows.kept` as a choice: empty while it names no lane |
| <span id="getter-ribboncolorfield">**ribbonColorField**</span><br><code>string &#124; undefined</code> |  |
| <span id="getter-ribboncolordomain">**ribbonColorDomain**</span><br><code>string[]</code> |  |
| <span id="getter-ribboncolorrange">**ribbonColorRange**</span><br><code>readonly string[]</code> | The colors a ribbon column's labels take in domain order: `scale.range`, else `scale.scheme` sampled once per domain value |
| <span id="getter-ribbonpaint">**ribbonPaint**</span><br><code>SyntenyColorPaint</code> |  |
| <span id="getter-ribbonopacity">**ribbonOpacity**</span><br><code>SyntenyOpacitySnapshot</code> | `ribbons.encoding.opacity` as its snapshot holds it |
| <span id="getter-ribbonfilter">**ribbonFilter**</span><br><code>FieldPredicate[]</code> | `ribbons.filter`, the entries a ribbon must all pass to draw |
| <span id="getter-hideunlabelled">**hideUnlabelled**</span><br><code>boolean</code> | whether `ribbons.filter` drops the ribbons with no value for the field they paint by, the "Hide unlabelled rows" box |
| <span id="getter-interpolate">**interpolate**</span><br><code>"bump" &#124; "linear"</code> | The curve every ribbon side takes, `ribbons.mark.interpolate`. |
| <span id="getter-showlaneticks">**showLaneTicks**</span><br><code>boolean</code> |  |
| <span id="getter-offscreendrawn">**offscreenDrawn**</span><br><code>boolean</code> | `offscreen.show`: mark the alignments whose other end is not in view |
| <span id="getter-showgenelabels">**showGeneLabels**</span><br><code>boolean</code> |  |
| <span id="getter-genetextfield">**geneTextField**</span><br><code>string</code> | `labels.name.field`: a field or a jexl expression, empty for no name |
| <span id="getter-inlinelanenames">**inlineLaneNames**</span><br><code>boolean</code> |  |
| <span id="getter-genelabelpx">**geneLabelPx**</span><br><code>number</code> |  |
| <span id="getter-lanetrackheights">**laneTrackHeights**</span><br><code>number[]</code> |  |
| <span id="getter-layerpx">**layerPx**</span><br><code>number</code> |  |
| <span id="getter-genecolorsettings">**geneColorSettings**</span><br><code>GeneColorSettings</code> |  |
| <span id="getter-genecolorencoding">**geneColorEncoding**</span><br><code>string &#124; FieldColorEncoding &#124; undefined</code> |  |
| <span id="getter-genecolorfield">**geneColorField**</span><br><code>string &#124; undefined</code> | undefined while `encoding.color.value` paints |
| <span id="getter-genesolidcolor">**geneSolidColor**</span><br><code>string &#124; undefined</code> | the constant `encoding.color.value` holds, undefined for none or a `jexl:` one |
| <span id="getter-haslodcapableadapter">**hasLodCapableAdapter**</span><br><code>boolean</code> |  |
| <span id="getter-lodtier">**lodTier**</span><br><code>LodTier</code> | read off the settled zoom, so a passing gesture refetches nothing |
| <span id="getter-livelodtier">**liveLodTier**</span><br><code>LodTier</code> |  |
| <span id="getter-viewsignature">**viewSignature**</span><br><code>string &#124; undefined</code> |  |
| <span id="getter-adaptercapabilities">**adapterCapabilities**</span><br><code>readonly string[]</code> |  |
| <span id="getter-lanefield">**laneField**</span><br><code>"assembly" &#124; "piece" &#124; "refName"</code> | `rows.field` resolved: a lane per genome, or per copy of the window a genome holds |
| <span id="getter-groupedfeatures">**groupedFeatures**</span><br><code>MultiWayGroup[]</code> | the fetched groups, with genome lanes less those placing on the anchor's genome alone |
| <span id="getter-settledblocks">**settledBlocks**</span><br><code>readonly RefSpan[]</code> | the settled viewport's blocks, none before the view has a width: its page reads a track's height, and so the lanes, ahead of that |
| <span id="getter-filedgroups">**filedGroups**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ groups: MultiWayGroup[]; underFloor: string[]; … }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ groups: MultiWayGroup[]; underFloor: string[]; pieces: readonly FiledPiece[]; }</code></pre></dialog></span> | the groups as `rows.field` files them, in one pass with the copy lanes the floor drops |
| <span id="getter-groups">**groups**</span><br><code>MultiWayGroup[]</code> | each mate filed under its genome's lane, or its copy lane |
| <span id="getter-filedlanes">**filedLanes**</span><br><code>readonly string[]</code> | each lane the groups place, once |
| <span id="getter-copylanesunderfloor">**copyLanesUnderFloor**</span><br><code>readonly string[]</code> | the copy lanes the window places too little of to draw, which the lane dialog offers unticked |
| <span id="getter-laneindels">**laneIndels**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ openings: (assemblyName: string, refName: string, reversed?:…</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ openings: (assemblyName: string, refName: string, reversed?: boolean) =&gt; readonly LaneOpening[]; changes: (assemblyName: string, refName: string, reversed?: boolean) =&gt; readonly LaneChange[]; repeats: (assemblyName: string, refName: string) =&gt; readonly LaneRepeat[]; }</code></pre></dialog></span> | each lane's holes and changes against the anchor, read off every fetched group rather than the viewport's, so one appears once both its pieces arrive and not as the second scrolls in |
| <span id="getter-windowgaps">**windowGaps**</span><br><code>readonly AssemblyGap[]</code> | the gaps in the lanes' assemblies that all the view shows lies inside |
| <span id="getter-ribboncolorattributes">**ribbonColorAttributes**</span><br><code>string[]</code> |  |
| <span id="getter-ribbonattributeranges">**ribbonAttributeRanges**</span><br><code>Record&lt;string, AttributeRange&gt;</code> |  |
| <span id="getter-defaultopacity">**defaultOpacity**</span><br><code>number</code> |  |
| <span id="getter-opacitylevel">**opacityLevel**</span><br><code>number</code> | the opacity every ribbon draws at before a field's fade |
| <span id="getter-genecolorslots">**geneColorSlots**</span><br><code>HeldSlots &#124; undefined</code> | The slots an ordinal gene color deals its values into. |
| <span id="getter-genecolorrecords">**geneColorRecords**</span><br><code>ColoredRecord[]</code> | The boxes' records and every lane's genes, which a gene color field reads together |
| <span id="getter-dealtgenecolorslots">**dealtGeneColorSlots**</span><br><code>HeldSlots &#124; undefined</code> | `geneColorSlots` once every value the boxes and lane genes show is dealt as one batch, so the two take colors apart whichever lands first |
| <span id="getter-genecolorramp">**geneColorRamp**</span><br><code>ValueRamp &#124; undefined</code> | The ramp a numeric gene color field paints along, over the values the boxes and lane genes show |
| <span id="getter-readsgeneparts">**readsGeneParts**</span><br><code>boolean</code> | whether the gene color, UTR color or name may read a gene's transcripts and exons, which a lane otherwise leaves in the worker |
| <span id="getter-boxcolors">**boxColors**</span><br><code>GeneColors</code> |  |
| <span id="getter-lanegenecolors">**laneGeneColors**</span><br><code>ReadonlyMap&lt;string, GeneColors&gt;</code> | a lane whose colors came to read transcripts it does not hold keeps the colors it had until those land |
| <span id="getter-adapterpairsonanchor">**adapterPairsOnAnchor**</span><br><code>boolean</code> |  |
| <span id="getter-adapterdeclareslanes">**adapterDeclaresLanes**</span><br><code>boolean</code> |  |
| <span id="getter-nameslaneevents">**namesLaneEvents**</span><br><code>boolean</code> | whether lane headers name a lane's changes and repeats; a graph's walk lanes, the sources answering lane pairs on the anchor, name neither |
| <span id="getter-adapterbatcheslanepairs">**adapterBatchesLanePairs**</span><br><code>boolean</code> | the adapter answers a window's `lanePairs` in one call |
| <span id="getter-sessiontracksbyid">**sessionTracksById**</span><br><code>ReadonlyMap&lt;string, AnyTrackConfig&gt;</code> | every session track, connections' included |
| <span id="getter-addedtrackids">**addedTrackIds**</span><br><code>ReadonlySet&lt;string&gt;</code> | the tracks added to the session, which an unnamed gene row takes only where the config and its hubs have none, so adding one swaps no genes. Add track writes an admin's, and JBrowse Desktop's, to the config instead where it holds the track's genome |
| <span id="getter-knowntrackids">**knownTrackIds**</span><br><code>readonly string[] &#124; undefined</code> | every trackId the session holds, undefined while a hub it lists is loading or off, since an id it lacks may be one of that hub's |
| <span id="getter-rowspans">**rowSpans**</span><br><code>ReadonlyMap&lt;string, NamedRowSpan&gt;</code> | `rows.spans` read, by `laneKey`, the values that do not read left out (`configProblemsOf` names them) |
| <span id="getter-spannedlanes">**spannedLanes**</span><br><code>readonly string[]</code> | the mate lanes `rows.spans` names, each genome as the adapter spells it, as a lane its records place is named: each draws a row whether or not a record places it |
| <span id="getter-anchorspan">**anchorSpan**</span><br><code>NamedRowSpan &#124; undefined</code> | the anchor's span, its refName as the anchor spells it, undefined where `rows.spans` names none |
| <span id="getter-recordrefnames">**recordRefNames**</span><br><code>ReadonlyMap&lt;string, string&gt;</code> | each spanned mate lane's contig as the records placing the lane there spell it, by `laneKey`, one object while no spelling changes |
| <span id="getter-rowspandecisions">**rowSpanDecisions**</span><br><code>ReadonlyMap&lt;string, LaneDecision &#124; undefined&gt;</code> | each spanned mate lane's decision by `laneKey`, on its contig as the lane's records spell it, one object per lane while the config, displayed regions and that spelling hold, so a caller comparing decisions by identity sees no change; undefined where no displayed region holds any of the anchor's span |
| <span id="getter-laneopenings">**laneOpenings**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(assemblyName, refName, reversed?) =&gt; readonly LaneOpening[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(assemblyName: string, refName: string, reversed?: boolean) =&gt; readonly LaneOpening[]</code></pre></dialog></span> | each lane's holes on the strand it is drawn on, where `laneIndels` finds the anchor's side of a gap longer than the lane's; none on a spanned lane |
| <span id="getter-lanechanges">**laneChanges**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(assemblyName, refName, reversed?) =&gt; readonly LaneChange[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(assemblyName: string, refName: string, reversed?: boolean) =&gt; readonly LaneChange[]</code></pre></dialog></span> | each lane's deletions, insertions, unstated gaps and inversions, read first on the strand it is drawn on; none on a spanned lane |
| <span id="getter-lanerepeats">**laneRepeats**</span><br><code>(assemblyName: string, refName: string) =&gt; readonly LaneRepeat[]</code> | each lane's array records, stretches whose copies its records pair with none of the anchor's, for the header; none on a spanned lane |
| <span id="getter-rowsvsanchor">**rowsVsAnchor**</span><br><code>boolean</code> | whether each gutter draws its far lane against the anchor (`rowsReadAgainstAnchor`) |
| <span id="getter-lanefetchkinds">**laneFetchKinds**</span><br><code>{ lanePairs: boolean; laneRows: boolean; }</code> | the fetches beyond the anchor's that its records call for; spanned lanes fetch their pairs' records even where the anchor's window holds none |
| <span id="getter-domain">**domain**</span><br><code>string[]</code> | `rows.sort` in each placed lane's own spelling, so an order a config wrote with an alias merges with one a drag writes |
| <span id="getter-configuredlanes">**configuredLanes**</span><br><code>string[]</code> | the track's assemblies beside the anchor for a source that declares the lanes itself, with the lanes `rows.spans` names of any other genome, empty for every other source or a track naming none |
| <span id="getter-anchorkey">**anchorKey**</span><br><code>string</code> |  |
| <span id="getter-sortplacesanchor">**sortPlacesAnchor**</span><br><code>boolean</code> | whether `rows.sort` places the anchor, which only copy lanes let it; it draws first otherwise |
| <span id="getter-sortedgenomes">**sortedGenomes**</span><br><code>string[]</code> | the genomes `rows.sort` orders, by canonical name: each once, or with copy lanes once per run of its neighbouring copies. The anchor is among them only where the sort places it |
| <span id="getter-sortedlanetree">**sortedLaneTree**</span><br><code>LaneTreeNode &#124; undefined</code> | `rows.tree` over canonical genome names, turned towards `rows.sort`; undefined where it does not read |
| <span id="getter-lanetree">**laneTree**</span><br><code>LaneTreeNode &#124; undefined</code> | `sortedLaneTree` turned to put the anchor first, where the sort does not place it |
| <span id="getter-treenamesanchor">**treeNamesAnchor**</span><br><code>boolean</code> |  |
| <span id="getter-sorthasotheranchor">**sortHasOtherAnchor**</span><br><code>boolean</code> | whether `rows.sort` names the anchor below another lane though the anchor draws first, as a sort written under another anchor does |
| <span id="getter-lanetreeholds">**laneTreeHolds**</span><br><code>boolean</code> | whether some rotation of the tree with the anchor first lists the lanes as `rows.sort` does. A sort none lists places the lanes itself, and the tree hides until the sort is reset; a genome lane sort written under another anchor bends to this one instead, so re-anchoring keeps the tree |
| <span id="getter-placedlanes">**placedLanes**</span><br><code>readonly string[]</code> | the lanes placed ahead of the rest: the tree's leaves, each genome's copies as `rows.sort` orders them, then the lanes it lacks as `rows.sort` lists them; `rows.sort` alone where no tree holds |
| <span id="getter-showtree">**showTree**</span><br><code>boolean</code> |  |
| <span id="getter-showbranchlength">**showBranchLength**</span><br><code>boolean</code> |  |
| <span id="getter-treeareawidth">**treeAreaWidth**</span><br><code>number</code> |  |
| <span id="getter-treereservepx">**treeReservePx**</span><br><code>number</code> | the px the key row leaves the tree when it wraps, read off the config alone: the tree drawn depends on the lanes, whose number depends on the key row's height |
| <span id="getter-laneselection">**laneSelection**</span><br><code>readonly string[] &#124; undefined</code> | undefined means every lane, and a hidden lane stays in force |
| <span id="getter-hiddenlanes">**hiddenLanes**</span><br><code>readonly string[]</code> |  |
| <span id="getter-piecesnamedinsettings">**piecesNamedInSettings**</span><br><code>readonly FiledPiece[]</code> | the pieces last filed on each contig that `rows`, the hidden lanes, a clade pick, the pins or a freeze names a piece of: all of them, or a piece filed afresh could take a name a setting holds for another |
| <span id="getter-fetchlaneselection">**fetchLaneSelection**</span><br><code>string[] &#124; undefined</code> | undefined unless the adapter declares its lanes, and lists each held genome under every name the session knows it by |
| <span id="getter-anchorlocstring">**anchorLocString**</span><br><code>string</code> |  |
| <span id="getter-declaredlanelabels">**declaredLaneLabels**</span><br><code>Map&lt;string, string&gt;</code> | keyed by `laneKey` |
| <span id="getter-rowlabels">**rowLabels**</span><br><code>Map&lt;string, string&gt;</code> | `rows.labels`, keyed by `laneKey` |
| <span id="getter-declaredlanecolors">**declaredLaneColors**</span><br><code>Map&lt;string, string&gt;</code> | the colors the source declares, the anchor's `anchorColor` among them, keyed by `laneKey` |
| <span id="getter-rowcolors">**rowColors**</span><br><code>Map&lt;string, string&gt;</code> | `rows.colors`, keyed by `laneKey` |
| <span id="getter-againstanchor">**againstAnchor**</span><br><code>string &#124; undefined</code> | the anchor's name in a lane's `vs` badge and the legend where the lanes read against it: its label beside copy lanes, which name their genome's label, else its assembly's display name |
| <span id="getter-ribbonindels">**ribbonIndels**</span><br><code>IndelsDrawing</code> | how `ribbons.indels` draws: unset, painted (`full`) for a source whose header sets `lanesReadAgainstAnchor` and as gaps (`matches`) for others |
| <span id="getter-ribbonkeyoptions">**ribbonKeyOptions**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ domain: string[]; hideUnlabelled: boolean; … }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ domain: string[]; hideUnlabelled: boolean; slotColor: string; names: string[]; title: string &#124; undefined; descending: boolean &#124; undefined; paint: SyntenyColorPaint; against: string &#124; undefined; repeats: boolean; graphNodes: boolean; }</code></pre></dialog></span> | what the ribbon key says of the ribbons, whatever draws them: the display and the tables add only how strongly they paint |
| <span id="getter-unalignedchosenlanes">**unalignedChosenLanes**</span><br><code>string[]</code> | the lanes `rows.kept` names that the held fetch answered for and placed nothing in; an unchosen lane placing nothing draws no row |
| <span id="getter-keyrows">**keyRows**</span><br><code>number</code> | the lines the key row takes: the marks every lane source draws alike, whose longest list is known before a draw (the anchor's line where the lanes are read against it, the ribbons' orientation, each indel color where `ribbons.indels` paints them, a mismatch and a lane's sequence), laid across the canvas. None where no lane is placed, so a pan that draws more or less moves no lane |
| <span id="getter-keybandpx">**keyBandPx**</span><br><code>number</code> | the band above the anchor lane the key row stands in, which no lane enters |
| <span id="getter-listedlanes">**listedLanes**</span><br><code>readonly string[]</code> | the track's genomes, then the lanes its source declares |
| <span id="getter-followinglanes">**followingLanes**</span><br><code>readonly string[]</code> | the lanes in the order they follow `placedLanes`: `rows.order`'s, then the other for a lane it leaves out |
| <span id="getter-orderedlanes">**orderedLanes**</span><br><code>string[]</code> | every lane the selection in force draws, in stack order, before an empty `rows.kept` cuts it to `laneCapacity`; a paralogy mate on the anchor assembly draws on its axis, not as a row |
| <span id="getter-lanecapacity">**laneCapacity**</span><br><code>number</code> | how many lanes besides the anchor the stack draws |
| <span id="getter-cappedgenomes">**cappedGenomes**</span><br><code>ReadonlySet&lt;string&gt;</code> | the genomes a capped stack draws: the first `laneCapacity` of `rows.spans`, then of `rows.sort`, then the track's, then the lanes the source declares, then any other, none hidden, so a pan never swaps the lanes drawn |
| <span id="getter-rowassemblies">**rowAssemblies**</span><br><code>string[]</code> | the mate lanes the stack draws: `orderedLanes`, cut to the `cappedGenomes` where `laneCapacity` leaves some out, a spanned lane the last to go |
| <span id="getter-lanespastcapacity">**lanesPastCapacity**</span><br><code>number</code> | the lanes an empty `rows.kept` leaves out past `laneCapacity` |
| <span id="getter-lanescrowded">**lanesCrowded**</span><br><code>boolean</code> | whether an empty `rows.kept` leaves lanes out, where a mate lane fetches no gene track its config does not name and draws no gene names |
| <span id="getter-laneuniverse">**laneUniverse**</span><br><code>LaneChoice[]</code> | the anchor is never a lane, and a lane past `laneCapacity` is offered unticked |
| <span id="getter-anchorspannotices">**anchorSpanNotices**</span><br><code>string[]</code> | where the anchor's `rows.spans` stretch is on no displayed region, which leaves every spanned row undrawn |
| <span id="getter-anchorrow">**anchorRow**</span><br><code>number</code> | the anchor's row in the stack: first, or among copy lanes after the lanes `placedLanes` lists before its assembly (`anchorRowOf`) |
| <span id="getter-laneorder">**laneOrder**</span><br><code>string[]</code> | every lane in the order it stacks, the anchor's included |
| <span id="getter-sortablelanes">**sortableLanes**</span><br><code>string[]</code> | the lanes `rows.sort` places, in stack order, the anchor's among copy lanes. A lane the window places nothing of stacks at the foot whatever the sort says |
| <span id="getter-pinsinforce">**pinsInForce**</span><br><code>LanePin[]</code> | the pins that hold under the anchor, each naming its lane as `rowAssemblies` spells it |
| <span id="getter-drawngenomes">**drawnGenomes**</span><br><code>ReadonlyMap&lt;string, string&gt;</code> | each drawn genome but the anchor's, as its lanes spell it, by its canonical name |
| <span id="getter-lanestructureorder">**laneStructureOrder**</span><br><code>string[]</code> | the drawn genomes ordered by structure over the window in view, for "Order lanes by structure", each standing for its copy or piece lanes |
| <span id="getter-lanestodescribe">**lanesToDescribe**</span><br><code>string[]</code> | the genomes the lanes draw that the session lacks, each once however many copy lanes it draws |
| <span id="getter-laneassemblyconfs">**laneAssemblyConfs**</span><br><code>Map&lt;string, Record&lt;string, unknown&gt;&gt;</code> |  |
| <span id="getter-hostnavigates">**hostNavigates**</span><br><code>boolean</code> | Whether the host is a linear view, which a lane's "Go to" moves. |
| <span id="getter-canreanchor">**canReanchor**</span><br><code>boolean</code> |  |
| <span id="getter-visiblebpspan">**visibleBpSpan**</span><br><code>number</code> | the bp the canvas spans: a lane's bpPerPx is this times its rung over `canvasWidthPx`, so the two read one width or every lane but the anchor is scaled against a box it doesn't fill |
| <span id="getter-stackbpperpx">**stackBpPerPx**</span><br><code>number</code> | the zoom the stack is laid out at, which a gesture draws through `viewScale` until a restamp |
| <span id="getter-windowgroups">**windowGroups**</span><br><code>{ shown: MultiWayGroup[]; fit: MultiWayGroup[]; }</code> | the groups the settled blocks meet, cut as `windowGroupsOn` cuts them |
| <span id="getter-visiblegroups">**visibleGroups**</span><br><code>MultiWayGroup[]</code> | uncut at the viewport edge, cut only at a displayed region's end |
| <span id="getter-fitgroups">**fitGroups**</span><br><code>MultiWayGroup[]</code> | the visible groups cut to the viewport, which each lane's frame fits |
| <span id="getter-stackbpspan">**stackBpSpan**</span><br><code>number</code> |  |
| <span id="getter-tickintervalbp">**tickIntervalBp**</span><br><code>number</code> |  |
| <span id="getter-stackgeometry">**stackGeometry**</span><br><code>LaneGeometry</code> | every lane's band, the anchor's first |
| <span id="getter-scrollcontentheight">**scrollContentHeight**</span><br><code>number</code> |  |
| <span id="getter-lanegenetracks">**laneGeneTracks**</span><br><code>Map&lt;string, AnyTrackConfig&gt;</code> | keyed by each lane's own spelling, not by `laneKey` |
| <span id="getter-drawnrows">**drawnRows**</span><br><code>{ name: string; }[]</code> | the lanes top to bottom, the anchor's included, as the tree's tips name them |
| <span id="getter-focusablerows">**focusableRows**</span><br><code>{ name: string; }[]</code> | the lanes a clade pick can hide: every one but the anchor |
| <span id="getter-effectiverowheight">**effectiveRowHeight**</span><br><code>number</code> | px from one lane's genes to the next lane's |
| <span id="getter-firstrowtop">**firstRowTop**</span><br><code>number</code> | the stack px the first lane's row starts at, its tip level with its genes |
| <span id="getter-treerows">**treeRows**</span><br><code>{ start: number; lanes: readonly string[]; }</code> | the lanes the tree draws beside: the first run that follows its leaves. A lane it does not name, or one the window places nothing of, stacks below them with no tip |
| <span id="getter-root">**root**</span><br><code>LaneTreeNode &#124; undefined</code> | the tree cut to `treeRows`, its leaves the lanes' own names, a genome drawing several lanes forking into them |
| <span id="getter-hierarchy">**hierarchy**</span><br><code>LaneTreeLayout &#124; undefined</code> | the tree placed beside its lanes, in stack px |
| <span id="getter-spatialindex">**spatialIndex**</span><br><code>TreeSpatialIndex &#124; undefined</code> |  |
| <span id="getter-treehasbranchlengths">**treeHasBranchLengths**</span><br><code>boolean</code> |  |
| <span id="getter-rowtree">**rowTree**</span><br><code>string &#124; undefined</code> | what the menu offers the tree's toggles on; undefined for a `rows.tree` that does not read |
| <span id="getter-treegutterpx">**treeGutterPx**</span><br><code>number</code> | px the tree takes off the left of the lanes, which their headers and the key start past; 0 with no tree drawn |
| <span id="getter-treerightedge">**treeRightEdge**</span><br><code>number</code> | the tree's right edge, its resize handle included, left of which no lane answers the pointer |
| <span id="getter-staletreehint">**staleTreeHint**</span><br><code>SidebarHint &#124; undefined</code> | said where the tree hides: for a `rows.sort` it cannot list, or leaves that do not name the lanes one to one. Nothing while fewer than two lanes have a leaf, as before the lanes load |
| <span id="getter-rowstopoffset">**rowsTopOffset**</span><br><code>number</code> | the tree starts at the track's top, over the key row's band too, which scrolls away with the lanes |
| <span id="getter-rowfocuslineheight">**rowFocusLineHeight**</span><br><code>number</code> |  |
| <span id="getter-rownarrowingclears">**rowNarrowingClears**</span><br><code>boolean</code> | whether the lanes chosen are still a clade picked off the tree, which "Show all rows" undoes; any later choice ends the pick |
| <span id="getter-svgsidebar">**svgSidebar**</span><br><code>SvgSidebarProps</code> | what the SVG export draws left of the lanes: the tree, whose lanes keep their own headers |
| <span id="getter-lanegenetrackentries">**laneGeneTrackEntries**</span><br><code>Map&lt;string, TrackConfigEntry&gt;</code> | each lane's gene track config as a hydrated track reads it, so a frozen entry's `displayDefaults` and retired display types count |
| <span id="getter-lanegeneadapters">**laneGeneAdapters**</span><br><code>Map&lt;string, Record&lt;string, unknown&gt;&gt;</code> |  |
| <span id="getter-scrollviewportheight">**scrollViewportHeight**</span><br><code>number</code> |  |
| <span id="getter-viewscale">**viewScale**</span><br><code>number</code> | how much the view has zoomed in since the stack was laid out |
| <span id="getter-viewmap">**viewMap**</span><br><code>LaneMap</code> | stack px `x` lands on screen at `scale * x + offset`: the zoom and the scroll since the stack was laid out |
| <span id="getter-stackstale">**stackStale**</span><br><code>boolean</code> | whether the screen shows stack px the stack did not lay out (`stackReach`), or a zoom has stretched it past `ZOOM_RESTAMP_FACTOR` |
| <span id="getter-anchorstage">**anchorStage**</span><br><code>AnchorStage</code> | the view at `stackBpPerPx`, laid out against `renderOriginPx`, as the lanes draw against it |
| <span id="getter-rowframes">**rowFrames**</span><br><code>Map&lt;string, RowFrame &#124; undefined&gt;</code> |  |
| <span id="getter-lanesfrozen">**lanesFrozen**</span><br><code>boolean</code> | true only while the view, on the anchor the lanes froze on, still shows part of the window they froze on |
| <span id="getter-frozendecisions">**frozenDecisions**</span><br><code>ReadonlyMap&lt;string, LaneDecision&gt;</code> | empty unless `lanesFrozen`; a decision a span made is not the reader's to keep once the span is gone |
| <span id="getter-lanesdecided">**lanesDecided**</span><br><code>boolean</code> | whether the lanes stand where the records and the view as they are now put them, which a landing or a settled view leaves behind until `setLaneFrames` has decided again |
| <span id="getter-anchorfetchregions">**anchorFetchRegions**</span><br><code>FetchRegion[]</code> |  |
| <span id="getter-anchorstripregions">**anchorStripRegions**</span><br><code>FetchRegion[]</code> | what the anchor's strips read, each visible region's as a mate lane's is, cut to the region displayed |
| <span id="getter-lanebpperpx">**laneBpPerPx**</span><br><code>ReadonlyMap&lt;string, number&gt;</code> | the zoom each lane is laid out at, which a gesture draws through `viewScale` until a restamp |
| <span id="getter-lanewindows">**laneWindows**</span><br><code>ReadonlyMap&lt;string, LaneWindow&gt;</code> | what each lane's dependent fetches ask for: the anchor's merged blocks, and each held, framed lane's window, a spanned lane's under its contig's canonical name, so records landing refetch nothing |
| <span id="getter-lanepairs">**lanePairs**</span><br><code>LanePair[]</code> |  |
| <span id="getter-anchorlessgroups">**anchorlessGroups**</span><br><code>PlacedGroup[]</code> |  |
| <span id="getter-lanegeneswindowspecs">**laneGenesWindowSpecs**</span><br><code>LaneGenesFetchSpec[]</code> | every framed lane's, near the screen or not; a lane scrolled off keeps the genes it holds under one of these |
| <span id="getter-lanegenesfetchspecs">**laneGenesFetchSpecs**</span><br><code>LaneGenesFetchSpec[]</code> | the anchor lane's, and each mate lane's near the screen, so genes for lanes further off fetch as they come near |
| <span id="getter-lanegroupsfetchspecs">**laneGroupsFetchSpecs**</span><br><code>LaneGroupsFetchSpec[]</code> | a gene table read on each mate lane's window, for the rows the anchor lacks; a star source indexes its anchor alone, so it has none to give |
| <span id="getter-firstrowonscreen">**firstRowOnScreen**</span><br><code>number</code> | the first lane whose band is on screen, so a scroll inside one band changes no layer |
| <span id="getter-lastrowonscreen">**lastRowOnScreen**</span><br><code>number</code> | the last lane whose band is on screen, which bounds the stack px a frame draws |
| <span id="getter-firstneargutterrow">**firstNearGutterRow**</span><br><code>number</code> | the first lane whose gutter below is on screen or within a screen of it, so a scroll that brings no gutter near changes no fetch spec |
| <span id="getter-lastneargutterrow">**lastNearGutterRow**</span><br><code>number</code> | the last lane whose gutter below is on screen or within a screen of it, which with `firstNearGutterRow` bounds a contiguous run |
| <span id="getter-nearscreenlanes">**nearScreenLanes**</span><br><code>ReadonlySet&lt;string&gt;</code> | the lanes either side of a gutter on screen or within a screen of it |
| <span id="getter-lanelinksfetchspecs">**laneLinksFetchSpecs**</span><br><code>LaneLinksFetchSpec[]</code> | one spec per adjacent mate-lane pair whose gutter is on screen or within a screen of it |
| <span id="getter-lanetracktemplates">**laneTrackTemplates**</span><br><code>(Record&lt;string, unknown&gt; &#124; undefined)[]</code> | each lane track's `fromSequence`, where its type computes from the reference (COMPUTES_FROM_REFERENCE), so each lane reads it through its own genome |
| <span id="getter-lanetracksources">**laneTrackSources**</span><br><code>Map&lt;string, LaneTrackSource&gt;[]</code> |  |
| <span id="getter-lanetracksfetchspecs">**laneTracksFetchSpecs**</span><br><code>LaneTrackFetchSpec[]</code> |  |
| <span id="getter-lanestack">**laneStack**</span><br><code>LaneStack</code> | the lanes laid across the canvas and a screen either side; has no lane genes, so a gene commit re-uploads no ribbon or tick |
| <span id="getter-lanemaps">**laneMaps**</span><br><code>ReadonlyMap&lt;number, LaneMap&gt;</code> | a lane's motion and slide, which `viewMap` then draws; a slide is in screen px, so it divides out the zoom the view map applies |
| <span id="getter-groupsoflane">**groupsOfLane**</span><br><code>Map&lt;string, MultiWayGroup[]&gt;</code> |  |
| <span id="getter-laneheaderrows">**laneHeaderRows**</span><br><code>LaneHeaderRow[]</code> |  |
| <span id="getter-pairlinks">**pairLinks**</span><br><code>ReadonlyMap&lt;string, LaneLinks&gt;</code> | the alignments the source answered for each adjacent mate-lane pair, keyed `upper\|lower`; a pair it has not answered draws nothing |
| <span id="getter-repeatnotice">**repeatNotice**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>"Some repeated sequence here has no ribbon. A ribbon joins one…</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>"Some repeated sequence here has no ribbon. A ribbon joins one copy; to match copy to copy, align the haplotype sequences." &#124; undefined</code></pre></dialog></span> | the line beside the key, where one side of a shown lane pair has repeated sequence without a ribbon; a pair with a spanned lane raises none |
| <span id="getter-svgcontrolsstrip">**svgControlsStrip**</span><br><code>SvgControlsStrip</code> | the key row's band as far as it shows above the scroll, which the SVG export leaves out, keying in a gutter of its own, unless it holds the line beside the key, which the export draws there |
| <span id="getter-nolanesnote">**noLanesNote**</span><br><code>{ y: number; text: string; } &#124; undefined</code> | where the stack says that no lane has sequence placed in the window: only on records fetched for this window and every lane the track names, whatever is hidden, counting the track's lanes where it names them |
| <span id="getter-loadinggutterys">**loadingGutterYs**</span><br><code>number[]</code> | the centre, in stack px, of each gutter whose lane pair was asked for and has not landed |
| <span id="getter-lanefetcherrors">**laneFetchErrors**</span><br><code>ReadonlyMap&lt;string, unknown&gt;</code> | the error each lane's gene, group or lane track fetch failed with, by lane |
| <span id="getter-failedgutters">**failedGutters**</span><br><code>{ y: number; error: unknown; }[]</code> | the centre, in stack px, of each gutter whose lane pair failed to load, with the error |
| <span id="getter-unheldgutters">**unheldGutters**</span><br><code>{ y: number; labels: string[]; }[]</code> | the centre, in stack px, of each gutter left empty because a lane's genome is not in the session and no plugin described it, with those lanes' labels |
| <span id="getter-lanestriptroubles">**laneStripTroubles**</span><br><code>LaneStripTrouble[]</code> | what keeps each strip from drawing all it was asked to, by entry and lane |
| <span id="getter-livenotices">**liveNotices**</span><br><code>string[]</code> | an anchor span off the displayed regions, a strip drawing less than it was asked to, and a `ribbons.filter` field no record carries, once every lane pair that could carry it has landed |
| <span id="getter-ribbongeometry">**ribbonGeometry**</span><br><code>RibbonGeometry</code> | in the stack's own px |
| <span id="getter-paintedindels">**paintedIndels**</span><br><code>readonly PaintedIndel[]</code> | each insertion and deletion shape the ribbons paint: the op, its lane, and its stretch on the lane and on the anchor, in bases and not cut to the screen. Between two runs of one alignment, cut apart at an op of 10 kb or more, it lists what is painted: all the skipped anchor bases as one entry and all the added ones as another, and not each op. For a graph's lanes it is one entry a change, by how many bases the lane has more or fewer there. Two fetch windows that overlap list a shape twice. Built with the drawing, so a check can hold what is painted to a file's own alignments without reading pixels. Empty while the records or the view have moved on and the lanes are not decided on them yet |
| <span id="getter-ribbonink">**ribbonInk**</span><br><code>{ colors: Set&lt;number&gt;; mismatches: boolean; indels: number; }</code> | the ribbon colors the settled window shows, which the key lists |
| <span id="getter-tickgeometry">**tickGeometry**</span><br><code>TickGeometry</code> |  |
| <span id="getter-bandcell">**bandCell**</span><br><code>MultiWayCell</code> |  |
| <span id="getter-anchortickxs">**anchorTickXs**</span><br><code>number[]</code> | px of the anchor's ticks across the displayed regions, over the reach the anchor's rule draws |
| <span id="getter-anchorrule">**anchorRule**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ cells: Map&lt;…&gt;; layer: GlyphLayer; … } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ cells: Map&lt;string, MultiWayCell&gt;; layer: GlyphLayer; side: AnchorLineSide &#124; undefined; } &#124; undefined</code></pre></dialog></span> | the anchor's axis beside each lane read against it, ticked where `axis.show` ticks the lanes |
| <span id="getter-lanecells">**laneCells**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ cells: Map&lt;…&gt;; boxNames: Map&lt;…&gt;; geneGroups: Map&lt;…&gt;; }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ cells: Map&lt;string, MultiWayCell&gt;; boxNames: Map&lt;string, NamedSpan[]&gt;; geneGroups: Map&lt;string, Map&lt;string, string&gt;&gt;; }</code></pre></dialog></span> | boxes before glyphs, so an in-order hit test finds a box over a gene |
| <span id="getter-laneglyphcells">**laneGlyphCells**</span><br><code>Map&lt;string, MultiWayCell&gt;</code> |  |
| <span id="getter-laneboxnames">**laneBoxNames**</span><br><code>Map&lt;string, NamedSpan[]&gt;</code> |  |
| <span id="getter-lanegenegroups">**laneGeneGroups**</span><br><code>Map&lt;string, Map&lt;string, string&gt;&gt;</code> | per lane, each drawn gene's group, keyed by feature id |
| <span id="getter-pinnedlabelgroups">**pinnedLabelGroups**</span><br><code>ReadonlySet&lt;string&gt;</code> |  |
| <span id="getter-genetextof">**geneTextOf**</span><br><code>(feature: Feature) =&gt; string &#124; undefined</code> |  |
| <span id="getter-genecolorscales">**geneColorScales**</span><br><code>ColorScale[]</code> | keys every lane, over the settled window, or the anchor lane alone where every lane's values are too many to list |
| <span id="getter-lanemarkentries">**laneMarkEntries**</span><br><code>{ entries: MarkEntry[]; offsets: number[]; }</code> | every lane track's marks end to end, as the mark list is built |
| <span id="getter-marklist">**markList**</span><br><code>Mark&lt;MultiWayCell, MultiWayRenderState&gt;[]</code> | the stack's marks and every lane track's, which the backend and the export draw |
| <span id="getter-lanetrackcolors">**laneTrackColors**</span><br><code>ColorSource[][]</code> | where each lane track's marks take their color from, one per mark, read the way the mark display reads its colors |
| <span id="getter-lanetracklegendsections">**laneTrackLegendSections**</span><br><code>MarkLegendSection[]</code> | the color keys of every lane track mark whose color is a scale, over every held lane's payload, at the marks' flat indices, as the mark display builds its own |
| <span id="getter-lanetrackplacements">**laneTrackPlacements**</span><br><code>LaneTrackPlacement[]</code> | each payload's region placed on its lane; a payload whose lane or contig no longer draws is left out |
| <span id="getter-settledstackpx">**settledStackPx**</span><br><code>readonly [number, number]</code> | the stack px the view shows once a move settles, which the lane tracks' y scales fold the values of |
| <span id="getter-selectedglyphhits">**selectedGlyphHits**</span><br><code>GlyphHit[][]</code> | the selected feature's glyph hits per row, which a pan leaves alone |
| <span id="getter-lanetrackcolorscales">**laneTrackColorScales**</span><br><code>(MarkColorScale &#124; undefined)[][]</code> | the ramp or threshold each lane track's bars paint numbers through, one per mark and undefined for a mark colored another way; a ramp's domain covers the values of every drawn lane, as `laneTrackDomains` does for y, so one value takes one color in all of them |
| <span id="getter-lanetrackscalesettings">**laneTrackScaleSettings**</span><br><code>LaneTrackScaleSetting[]</code> | each lane track's `encoding.y.scale` and `origin`, as written |
| <span id="getter-lanetrackscales">**laneTrackScales**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ domain: [number, number] &#124; undefined; … }[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ domain: [number, number] &#124; undefined; scaleType: MarkValueScaleType; symlogConstant: number; origin: number; rowCount: number; drawing: number[]; }[]</code></pre></dialog></span> | each lane track's y domain and row count, shared by every lane; undefined domain for one no drawn lane holds values for yet |
| <span id="getter-lanetracksstate">**laneTracksState**</span><br><code>LaneTracksState</code> | what the lane tracks' marks draw under, one scale per entry and, per flat mark index, its color scale, size and band |
| <span id="getter-lanetrackcells">**laneTrackCells**</span><br><code>{ cells: Map&lt;string, MultiWayCell&gt;; layers: LaneTrackLayer[]; }</code> |  |
| <span id="getter-namedcells">**namedCells**</span><br><code>ReadonlyMap&lt;string, MultiWayCell&gt;</code> |  |
| <span id="getter-namedlayers">**namedLayers**</span><br><code>MultiWayLayer[]</code> | back to front, bands first to cover the view's gridlines |
| <span id="getter-hoveredfeatureid">**hoveredFeatureId**</span><br><code>number</code> |  |
| <span id="getter-clickedfeatureid">**clickedFeatureId**</span><br><code>number</code> |  |
| <span id="getter-hoverink">**hoverInk**</span><br><code>HighlightRect[]</code> |  |
| <span id="getter-selectionink">**selectionInk**</span><br><code>HighlightRect[]</code> |  |
| <span id="getter-highlightstyle">**highlightStyle**</span><br><code>HighlightStyle</code> |  |
| <span id="getter-groundpalette">**groundPalette**</span><br><code>JBrowsePalette</code> |  |
| <span id="getter-lanestripnotes">**laneStripNotes**</span><br><code>LaneStripNote[]</code> | the words each blank strip prints in its own band, in stack px |
| <span id="getter-offscreenends">**offscreenEnds**</span><br><code>readonly OffscreenEnd[]</code> | the alignments a ribbon color by category marks at a lane's edge, since their other end is not in view. A gene-pair source marks its unelected matches instead, and lanes each read against the anchor have no edge of its to mark |
| <span id="getter-offscreenendboxes">**offscreenEndBoxes**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ color: number; key: string; x: number; y: number; … }[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ color: number; key: string; x: number; y: number; width: number; height: number; }[]</code></pre></dialog></span> |  |
| <span id="getter-colorscales">**colorScales**</span><br><code>ColorScale[]</code> |  |
| <span id="getter-lanetrackkey">**laneTrackKey**</span><br><code>ColorScale[]</code> | the strips' names in the order they stack, each with the range its values draw over, which is the one axis a strip has |
| <span id="getter-lanesequencescales">**laneSequenceScales**</span><br><code>ColorScale[]</code> | the key to an alignment lane's sequence bar |
| <span id="getter-keyrowscales">**keyRowScales**</span><br><code>ColorScale[]</code> | the scales the key row lists: the marks every lane source draws alike |
| <span id="getter-legendspec">**legendSpec**</span><br><code>LegendSpec</code> | the floating key: every scale the key row leaves out, the colors data picks, such as a gene's or a ribbon field's |
| <span id="getter-legendright">**legendRight**</span><br><code>number</code> |  |
| <span id="getter-legendtop">**legendTop**</span><br><code>number</code> | the anchor lane's foot, so the floating key sits in the gutter under it rather than over the genes every lane is read against |
| <span id="getter-outlinecells">**outlineCells**</span><br><code>ReadonlyMap&lt;string, MultiWayCell&gt;</code> |  |
| <span id="getter-rendercells">**renderCells**</span><br><code>ReadonlyMap&lt;number, MultiWayCell&gt;</code> | keyed by `sharedBackendKey` |
| <span id="getter-renderlayers">**renderLayers**</span><br><code>ReadonlyMap&lt;number, MultiWayLayer&gt;</code> | the layers of the lanes on screen, back to front, each outline immediately over the gutter it traces |
| <span id="getter-ribbonregions">**ribbonRegions**</span><br><code>ReadonlyMap&lt;number, SyntenyInstanceData&gt;</code> | in draw order |
| <span id="getter-ribbonlayerrows">**ribbonLayerRows**</span><br><code>ReadonlyMap&lt;number, readonly [number, number]&gt;</code> | the upper and lower row of each ribbon layer, keyed by `sharedBackendKey` |
| <span id="getter-ribbonpairs">**ribbonPairs**</span><br><code>ReadonlyMap&lt;number, readonly (RibbonPair &#124; undefined)[]&gt;</code> | `ribbonGeometry.pairs` keyed by `sharedBackendKey` |
| <span id="getter-renderstate">**renderState**</span><br><code>MultiWayRenderState</code> |  |
| <span id="getter-renderblocks">**renderBlocks**</span><br><code>RenderBlock[]</code> |  |
| <span id="getter-ribbonpickstate">**ribbonPickState**</span><br><code>SyntenyRenderState</code> |  |
| <span id="getter-ticksunelected">**ticksUnelected**</span><br><code>boolean</code> | whether lanes tick their unelected matches: a gene-pair source only |
| <span id="getter-unelectedlanes">**unelectedLanes**</span><br><code>UnelectedLane[]</code> | each lane's matches for the anchors in view that it draws no ribbon for, since they sit on a contig or block it did not elect |
| <span id="getter-shownunelectedlanes">**shownUnelectedLanes**</span><br><code>UnelectedLane[]</code> | the unelected lanes whose ticks the scrolled window shows |
| <span id="getter-animating">**animating**</span><br><code>boolean</code> |  |
| <span id="getter-lanefetches">**laneFetches**</span><br><code>{ state: LaneFetchState&lt;HeldLane&gt;; specs: LaneFetchSpec[]; }[]</code> |  |
| <span id="getter-lanelinkslanded">**laneLinksLanded**</span><br><code>boolean</code> | every near-screen lane pair holds its ribbons, landed or failed, or the anchor fetch they wait on failed |
| <span id="getter-awaitingdependentdata">**awaitingDependentData**</span><br><code>boolean</code> |  |
| <span id="getter-datasuperseded">**dataSuperseded**</span><br><code>boolean</code> |  |
| <span id="getter-hoveredfeature">**hoveredFeature**</span><br><code>Feature &#124; undefined</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>76 inherited getters from 11 models</summary>

From [LodTierInfoMixin](../lodtierinfomixin): <span id="getter-adapterheader">[`adapterHeader`](../lodtierinfomixin#getter-adapterheader)</span>, <span id="getter-lodtierinfo">[`lodTierInfo`](../lodtierinfomixin#getter-lodtierinfo)</span>

From [ColorWritesMixin](../colorwritesmixin): <span id="getter-writtencolor">[`writtenColor`](../colorwritesmixin#getter-writtencolor)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="getter-parkedcolor">[`parkedColor`](../parkedcolormixin#getter-parkedcolor)</span>, <span id="getter-parkedidentity">[`parkedIdentity`](../parkedcolormixin#getter-parkedidentity)</span>

From [LegendMixin](../legendmixin): <span id="getter-showlegend">[`showLegend`](../legendmixin#getter-showlegend)</span>, <span id="getter-showlegendinexport">[`showLegendInExport`](../legendmixin#getter-showlegendinexport)</span>, <span id="getter-haslegendkey">[`hasLegendKey`](../legendmixin#getter-haslegendkey)</span>, <span id="getter-keydrawnbyhost">[`keyDrawnByHost`](../legendmixin#getter-keydrawnbyhost)</span>

From [GlobalFetchMixin](../globalfetchmixin): <span id="getter-host">[`host`](../globalfetchmixin#getter-host)</span>, <span id="getter-canvaswidthpx">[`canvasWidthPx`](../globalfetchmixin#getter-canvaswidthpx)</span>, <span id="getter-staticblocksignature">[`staticBlockSignature`](../globalfetchmixin#getter-staticblocksignature)</span>, <span id="getter-dynamicblocksignature">[`dynamicBlockSignature`](../globalfetchmixin#getter-dynamicblocksignature)</span>, <span id="getter-viewportempty">[`viewportEmpty`](../globalfetchmixin#getter-viewportempty)</span>, <span id="getter-canrender">[`canRender`](../globalfetchmixin#getter-canrender)</span>, <span id="getter-renderscanvas">[`rendersCanvas`](../globalfetchmixin#getter-renderscanvas)</span>, <span id="getter-stalesettingsdrawn">[`staleSettingsDrawn`](../globalfetchmixin#getter-stalesettingsdrawn)</span>, <span id="getter-paintinert">[`paintInert`](../globalfetchmixin#getter-paintinert)</span>, <span id="getter-paintsuperseded">[`paintSuperseded`](../globalfetchmixin#getter-paintsuperseded)</span>, <span id="getter-svgready">[`svgReady`](../globalfetchmixin#getter-svgready)</span>, <span id="getter-datasettled">[`dataSettled`](../globalfetchmixin#getter-datasettled)</span>, <span id="getter-gateremeasurepending">[`gateRemeasurePending`](../globalfetchmixin#getter-gateremeasurepending)</span>, <span id="getter-displayphase">[`displayPhase`](../globalfetchmixin#getter-displayphase)</span>

From [KeyedFetchMixin](../keyedfetchmixin): <span id="getter-currentfetchkey">[`currentFetchKey`](../keyedfetchmixin#getter-currentfetchkey)</span>, <span id="getter-datacurrent">[`dataCurrent`](../keyedfetchmixin#getter-datacurrent)</span>

From [FetchMixin](../fetchmixin): <span id="getter-isloading">[`isLoading`](../fetchmixin#getter-isloading)</span>, <span id="getter-isloadingorcanceled">[`isLoadingOrCanceled`](../fetchmixin#getter-isloadingorcanceled)</span>, <span id="getter-fetchinert">[`fetchInert`](../fetchmixin#getter-fetchinert)</span>, <span id="getter-awaitingprerequisite">[`awaitingPrerequisite`](../fetchmixin#getter-awaitingprerequisite)</span>, <span id="getter-fetchheld">[`fetchHeld`](../fetchmixin#getter-fetchheld)</span>, <span id="getter-settingsfetchinputs">[`settingsFetchInputs`](../fetchmixin#getter-settingsfetchinputs)</span>

From [RenderLifecycleMixin](../renderlifecyclemixin): <span id="getter-painted">[`painted`](../renderlifecyclemixin#getter-painted)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="getter-gateenabled">[`gateEnabled`](../regiontoolargemixin#getter-gateenabled)</span>, <span id="getter-bytegateadapterconfig">[`byteGateAdapterConfig`](../regiontoolargemixin#getter-bytegateadapterconfig)</span>, <span id="getter-densitytoolarge">[`densityTooLarge`](../regiontoolargemixin#getter-densitytoolarge)</span>, <span id="getter-bytegateadapterpath">[`byteGateAdapterPath`](../regiontoolargemixin#getter-bytegateadapterpath)</span>, <span id="getter-adapterfetchsizelimit">[`adapterFetchSizeLimit`](../regiontoolargemixin#getter-adapterfetchsizelimit)</span>, <span id="getter-gateviewportspanbp">[`gateViewportSpanBp`](../regiontoolargemixin#getter-gateviewportspanbp)</span>, <span id="getter-gateviewport">[`gateViewport`](../regiontoolargemixin#getter-gateviewport)</span>, <span id="getter-configuredfetchsizelimit">[`configuredFetchSizeLimit`](../regiontoolargemixin#getter-configuredfetchsizelimit)</span>, <span id="getter-writtenfetchsizelimit">[`writtenFetchSizeLimit`](../regiontoolargemixin#getter-writtenfetchsizelimit)</span>, <span id="getter-configforceload">[`configForceLoad`](../regiontoolargemixin#getter-configforceload)</span>, <span id="getter-aboveforceloadfloor">[`aboveForceLoadFloor`](../regiontoolargemixin#getter-aboveforceloadfloor)</span>, <span id="getter-gateexempt">[`gateExempt`](../regiontoolargemixin#getter-gateexempt)</span>, <span id="getter-estimatedfetchbytes">[`estimatedFetchBytes`](../regiontoolargemixin#getter-estimatedfetchbytes)</span>, <span id="getter-gatebytelimit">[`gateByteLimit`](../regiontoolargemixin#getter-gatebytelimit)</span>, <span id="getter-gateactive">[`gateActive`](../regiontoolargemixin#getter-gateactive)</span>, <span id="getter-gatemeasurementstale">[`gateMeasurementStale`](../regiontoolargemixin#getter-gatemeasurementstale)</span>, <span id="getter-densitygateactive">[`densityGateActive`](../regiontoolargemixin#getter-densitygateactive)</span>, <span id="getter-toolargestatus">[`tooLargeStatus`](../regiontoolargemixin#getter-toolargestatus)</span>, <span id="getter-regiontoolarge">[`regionTooLarge`](../regiontoolargemixin#getter-regiontoolarge)</span>, <span id="getter-regiontoolargereason">[`regionTooLargeReason`](../regiontoolargemixin#getter-regiontoolargereason)</span>, <span id="getter-zoomcanreleasegate">[`zoomCanReleaseGate`](../regiontoolargemixin#getter-zoomcanreleasegate)</span>, <span id="getter-gateskipsmeasuredviewport">[`gateSkipsMeasuredViewport`](../regiontoolargemixin#getter-gateskipsmeasuredviewport)</span>

From [TrackHeightMixin](../trackheightmixin): <span id="getter-heldpanelheight">[`heldPanelHeight`](../trackheightmixin#getter-heldpanelheight)</span>, <span id="getter-configuredheight">[`configuredHeight`](../trackheightmixin#getter-configuredheight)</span>, <span id="getter-requestedheight">[`requestedHeight`](../trackheightmixin#getter-requestedheight)</span>, <span id="getter-allottedheight">[`allottedHeight`](../trackheightmixin#getter-allottedheight)</span>, <span id="getter-height">[`height`](../trackheightmixin#getter-height)</span>, <span id="getter-resizing">[`resizing`](../trackheightmixin#getter-resizing)</span>, <span id="getter-scrollableheight">[`scrollableHeight`](../trackheightmixin#getter-scrollableheight)</span>

From [BaseDisplay](../basedisplay): <span id="getter-parenttrack">[`parentTrack`](../basedisplay#getter-parenttrack)</span>, <span id="getter-selectedfeatureid">[`selectedFeatureId`](../basedisplay#getter-selectedfeatureid)</span>, <span id="getter-renderingcomponent">[`RenderingComponent`](../basedisplay#getter-renderingcomponent)</span>, <span id="getter-displayblurb">[`DisplayBlurb`](../basedisplay#getter-displayblurb)</span>, <span id="getter-adapterconfig">[`adapterConfig`](../basedisplay#getter-adapterconfig)</span>, <span id="getter-isminimized">[`isMinimized`](../basedisplay#getter-isminimized)</span>, <span id="getter-featurenoun">[`featureNoun`](../basedisplay#getter-featurenoun)</span>, <span id="getter-featurewidgettype">[`featureWidgetType`](../basedisplay#getter-featurewidgettype)</span>, <span id="getter-plotkeys">[`plotKeys`](../basedisplay#getter-plotkeys)</span>, <span id="getter-plot">[`plot`](../basedisplay#getter-plot)</span>, <span id="getter-confignotices">[`configNotices`](../basedisplay#getter-confignotices)</span>, <span id="getter-notices">[`notices`](../basedisplay#getter-notices)</span>, <span id="getter-cornernotices">[`cornerNotices`](../basedisplay#getter-cornernotices)</span>, <span id="getter-plotexamples">[`plotExamples`](../basedisplay#getter-plotexamples)</span>, <span id="getter-configdocsurl">[`configDocsUrl`](../basedisplay#getter-configdocsurl)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-lanefieldunder">**laneFieldUnder**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(setting) =&gt; "assembly" &#124; …</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(setting: "assembly" &#124; "auto" &#124; "piece" &#124; "refName") =&gt; "assembly" &#124; "piece" &#124; "refName"</code></pre></dialog></span> | what one lane is under a `rows.field` setting (`laneFieldOf`) |
| <span id="method-copyfiling">**copyFiling**</span><br><code>() =&gt; CopyLaneFiling</code> | how copy lanes file: `rows.kept` lifts the floor, a mate on its anchor's own contig files nowhere, and only the groups the settled viewport shows weigh against the floor |
| <span id="method-lanekey">**laneKey**</span><br><code>(lane: string) =&gt; string</code> | the canonical name, so two spellings of one lane share a key: a copy lane's assembly and refName each canonical, where the session holds its genome |
| <span id="method-lanespellings">**laneSpellings**</span><br><code>(lane: string) =&gt; string[]</code> | the lane's genome and every alias the session holds it under |
| <span id="method-namedlanetracks">**namedLaneTracks**</span><br><code>(entries: readonly string[], key: string) =&gt; AnyTrackConfig[]</code> | the tracks `entries` names for the lane keyed `key`, best first: plain ids, then `{assembly}` entries, each in entry order |
| <span id="method-isspannedlane">**isSpannedLane**</span><br><code>(lane: string) =&gt; boolean</code> | whether `rows.spans` holds a readable span for the lane, under any name the lane answers to |
| <span id="method-spannedornone">**spannedOrNone**</span><br><code>&lt;T&gt;(lane: string, read: () =&gt; readonly T[]) =&gt; readonly T[]</code> | `read()`, or nothing for a spanned lane: a span sets the row, so it opens no hole and states no change against the anchor |
| <span id="method-treekeepsapart">**treeKeepsApart**</span><br><code>(a: string, b: string) =&gt; boolean</code> | whether the tree keeps two neighbouring lanes in their order whatever `rows.sort` says: it stacks ahead of every lane it does not name. False among copy lanes, where parting a genome's copies hides the tree and `moveLanes` drops a move that parts none |
| <span id="method-rpcprops">**rpcProps**</span><br><code>() =&gt; { haplotypes: string[] &#124; undefined; }</code> | reads only user-controlled state, never a fetch's output, or it loops |
| <span id="method-holdsassembly">**holdsAssembly**</span><br><code>(lane: string) =&gt; boolean</code> |  |
| <span id="method-holdstemporarily">**holdsTemporarily**</span><br><code>(assemblyName: string) =&gt; boolean</code> |  |
| <span id="method-lacksassembly">**lacksAssembly**</span><br><code>(genome: string) =&gt; boolean</code> | whether a genome is not in the session and no plugin described it |
| <span id="method-lanelabel">**laneLabel**</span><br><code>(lane: string) =&gt; string</code> |  |
| <span id="method-lanecolor">**laneColor**</span><br><code>(assemblyName: string) =&gt; string &#124; undefined</code> | the color a lane's label bar draws, undefined for none |
| <span id="method-placelessof">**placelessOf**</span><br><code>(assemblyName: string) =&gt; Placeless &#124; undefined</code> | why a lane the window shows none of draws a row, or undefined where it draws none or a span sets it |
| <span id="method-defaultlanecount">**defaultLaneCount**</span><br><code>(count: number) =&gt; number</code> | how many of `count` lanes besides the anchor an empty `rows.kept` draws: all of them where they fit the height at the floor pitch, else as many as fit it unscrolled above the notice, up to eight, or more where more fit at twice the floor pitch (`defaultLaneCount`) |
| <span id="method-loadedcontigof">**loadedContigOf**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(lane: string, refName: string) =&gt; {…} &#124; null &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(lane: string, refName: string) =&gt; { start: number; end: number; } &#124; null &#124; undefined</code></pre></dialog></span> | a lane's contig as its loaded assembly holds it, null where the loaded assembly has no such contig, undefined until it loads or where the session does not hold it |
| <span id="method-rowproblemsof">**rowProblemsOf**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(conf, inFile?) =&gt; string[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(conf: AnyConfigurationModel, inFile?: (lane: string) =&gt; boolean) =&gt; string[]</code></pre></dialog></span> | each `rows` setting of `conf` that cannot draw as written: a `rows.tree` that does not read, and each `rows.spans` value `rowSpanProblems` names, a lane name `inFile` answers to being known |
| <span id="method-configproblemsof">**configProblemsOf**</span><br><code>(conf: AnyConfigurationModel) =&gt; string[]</code> | the schema's rules, a gene color or name whose `jexl:` does not compile, each `rows` setting that cannot draw as written (`rowProblemsOf`), then what no strip or gene row can draw |
| <span id="method-lanestructure">**laneStructure**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(shown: readonly RefSpan[]) =&gt; { profiles: Map&lt;…&gt;; … }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(shown: readonly RefSpan[]) =&gt; { profiles: Map&lt;string, Float64Array&lt;ArrayBufferLike&gt;&gt;; order: string[]; }</code></pre></dialog></span> | every fetched lane chained by its structure over `shown`, the drawn ones first of all (`structureOrder`), with the profiles that order reads (`laneProfiles`). Lanes alike there follow the chain over all that was fetched, which tells apart strains that part only off screen, and then the track's list |
| <span id="method-lanetakesfallbackgenes">**laneTakesFallbackGenes**</span><br><code>(lane: string) =&gt; boolean</code> | whether a lane with no gene track named for it fetches its genome's best annotation track: the anchor always, a mate while the stack is not `lanesCrowded` |
| <span id="method-svgsidebarwidth">**svgSidebarWidth**</span><br><code>() =&gt; number</code> | px the SVG export reserves left of the track |
| <span id="method-laneselectiontrackid">**laneSelectionTrackId**</span><br><code>(assemblyName: string) =&gt; string</code> | the track a lane gene's selection names: the lane's gene track, or one per lane under this display where a described genome brings the genes |
| <span id="method-anchorreversedat">**anchorReversedAt**</span><br><code>(coord: AnchorCoord) =&gt; boolean</code> | whether the displayed region holding an anchor coord is reversed |
| <span id="method-anchorstageat">**anchorStageAt**</span><br><code>(originPx: number, bpPerPx: number) =&gt; AnchorStage</code> | the view at `bpPerPx`, laid out against `originPx`, as the lanes decide against it |
| <span id="method-laneframeof">**laneFrameOf**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(decision: LaneDecision, assemblyName: string) =&gt; RowFrame &#124; …</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(decision: LaneDecision, assemblyName: string) =&gt; RowFrame &#124; undefined</code></pre></dialog></span> | undefined once the pivot is off the displayed regions |
| <span id="method-settledlanedecisions">**settledLaneDecisions**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>({ previous, frozen, }: {…}) =&gt; Map&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>({ previous, frozen, }: { previous: ReadonlyMap&lt;string, LaneDecision &#124; undefined&gt;; frozen: ReadonlyMap&lt;string, LaneDecision&gt;; }) =&gt; Map&lt;string, LaneDecision &#124; undefined&gt;</code></pre></dialog></span> | at the settled view, as `fitGroups` are cut to it: which group is the pivot and what the hold test counts are judged in it. A lane in `frozen` keeps its frozen decision, and a spanned lane its `rowSpanDecisions` one, which the lane below votes against as it would a frozen one |
| <span id="method-statedlanechanges">**statedLaneChanges**</span><br><code>(assemblyName: string, refName: string) =&gt; LaneChange[]</code> | the changes a lane's header states, led by those read on the strand it is drawn on. Inversions alone where the lane can have more than was read: off an indexed file, which holds whole genomes and whose coarse tier folds the bases beside a gap, and where a record passes over the whole window |
| <span id="method-lanematchedof">**laneMatchedOf**</span><br><code>(lane: Lane) =&gt; { start: number; end: number; } &#124; undefined</code> | the stretch of a lane's contig from the first to the last base its records match to the settled window, inside its frame; a gene lane's frame. A spanned row's header states its span instead |
| <span id="method-shownchangesof">**shownChangesOf**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(lane: Pick&lt;…&gt;) =&gt; LaneChange[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(lane: Pick&lt;Lane, "assemblyName" &#124; "canon" &#124; "frame"&gt;) =&gt; LaneChange[]</code></pre></dialog></span> | the changes a lane's header chip names, largest first |
| <span id="method-guttery">**gutterY**</span><br><code>(row: number) =&gt; number &#124; undefined</code> | the centre, in stack px, of the gutter under the lane at `row` |
| <span id="method-bandcellon">**bandCellOn**</span><br><code>(page: string, width: number) =&gt; MultiWayCell</code> | the lanes' bands across `width` px of `page`, which an SVG export draws at its own width, the view's, on its own theme's page |
| <span id="method-lanegenelabels">**laneGeneLabels**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(fontFamily, pinnedGroups?, screenStartPx?) =&gt; PlacedLaneLabel[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(fontFamily: string &#124; undefined, pinnedGroups?: ReadonlySet&lt;string&gt;, screenStartPx?: number) =&gt; PlacedLaneLabel[]</code></pre></dialog></span> | placed in the stack's px, each name whole right of `screenStartPx` |
| <span id="method-coloredlayersof">**coloredLayersOf**</span><br><code>(held: HeldLaneTrack) =&gt; EncodedChannels[]</code> | a held payload's layers, each colored as its mark declares |
| <span id="method-lanemarkshows">**laneMarkShows**</span><br><code>(index: number) =&gt; boolean</code> | whether any lane's zoom is in the range a strip's mark draws at, by the mark's flat index |
| <span id="method-lanetrackbpperpxof">**laneTrackBpPerPxOf**</span><br><code>(assemblyName: string) =&gt; number</code> | the zoom a lane's window draws at, which its marks' zoom ranges gate on |
| <span id="method-offscreenendboxeson">**offscreenEndBoxesOn**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(maps: Pick&lt;…&gt;, width: number) =&gt; { color: number; … }[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(maps: Pick&lt;MultiWayRenderState, "laneMaps" &#124; "viewMap"&gt;, width: number) =&gt; { color: number; key: string; x: number; y: number; width: number; height: number; }[]</code></pre></dialog></span> | the boxes of `offscreenEnds` the scrolled window shows, in content px, under a render state's maps: the export's rests every lane |
| <span id="method-pickribbonat">**pickRibbonAt**</span><br><code>(x: number, y: number) =&gt; SyntenyPickResult &#124; undefined</code> | `x` and `y` are container-relative; the topmost ribbon wins |
| <span id="method-unelectedhitat">**unelectedHitAt**</span><br><code>(x: number, y: number) =&gt; HoverTarget &#124; undefined</code> | `x` and `y` are container-relative |
| <span id="method-slidablelaneat">**slidableLaneAt**</span><br><code>(y: number) =&gt; string &#124; undefined</code> | `y` is container-relative; undefined unless the lanes are frozen, and over a spanned lane |
| <span id="method-lanetrackhitat">**laneTrackHitAt**</span><br><code>(x: number, y: number) =&gt; LaneTrackHover &#124; undefined</code> | the lane track mark instance under container-relative `x`, `y`, through the mark display's hit test over the strip it is in |
| <span id="method-hittest">**hitTest**</span><br><code>(x: number, y: number) =&gt; HoverTarget &#124; undefined</code> | `x` and `y` are container-relative |
| <span id="method-offscreenendhitat">**offscreenEndHitAt**</span><br><code>(x: number, y: number) =&gt; HoverTarget &#124; undefined</code> | `x` and `y` are container-relative |
| <span id="method-lanehitat">**laneHitAt**</span><br><code>(x: number, y: number) =&gt; HoverTarget &#124; undefined</code> | `x` and `y` are container-relative |
| <span id="method-contextmenuitems">**contextMenuItems**</span><br><code>() =&gt; MenuItem[]</code> |  |
| <span id="method-trackmenuitems">**trackMenuItems**</span><br><code>() =&gt; MenuItem[]</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>11 inherited methods from 4 models</summary>

From [ParkedColorMixin](../parkedcolormixin): <span id="method-parkedcolorof">[`parkedColorOf`](../parkedcolormixin#method-parkedcolorof)</span>

From [LegendMixin](../legendmixin): <span id="method-colorscalesin">[`colorScalesIn`](../legendmixin#method-colorscalesin)</span>, <span id="method-legendspecin">[`legendSpecIn`](../legendmixin#method-legendspecin)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="method-gatefetchstate">[`gateFetchState`](../regiontoolargemixin#method-gatefetchstate)</span>, <span id="method-resolvedbytelimit">[`resolvedByteLimit`](../regiontoolargemixin#method-resolvedbytelimit)</span>

From [BaseDisplay](../basedisplay): <span id="method-renderingprops">[`renderingProps`](../basedisplay#method-renderingprops)</span>, <span id="method-exportcandidates">[`exportCandidates`](../basedisplay#method-exportcandidates)</span>, <span id="method-exportedfeatures">[`exportedFeatures`](../basedisplay#method-exportedfeatures)</span>, <span id="method-liftplot">[`liftPlot`](../basedisplay#method-liftplot)</span>, <span id="method-plotproblems">[`plotProblems`](../basedisplay#method-plotproblems)</span>, <span id="method-plotwrites">[`plotWrites`](../basedisplay#method-plotwrites)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setfeatures">**setFeatures**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(features, anchor?, lanes?, ops?, skippers?, …) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(features: Feature[], anchor?: string, lanes?: string[], ops?: AlignmentOpsById, skippers?: readonly string[], assemblyGaps?: readonly AssemblyGap[], gapsBeside?: GapsBesideById) =&gt; void</code></pre></dialog></span> |  |
| <span id="action-cleardisplayspecificdata">**clearDisplaySpecificData**</span><br><code>() =&gt; void</code> | `GlobalFetchMixin`'s hook: the ortholog records were fetched for the old displayed regions. The lane fetches stay, each held under the key its own window stamps. |
| <span id="action-setfiledpieces">**setFiledPieces**</span><br><code>(pieces: readonly FiledPiece[]) =&gt; void</code> |  |
| <span id="action-setnamedpieces">**setNamedPieces**</span><br><code>(pieces: readonly FiledPiece[] &#124; undefined) =&gt; void</code> |  |
| <span id="action-begindescribinglanes">**beginDescribingLanes**</span><br><code>(names: string[]) =&gt; void</code> |  |
| <span id="action-enddescribinglanes">**endDescribingLanes**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(names: string[], descriptions: Record&lt;…&gt;) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(names: string[], descriptions: Record&lt;string, AssemblyDescription&gt;) =&gt; void</code></pre></dialog></span> |  |
| <span id="action-forgetundescribedlanes">**forgetUndescribedLanes**</span><br><code>() =&gt; void</code> |  |
| <span id="action-setlanegenes">**setLaneGenes**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(fetched, specs, anchor, kept?) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(fetched: ReadonlyMap&lt;string, HeldLaneGenes&gt;, specs: LaneFetchSpec[], anchor: string, kept?: readonly LaneFetchSpec[]) =&gt; void</code></pre></dialog></span> | `specs` are the lanes current as the run lands, `anchor` the one the run was issued under, and `kept` the lanes further off whose genes stay while their window does |
| <span id="action-setlanetrackdata">**setLaneTrackData**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(fetched, specs, anchor) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(fetched: ReadonlyMap&lt;string, HeldLaneTrack&gt;, specs: LaneFetchSpec[], anchor: string) =&gt; void</code></pre></dialog></span> |  |
| <span id="action-setlanelinks">**setLaneLinks**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(fetched, specs, anchor) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(fetched: ReadonlyMap&lt;string, HeldLaneLinks&gt;, specs: LaneFetchSpec[], anchor: string) =&gt; void</code></pre></dialog></span> |  |
| <span id="action-setlanegroups">**setLaneGroups**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(fetched, specs, anchor) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(fetched: ReadonlyMap&lt;string, HeldLaneGroups&gt;, specs: LaneFetchSpec[], anchor: string) =&gt; void</code></pre></dialog></span> |  |
| <span id="action-retryfailedlanes">**retryFailedLanes**</span><br><code>() =&gt; void</code> |  |
| <span id="action-setselectedlanes">**setSelectedLanes**</span><br><code>(names: readonly string[] &#124; undefined) =&gt; void</code> | writes `rows.kept`; undefined restores `configuredLanes`, or every lane |
| <span id="action-setlanefield">**setLaneField**</span><br><code>(field: "assembly" &#124; "auto" &#124; "piece" &#124; "refName") =&gt; void</code> | writes `rows.field`: a lane per genome, or per copy of the window |
| <span id="action-setribboncolorfield">**setRibbonColorField**</span><br><code>(field: string &#124; undefined) =&gt; void</code> |  |
| <span id="action-setdomain">**setDomain**</span><br><code>(domain: string[]) =&gt; void</code> | takes the whole pinned order, empty meaning `rows.order`'s; merge a partial one with `mergeDomain` first |
| <span id="action-sethideunlabelled">**setHideUnlabelled**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-setinterpolate">**setInterpolate**</span><br><code>(interpolate: "bump" &#124; "linear") =&gt; void</code> |  |
| <span id="action-setshowlaneticks">**setShowLaneTicks**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-setoffscreendrawn">**setOffscreenDrawn**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-setinlinelanenames">**setInlineLaneNames**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-setshowgenelabels">**setShowGeneLabels**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-setresolution">**setResolution**</span><br><code>(mode: LodMode) =&gt; void</code> |  |
| <span id="action-setopacity">**setOpacity**</span><br><code>(value: number) =&gt; void</code> | the Opacity slider: the constant, or under a field its range scaled so its most opaque end equals `value` |
| <span id="action-holdlaneorder">**holdLaneOrder**</span><br><code>(regions: FetchRegion[], shown: readonly RefSpan[]) =&gt; void</code> | runs when the anchor fetch for `regions` completes, with the stretches the view shows then. The structure order is worked out again once a fetch leaves the window it was worked out on or asks for other lanes, and moves the lanes only where that joins more of what is on screen (`REORDER_GAIN`). It is held whatever `rows.order` says, for the lanes the track does not list and for a switch to it |
| <span id="action-setlanepercopy">**setLanePerCopy**</span><br><code>(flag: boolean) =&gt; void</code> | writes `rows.field` for a lane per copy of the window, or back to the track's own setting, or genome lanes where that draws copies itself |
| <span id="action-chooselanes">**chooseLanes**</span><br><code>(names: string[]) =&gt; void</code> |  |
| <span id="action-hidelane">**hideLane**</span><br><code>(assemblyName: string) =&gt; void</code> |  |
| <span id="action-showlane">**showLane**</span><br><code>(assemblyName: string) =&gt; void</code> |  |
| <span id="action-showhiddenlanes">**showHiddenLanes**</span><br><code>() =&gt; void</code> |  |
| <span id="action-setlanecolor">**setLaneColor**</span><br><code>(assemblyName: string, color: string &#124; undefined) =&gt; void</code> | pins `rows.colors` for the lane, replacing an entry under any other spelling of it; undefined drops the pin, so the source's color shows |
| <span id="action-openlanecolordialog">**openLaneColorDialog**</span><br><code>(assemblyName: string) =&gt; void</code> |  |
| <span id="action-openlaneselection">**openLaneSelection**</span><br><code>() =&gt; void</code> |  |
| <span id="action-movelanes">**moveLanes**</span><br><code>(moved: readonly string[]) =&gt; void</code> | writes the `rows.sort` that stacks the lanes as `moved`, the anchor first where it is not among them. An order the lanes do not take, such as one lifting a lane the window places nothing of, writes nothing |
| <span id="action-setshowtree">**setShowTree**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-setshowbranchlength">**setShowBranchLength**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-settreeareawidth">**setTreeAreaWidth**</span><br><code>(width: number) =&gt; void</code> |  |
| <span id="action-sethoveredtreenode">**setHoveredTreeNode**</span><br><code>(node?: HoveredTreeNode) =&gt; void</code> |  |
| <span id="action-settreecanvasref">**setTreeCanvasRef**</span><br><code>(ref: HTMLCanvasElement &#124; null) =&gt; void</code> |  |
| <span id="action-setmouseovercanvasref">**setMouseoverCanvasRef**</span><br><code>(ref: HTMLCanvasElement &#124; null) =&gt; void</code> |  |
| <span id="action-setrowfocus">**setRowFocus**</span><br><code>(names?: readonly string[]) =&gt; void</code> | draws the lanes of a clade picked off the tree, writing `rows.kept`; the anchor draws whatever the clade. With no names, `showAllRows` |
| <span id="action-showallrows">**showAllRows**</span><br><code>() =&gt; void</code> | the lanes drawn before a clade was picked |
| <span id="action-setlanesfrozen">**setLanesFrozen**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-realignlane">**realignLane**</span><br><code>(assemblyName: string) =&gt; void</code> |  |
| <span id="action-nudgelane">**nudgeLane**</span><br><code>(assemblyName: string, dxPx: number) =&gt; void</code> | slides a mate lane `dxPx` screen px, only while the lanes are frozen |
| <span id="action-setlanedragpx">**setLaneDragPx**</span><br><code>(assemblyName: string, dxPx: number) =&gt; void</code> |  |
| <span id="action-endlanedrag">**endLaneDrag**</span><br><code>(assemblyName: string) =&gt; void</code> |  |
| <span id="action-pinlane">**pinLane**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(assemblyName: string, pin: Omit&lt;…&gt; &#124; undefined) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(assemblyName: string, pin: Omit&lt;LanePlacePin, "lane"&gt; &#124; undefined) =&gt; void</code></pre></dialog></span> | a contig, or a block on it; `undefined` lets the lane choose again |
| <span id="action-fliplane">**flipLane**</span><br><code>(assemblyName: string) =&gt; void</code> |  |
| <span id="action-unpinlaneflip">**unpinLaneFlip**</span><br><code>(assemblyName: string) =&gt; void</code> |  |
| <span id="action-restamporigin">**restampOrigin**</span><br><code>() =&gt; void</code> | lays the lanes out against where the view is now and at its zoom; a lane's drawn position does not depend on the stamp, only what the stack clips to and how far a gesture stretches it do |
| <span id="action-setlaneframes">**setLaneFrames**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(decisions: Map&lt;…&gt;, from?: Map&lt;…&gt;) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(decisions: Map&lt;string, LaneDecision &#124; undefined&gt;, from?: Map&lt;string, LaneDecision &#124; undefined&gt;) =&gt; void</code></pre></dialog></span> | stamps the view as it is now (`restampOrigin`) when the settled view moved or the decisions changed, so a fetch landing mid-pan builds no extra stack |
| <span id="action-advanceanimation">**advanceAnimation**</span><br><code>(nowMs: number) =&gt; void</code> |  |
| <span id="action-endanimation">**endAnimation**</span><br><code>() =&gt; void</code> |  |
| <span id="action-setribboncolorvalue">**setRibbonColorValue**</span><br><code>(value: string &#124; undefined) =&gt; void</code> | Paint every ribbon `value`, undefined returning to the strand colors. |
| <span id="action-openribbonsolidcolordialog">**openRibbonSolidColorDialog**</span><br><code>() =&gt; void</code> | the picker the ribbon Color by's Solid color... opens |
| <span id="action-opensolidcolordialog">**openSolidColorDialog**</span><br><code>() =&gt; void</code> | the picker the gene Color by's Solid color... opens |
| <span id="action-holdreleasedlane">**holdReleasedLane**</span><br><code>(assemblyName: string) =&gt; void</code> | holds a lane's temporary assembly again, after the new view it was released to failed to open |
| <span id="action-selectfeature">**selectFeature**</span><br><code>(feature: Feature, sourceTrackId?: string) =&gt; void</code> |  |
| <span id="action-selecttarget">**selectTarget**</span><br><code>({ feature, trackId, geneLane }: HoverTarget) =&gt; void</code> | opens a target's details, a lane gene's with every transcript it has |
| <span id="action-openinnewview">**openInNewView**</span><br><code>(lane: string, loc: string) =&gt; void</code> |  |
| <span id="action-zoomto">**zoomTo**</span><br><code>(loc: string) =&gt; void</code> |  |
| <span id="action-reanchor">**reanchor**</span><br><code>(lane: string, loc: string) =&gt; void</code> |  |
| <span id="action-sethovertarget">**setHoverTarget**</span><br><code>(target: HoverTarget &#124; undefined) =&gt; void</code> |  |
| <span id="action-startrenderingbackend">**startRenderingBackend**</span><br><code>(backend: MultiWayRenderingBackend) =&gt; void</code> |  |
| <span id="action-setpointer">**setPointer**</span><br><code>(state?: MouseState) =&gt; void</code> |  |
| <span id="action-clearhoveredfeature">**clearHoveredFeature**</span><br><code>() =&gt; void</code> |  |
| <span id="action-selecthovered">**selectHovered**</span><br><code>() =&gt; void</code> |  |
| <span id="action-rendersvg">**renderSvg**</span><br><code>(opts?: ExportSvgDisplayOptions) =&gt; Promise&lt;ReactNode&gt;</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>47 inherited actions from 12 models</summary>

From [ContextMenuMixin](../contextmenumixin): <span id="action-opencontextmenu">[`openContextMenu`](../contextmenumixin#action-opencontextmenu)</span>, <span id="action-closecontextmenu">[`closeContextMenu`](../contextmenumixin#action-closecontextmenu)</span>

From [LodTierInfoMixin](../lodtierinfomixin): <span id="action-setadapterheader">[`setAdapterHeader`](../lodtierinfomixin#action-setadapterheader)</span>

From [ColorWritesMixin](../colorwritesmixin): <span id="action-colorbyfield">[`colorByField`](../colorwritesmixin#action-colorbyfield)</span>, <span id="action-setcolorvalue">[`setColorValue`](../colorwritesmixin#action-setcolorvalue)</span>, <span id="action-colorbyidentity">[`colorByIdentity`](../colorwritesmixin#action-colorbyidentity)</span>, <span id="action-colorbyscheme">[`colorByScheme`](../colorwritesmixin#action-colorbyscheme)</span>, <span id="action-pickdefaultcolor">[`pickDefaultColor`](../colorwritesmixin#action-pickdefaultcolor)</span>, <span id="action-picksolidcolor">[`pickSolidColor`](../colorwritesmixin#action-picksolidcolor)</span>

From [ParkedColorMixin](../parkedcolormixin): <span id="action-parkcolor">[`parkColor`](../parkedcolormixin#action-parkcolor)</span>, <span id="action-unparkcolor">[`unparkColor`](../parkedcolormixin#action-unparkcolor)</span>

From [LegendMixin](../legendmixin): <span id="action-setshowlegend">[`setShowLegend`](../legendmixin#action-setshowlegend)</span>, <span id="action-dismisslegendsection">[`dismissLegendSection`](../legendmixin#action-dismisslegendsection)</span>

From [GlobalFetchMixin](../globalfetchmixin): <span id="action-clearfordisplayedregions">[`clearForDisplayedRegions`](../globalfetchmixin#action-clearfordisplayedregions)</span>

From [KeyedFetchMixin](../keyedfetchmixin): <span id="action-commitfetchresult">[`commitFetchResult`](../keyedfetchmixin#action-commitfetchresult)</span>, <span id="action-reload">[`reload`](../keyedfetchmixin#action-reload)</span>

From [FetchMixin](../fetchmixin): <span id="action-seterror">[`setError`](../fetchmixin#action-seterror)</span>, <span id="action-setstatusmessage">[`setStatusMessage`](../fetchmixin#action-setstatusmessage)</span>, <span id="action-stopactivefetch">[`stopActiveFetch`](../fetchmixin#action-stopactivefetch)</span>, <span id="action-openstatusstream">[`openStatusStream`](../fetchmixin#action-openstatusstream)</span>, <span id="action-cancelfetch">[`cancelFetch`](../fetchmixin#action-cancelfetch)</span>, <span id="action-cancelfetchbyuser">[`cancelFetchByUser`](../fetchmixin#action-cancelfetchbyuser)</span>, <span id="action-beforedestroy">[`beforeDestroy`](../fetchmixin#action-beforedestroy)</span>, <span id="action-beginfetch">[`beginFetch`](../fetchmixin#action-beginfetch)</span>, <span id="action-endfetch">[`endFetch`](../fetchmixin#action-endfetch)</span>, <span id="action-lapseheldfetch">[`lapseHeldFetch`](../fetchmixin#action-lapseheldfetch)</span>, <span id="action-runfetch">[`runFetch`](../fetchmixin#action-runfetch)</span>

From [RenderLifecycleMixin](../renderlifecyclemixin): <span id="action-markcanvasdrawn">[`markCanvasDrawn`](../renderlifecyclemixin#action-markcanvasdrawn)</span>, <span id="action-resetcanvasdrawn">[`resetCanvasDrawn`](../renderlifecyclemixin#action-resetcanvasdrawn)</span>, <span id="action-stoprenderingbackend">[`stopRenderingBackend`](../renderlifecyclemixin#action-stoprenderingbackend)</span>, <span id="action-rendernow">[`renderNow`](../renderlifecyclemixin#action-rendernow)</span>, <span id="action-setoffscreen">[`setOffScreen`](../renderlifecyclemixin#action-setoffscreen)</span>, <span id="action-setrendererror">[`setRenderError`](../renderlifecyclemixin#action-setrendererror)</span>, <span id="action-attachrenderingbackend">[`attachRenderingBackend`](../renderlifecyclemixin#action-attachrenderingbackend)</span>

From [RegionTooLargeMixin](../regiontoolargemixin): <span id="action-clearbyteestimate">[`clearByteEstimate`](../regiontoolargemixin#action-clearbyteestimate)</span>, <span id="action-cleargatemeasurements">[`clearGateMeasurements`](../regiontoolargemixin#action-cleargatemeasurements)</span>, <span id="action-setforceloadtrack">[`setForceLoadTrack`](../regiontoolargemixin#action-setforceloadtrack)</span>, <span id="action-commitfetchbytes">[`commitFetchBytes`](../regiontoolargemixin#action-commitfetchbytes)</span>, <span id="action-forceload">[`forceLoad`](../regiontoolargemixin#action-forceload)</span>

From [TrackHeightMixin](../trackheightmixin): <span id="action-setscrolltop">[`setScrollTop`](../trackheightmixin#action-setscrolltop)</span>, <span id="action-sethostheight">[`setHostHeight`](../trackheightmixin#action-sethostheight)</span>, <span id="action-setpanelheight">[`setPanelHeight`](../trackheightmixin#action-setpanelheight)</span>, <span id="action-setheight">[`setHeight`](../trackheightmixin#action-setheight)</span>, <span id="action-resizeheight">[`resizeHeight`](../trackheightmixin#action-resizeheight)</span>, <span id="action-applydisplaysettings">[`applyDisplaySettings`](../trackheightmixin#action-applydisplaysettings)</span>, <span id="action-expandtocontentheight">[`expandToContentHeight`](../trackheightmixin#action-expandtocontentheight)</span>

From [BaseDisplay](../basedisplay): <span id="action-applyplot">[`applyPlot`](../basedisplay#action-applyplot)</span>

</details>
