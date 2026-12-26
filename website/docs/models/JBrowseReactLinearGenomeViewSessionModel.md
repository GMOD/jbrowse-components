---
id: jbrowsereactlineargenomeviewsessionmodel
title: JBrowseReactLinearGenomeViewSessionModel
description: "The shared EmbeddedSessionMixin plus this product's tracks mixin, its single LinearGenomeView, and disableAddTracks, which is a root prop rather than a session one."
sidebar_label: Session -> JBrowseReactLinearGenomeViewSessionModel
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. [View source](https://github.com/GMOD/jbrowse-components/blob/main/products/jbrowse-react-linear-genome-view/src/createModel/createSessionModel.ts).

The shared EmbeddedSessionMixin plus this product's tracks mixin, its
single LinearGenomeView, and `disableAddTracks`, which is a root prop rather
than a session one. The mixin and the view are spelled out here rather than
passed to a shared factory because `types.compose` cannot infer through a
generic — see EmbeddedSessionMixin.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-view">**view**</span><br><code><a href="../lineargenomeview">LinearGenomeView</a></code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>16 inherited properties from 4 models</summary>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="property-sessiontracks">[`sessionTracks`](../sessiontracksmanagersessionmixin#property-sessiontracks)</span>, <span id="property-trackconfigdeltas">[`trackConfigDeltas`](../sessiontracksmanagersessionmixin#property-trackconfigdeltas)</span>

From [BaseSessionModel](../basesessionmodel): <span id="property-id">[`id`](../basesessionmodel#property-id)</span>, <span id="property-name">[`name`](../basesessionmodel#property-name)</span>, <span id="property-focusedviewid">[`focusedViewId`](../basesessionmodel#property-focusedviewid)</span>, <span id="property-highlights">[`highlights`](../basesessionmodel#property-highlights)</span>, <span id="property-highlightbands">[`highlightBands`](../basesessionmodel#property-highlightbands)</span>, <span id="property-heldformissingplugins">[`heldForMissingPlugins`](../basesessionmodel#property-heldformissingplugins)</span>

From [ConnectionManagementSessionMixin](../connectionmanagementsessionmixin): <span id="property-connectioninstances">[`connectionInstances`](../connectionmanagementsessionmixin#property-connectioninstances)</span>, <span id="property-connectiontrackconfigs">[`connectionTrackConfigs`](../connectionmanagementsessionmixin#property-connectiontrackconfigs)</span>, <span id="property-connectiontextsearchadapters">[`connectionTextSearchAdapters`](../connectionmanagementsessionmixin#property-connectiontextsearchadapters)</span>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="property-drawerposition">[`drawerPosition`](../drawerwidgetsessionmixin#property-drawerposition)</span>, <span id="property-drawerwidth">[`drawerWidth`](../drawerwidgetsessionmixin#property-drawerwidth)</span>, <span id="property-widgets">[`widgets`](../drawerwidgetsessionmixin#property-widgets)</span>, <span id="property-activewidgets">[`activeWidgets`](../drawerwidgetsessionmixin#property-activewidgets)</span>, <span id="property-minimized">[`minimized`](../drawerwidgetsessionmixin#property-minimized)</span>

</details>

## Volatiles

<details class="inherited-members" data-pagefind-ignore open>
<summary>13 inherited volatiles from 5 models</summary>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="volatile-editabletrackconfigs">[`editableTrackConfigs`](../sessiontracksmanagersessionmixin#volatile-editabletrackconfigs)</span>, <span id="volatile-pendingtracksaves">[`pendingTrackSaves`](../sessiontracksmanagersessionmixin#volatile-pendingtracksaves)</span>, <span id="volatile-tracksources">[`trackSources`](../sessiontracksmanagersessionmixin#volatile-tracksources)</span>

From [BaseSessionModel](../basesessionmodel): <span id="volatile-selection">[`selection`](../basesessionmodel#volatile-selection)</span>, <span id="volatile-selectiontrackid">[`selectionTrackId`](../basesessionmodel#volatile-selectiontrackid)</span>, <span id="volatile-hovered">[`hovered`](../basesessionmodel#volatile-hovered)</span>, <span id="volatile-queueofdialogs">[`queueOfDialogs`](../basesessionmodel#volatile-queueofdialogs)</span>, <span id="volatile-preferencesoverrides">[`preferencesOverrides`](../basesessionmodel#volatile-preferencesoverrides)</span>

From [SnackbarModel](../snackbarmodel): <span id="volatile-snackbarmessages">[`snackbarMessages`](../snackbarmodel#volatile-snackbarmessages)</span>, <span id="volatile-errordialog">[`errorDialog`](../snackbarmodel#volatile-errordialog)</span>

From [EmbeddedSessionThemeMixin](../embeddedsessionthememixin): <span id="volatile-sessionthememode">[`sessionThemeMode`](../embeddedsessionthememixin#volatile-sessionthememode)</span>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="volatile-poppedout">[`poppedOut`](../drawerwidgetsessionmixin#volatile-poppedout)</span>, <span id="volatile-modalwidgets">[`modalWidgets`](../drawerwidgetsessionmixin#volatile-modalwidgets)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-disableaddtracks">**disableAddTracks**</span><br><code>boolean</code> |  |
| <span id="getter-views">**views**</span><br><code><a href="../lineargenomeview">LinearGenomeView</a>[]</code> |  |
| <span id="getter-stickyviewheaders">**stickyViewHeaders**</span><br><code>boolean</code> | Pin the header, and scroll the tracks under it, whenever the view is bounded -- which is the only time it means anything, since an unbounded view scrolls with the host's page and has nothing to pin against. The LGV model reads this off the session (`stickyViewHeaders === true`) and so does the embedded view title above it, the same two readers the web app has. |

<details class="inherited-members" data-pagefind-ignore>
<summary>31 inherited getters from 7 models</summary>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="getter-trackbasesbyid">[`trackBasesById`](../sessiontracksmanagersessionmixin#getter-trackbasesbyid)</span>, <span id="getter-tracks">[`tracks`](../sessiontracksmanagersessionmixin#getter-tracks)</span>, <span id="getter-trackcatalog">[`trackCatalog`](../sessiontracksmanagersessionmixin#getter-trackcatalog)</span>, <span id="getter-promotabletrackids">[`promotableTrackIds`](../sessiontracksmanagersessionmixin#getter-promotabletrackids)</span>

From [BaseSessionModel](../basesessionmodel): <span id="getter-root">[`root`](../basesessionmodel#getter-root)</span>, <span id="getter-highlightsvisible">[`highlightsVisible`](../basesessionmodel#getter-highlightsvisible)</span>, <span id="getter-highlightlabelsvisible">[`highlightLabelsVisible`](../basesessionmodel#getter-highlightlabelsvisible)</span>, <span id="getter-jbrowse">[`jbrowse`](../basesessionmodel#getter-jbrowse)</span>, <span id="getter-rpcmanager">[`rpcManager`](../basesessionmodel#getter-rpcmanager)</span>, <span id="getter-configuration">[`configuration`](../basesessionmodel#getter-configuration)</span>, <span id="getter-adminmode">[`adminMode`](../basesessionmodel#getter-adminmode)</span>, <span id="getter-textsearchmanager">[`textSearchManager`](../basesessionmodel#getter-textsearchmanager)</span>, <span id="getter-assemblies">[`assemblies`](../basesessionmodel#getter-assemblies)</span>, <span id="getter-dialogcomponent">[`DialogComponent`](../basesessionmodel#getter-dialogcomponent)</span>, <span id="getter-dialogprops">[`DialogProps`](../basesessionmodel#getter-dialogprops)</span>, <span id="getter-animationmode">[`animationMode`](../basesessionmodel#getter-animationmode)</span>, <span id="getter-scrollzoom">[`scrollZoom`](../basesessionmodel#getter-scrollzoom)</span>, <span id="getter-numbergrouping">[`numberGrouping`](../basesessionmodel#getter-numbergrouping)</span>

From [SnackbarModel](../snackbarmodel): <span id="getter-snackbarmessageset">[`snackbarMessageSet`](../snackbarmodel#getter-snackbarmessageset)</span>

From [EmbeddedSessionMixin](../embeddedsessionmixin): <span id="getter-version">[`version`](../embeddedsessionmixin#getter-version)</span>, <span id="getter-assemblynames">[`assemblyNames`](../embeddedsessionmixin#getter-assemblynames)</span>, <span id="getter-assemblymanager">[`assemblyManager`](../embeddedsessionmixin#getter-assemblymanager)</span>

From [EmbeddedSessionThemeMixin](../embeddedsessionthememixin): <span id="getter-themeoptions">[`themeOptions`](../embeddedsessionthememixin#getter-themeoptions)</span>, <span id="getter-palette">[`palette`](../embeddedsessionthememixin#getter-palette)</span>, <span id="getter-styletheme">[`styleTheme`](../embeddedsessionthememixin#getter-styletheme)</span>, <span id="getter-theme">[`theme`](../embeddedsessionthememixin#getter-theme)</span>

From [ConnectionManagementSessionMixin](../connectionmanagementsessionmixin): <span id="getter-connections">[`connections`](../connectionmanagementsessionmixin#getter-connections)</span>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="getter-visiblewidget">[`visibleWidget`](../drawerwidgetsessionmixin#getter-visiblewidget)</span>, <span id="getter-drawervisible">[`drawerVisible`](../drawerwidgetsessionmixin#getter-drawervisible)</span>, <span id="getter-effectivedrawerwidth">[`effectiveDrawerWidth`](../drawerwidgetsessionmixin#getter-effectivedrawerwidth)</span>, <span id="getter-modalwidgetvisible">[`modalWidgetVisible`](../drawerwidgetsessionmixin#getter-modalwidgetvisible)</span>

</details>

## Methods

<details class="inherited-members" data-pagefind-ignore open>
<summary>19 inherited methods from 5 models</summary>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="method-canonicaltrackid">[`canonicalTrackId`](../sessiontracksmanagersessionmixin#method-canonicaltrackid)</span>, <span id="method-assemblysequencebyid">[`assemblySequenceById`](../sessiontracksmanagersessionmixin#method-assemblysequencebyid)</span>, <span id="method-trackbasebyid">[`trackBaseById`](../sessiontracksmanagersessionmixin#method-trackbasebyid)</span>, <span id="method-withtrackedits">[`withTrackEdits`](../sessiontracksmanagersessionmixin#method-withtrackedits)</span>, <span id="method-withsequenceedits">[`withSequenceEdits`](../sessiontracksmanagersessionmixin#method-withsequenceedits)</span>, <span id="method-basetrackconfig">[`baseTrackConfig`](../sessiontracksmanagersessionmixin#method-basetrackconfig)</span>, <span id="method-gettrackconfigchanges">[`getTrackConfigChanges`](../sessiontracksmanagersessionmixin#method-gettrackconfigchanges)</span>, <span id="method-gettrackbyid">[`getTrackById`](../sessiontracksmanagersessionmixin#method-gettrackbyid)</span>, <span id="method-gettracksbyid">[`getTracksById`](../sessiontracksmanagersessionmixin#method-gettracksbyid)</span>, <span id="method-istrackoverride">[`isTrackOverride`](../sessiontracksmanagersessionmixin#method-istrackoverride)</span>, <span id="method-geteditabletrackconfig">[`getEditableTrackConfig`](../sessiontracksmanagersessionmixin#method-geteditabletrackconfig)</span>

From [ReferenceManagementSessionMixin](../referencemanagementsessionmixin): <span id="method-getreferringmultiple">[`getReferringMultiple`](../referencemanagementsessionmixin#method-getreferringmultiple)</span>, <span id="method-getreferring">[`getReferring`](../referencemanagementsessionmixin#method-getreferring)</span>

From [BaseSessionModel](../basesessionmodel): <span id="method-getpreferencedefault">[`getPreferenceDefault`](../basesessionmodel#method-getpreferencedefault)</span>, <span id="method-getpreference">[`getPreference`](../basesessionmodel#method-getpreference)</span>, <span id="method-getpreferencechanges">[`getPreferenceChanges`](../basesessionmodel#method-getpreferencechanges)</span>

From [EmbeddedSessionThemeMixin](../embeddedsessionthememixin): <span id="method-getactivethemeoptions">[`getActiveThemeOptions`](../embeddedsessionthememixin#method-getactivethemeoptions)</span>

From [TrackMenuSessionMixin](../trackmenusessionmixin): <span id="method-gettracklistmenuitems">[`getTrackListMenuItems`](../trackmenusessionmixin#method-gettracklistmenuitems)</span>, <span id="method-gettrackactionmenuitems">[`getTrackActionMenuItems`](../trackmenusessionmixin#method-gettrackactionmenuitems)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-addview">**addView**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(typeName, initialState?) =&gt; LinearGenomeView</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>&lt;N extends string&gt;(typeName: N, initialState?: ViewSnapshotInput&lt;N&gt;) =&gt; <a href="../lineargenomeview">LinearGenomeView</a></code></pre></dialog></span> |  |
| <span id="action-removeview">**removeView**</span><br><code>() =&gt; void</code> |  |
| <span id="action-launchview">**launchView**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(typeName: string, initialState?: {…}) =&gt; Promise&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(typeName: string, initialState?: {}) =&gt; Promise&lt;<a href="../lineargenomeview">LinearGenomeView</a>&gt;</code></pre></dialog></span> | same as addView — the single view type here is always eagerly registered, so there is nothing to load; async to satisfy the AbstractViewContainer contract |

<details class="inherited-members" data-pagefind-ignore>
<summary>67 inherited actions from 7 models</summary>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="action-addsessiontrackconf">[`addSessionTrackConf`](../sessiontracksmanagersessionmixin#action-addsessiontrackconf)</span>, <span id="action-publishtrackconf">[`publishTrackConf`](../sessiontracksmanagersessionmixin#action-publishtrackconf)</span>, <span id="action-addtrackconf">[`addTrackConf`](../sessiontracksmanagersessionmixin#action-addtrackconf)</span>, <span id="action-updatetrackconfiguration">[`updateTrackConfiguration`](../sessiontracksmanagersessionmixin#action-updatetrackconfiguration)</span>, <span id="action-savependingtrackedits">[`savePendingTrackEdits`](../sessiontracksmanagersessionmixin#action-savependingtrackedits)</span>, <span id="action-promotetrackconfigdeltas">[`promoteTrackConfigDeltas`](../sessiontracksmanagersessionmixin#action-promotetrackconfigdeltas)</span>, <span id="action-resettrackconfiguration">[`resetTrackConfiguration`](../sessiontracksmanagersessionmixin#action-resettrackconfiguration)</span>, <span id="action-deletetrackconf">[`deleteTrackConf`](../sessiontracksmanagersessionmixin#action-deletetrackconf)</span>, <span id="action-deletetrackconfwithundo">[`deleteTrackConfWithUndo`](../sessiontracksmanagersessionmixin#action-deletetrackconfwithundo)</span>, <span id="action-deletetrackconfswithundo">[`deleteTrackConfsWithUndo`](../sessiontracksmanagersessionmixin#action-deletetrackconfswithundo)</span>, <span id="action-restoretrackconf">[`restoreTrackConf`](../sessiontracksmanagersessionmixin#action-restoretrackconf)</span>

From [ReferenceManagementSessionMixin](../referencemanagementsessionmixin): <span id="action-dereferencetrack">[`dereferenceTrack`](../referencemanagementsessionmixin#action-dereferencetrack)</span>

From [BaseSessionModel](../basesessionmodel): <span id="action-setselection">[`setSelection`](../basesessionmodel#action-setselection)</span>, <span id="action-clearselection">[`clearSelection`](../basesessionmodel#action-clearselection)</span>, <span id="action-sethovered">[`setHovered`](../basesessionmodel#action-sethovered)</span>, <span id="action-sethighlightsvisible">[`setHighlightsVisible`](../basesessionmodel#action-sethighlightsvisible)</span>, <span id="action-sethighlightlabelsvisible">[`setHighlightLabelsVisible`](../basesessionmodel#action-sethighlightlabelsvisible)</span>, <span id="action-addhighlight">[`addHighlight`](../basesessionmodel#action-addhighlight)</span>, <span id="action-removehighlight">[`removeHighlight`](../basesessionmodel#action-removehighlight)</span>, <span id="action-updatehighlight">[`updateHighlight`](../basesessionmodel#action-updatehighlight)</span>, <span id="action-sethighlights">[`setHighlights`](../basesessionmodel#action-sethighlights)</span>, <span id="action-setpreferenceoverride">[`setPreferenceOverride`](../basesessionmodel#action-setpreferenceoverride)</span>, <span id="action-clearpreferenceoverrides">[`clearPreferenceOverrides`](../basesessionmodel#action-clearpreferenceoverrides)</span>, <span id="action-clearpreferenceoverride">[`clearPreferenceOverride`](../basesessionmodel#action-clearpreferenceoverride)</span>, <span id="action-setscrollzoom">[`setScrollZoom`](../basesessionmodel#action-setscrollzoom)</span>, <span id="action-setname">[`setName`](../basesessionmodel#action-setname)</span>, <span id="action-setfocusedviewid">[`setFocusedViewId`](../basesessionmodel#action-setfocusedviewid)</span>, <span id="action-removeactivedialog">[`removeActiveDialog`](../basesessionmodel#action-removeactivedialog)</span>, <span id="action-queuedialog">[`queueDialog`](../basesessionmodel#action-queuedialog)</span>, <span id="action-removedialog">[`removeDialog`](../basesessionmodel#action-removedialog)</span>

From [SnackbarModel](../snackbarmodel): <span id="action-notify">[`notify`](../snackbarmodel#action-notify)</span>, <span id="action-notifyerror">[`notifyError`](../snackbarmodel#action-notifyerror)</span>, <span id="action-seterrordialog">[`setErrorDialog`](../snackbarmodel#action-seterrordialog)</span>, <span id="action-pushsnackbarmessage">[`pushSnackbarMessage`](../snackbarmodel#action-pushsnackbarmessage)</span>, <span id="action-notifyprogress">[`notifyProgress`](../snackbarmodel#action-notifyprogress)</span>, <span id="action-setsnackbarprogress">[`setSnackbarProgress`](../snackbarmodel#action-setsnackbarprogress)</span>, <span id="action-popsnackbarmessage">[`popSnackbarMessage`](../snackbarmodel#action-popsnackbarmessage)</span>, <span id="action-removesnackbarmessage">[`removeSnackbarMessage`](../snackbarmodel#action-removesnackbarmessage)</span>, <span id="action-removesnackbarentry">[`removeSnackbarEntry`](../snackbarmodel#action-removesnackbarentry)</span>

From [EmbeddedSessionThemeMixin](../embeddedsessionthememixin): <span id="action-setthememode">[`setThemeMode`](../embeddedsessionthememixin#action-setthememode)</span>

From [ConnectionManagementSessionMixin](../connectionmanagementsessionmixin): <span id="action-makeconnection">[`makeConnection`](../connectionmanagementsessionmixin#action-makeconnection)</span>, <span id="action-breakconnection">[`breakConnection`](../connectionmanagementsessionmixin#action-breakconnection)</span>, <span id="action-teardownconnection">[`teardownConnection`](../connectionmanagementsessionmixin#action-teardownconnection)</span>, <span id="action-deleteconnection">[`deleteConnection`](../connectionmanagementsessionmixin#action-deleteconnection)</span>, <span id="action-addconnectionconf">[`addConnectionConf`](../connectionmanagementsessionmixin#action-addconnectionconf)</span>, <span id="action-clearconnections">[`clearConnections`](../connectionmanagementsessionmixin#action-clearconnections)</span>, <span id="action-captureconnectiontrack">[`captureConnectionTrack`](../connectionmanagementsessionmixin#action-captureconnectiontrack)</span>, <span id="action-setconnectiontrackconfig">[`setConnectionTrackConfig`](../connectionmanagementsessionmixin#action-setconnectiontrackconfig)</span>, <span id="action-setconnectiontextsearchadapters">[`setConnectionTextSearchAdapters`](../connectionmanagementsessionmixin#action-setconnectiontextsearchadapters)</span>, <span id="action-pruneconnectiontrackconfig">[`pruneConnectionTrackConfig`](../connectionmanagementsessionmixin#action-pruneconnectiontrackconfig)</span>, <span id="action-hydrateconnection">[`hydrateConnection`](../connectionmanagementsessionmixin#action-hydrateconnection)</span>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="action-setdrawerposition">[`setDrawerPosition`](../drawerwidgetsessionmixin#action-setdrawerposition)</span>, <span id="action-updatedrawerwidth">[`updateDrawerWidth`](../drawerwidgetsessionmixin#action-updatedrawerwidth)</span>, <span id="action-resizedrawer">[`resizeDrawer`](../drawerwidgetsessionmixin#action-resizedrawer)</span>, <span id="action-addwidget">[`addWidget`](../drawerwidgetsessionmixin#action-addwidget)</span>, <span id="action-showwidget">[`showWidget`](../drawerwidgetsessionmixin#action-showwidget)</span>, <span id="action-hidewidget">[`hideWidget`](../drawerwidgetsessionmixin#action-hidewidget)</span>, <span id="action-restorewidgets">[`restoreWidgets`](../drawerwidgetsessionmixin#action-restorewidgets)</span>, <span id="action-minimizewidgetdrawer">[`minimizeWidgetDrawer`](../drawerwidgetsessionmixin#action-minimizewidgetdrawer)</span>, <span id="action-showwidgetdrawer">[`showWidgetDrawer`](../drawerwidgetsessionmixin#action-showwidgetdrawer)</span>, <span id="action-popoutwidget">[`popoutWidget`](../drawerwidgetsessionmixin#action-popoutwidget)</span>, <span id="action-returnwidgettodrawer">[`returnWidgetToDrawer`](../drawerwidgetsessionmixin#action-returnwidgettodrawer)</span>, <span id="action-setmodalwidgets">[`setModalWidgets`](../drawerwidgetsessionmixin#action-setmodalwidgets)</span>, <span id="action-hideallwidgets">[`hideAllWidgets`](../drawerwidgetsessionmixin#action-hideallwidgets)</span>, <span id="action-closemodalwidget">[`closeModalWidget`](../drawerwidgetsessionmixin#action-closemodalwidget)</span>, <span id="action-openwidget">[`openWidget`](../drawerwidgetsessionmixin#action-openwidget)</span>, <span id="action-editconfiguration">[`editConfiguration`](../drawerwidgetsessionmixin#action-editconfiguration)</span>

</details>
