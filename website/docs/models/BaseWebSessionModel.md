---
id: basewebsessionmodel
title: BaseWebSessionModel
description: "Composable web session shared by jbrowse-web and react-app, before finalizeSession (the snapshotProcessor can't be composed). jbrowse-web composes WebSessionManagementMixin onto this; react-app uses…"
sidebar_label: Session -> BaseWebSessionModel
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/app-core/src/WebSession/BaseWebSession.ts).

Composable web session shared by jbrowse-web and react-app, before
`finalizeSession` (the snapshotProcessor can't be `compose`d).
jbrowse-web composes `WebSessionManagementMixin` onto this; react-app uses it
as-is.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-sessionplugins">**sessionPlugins**</span><br><code>(PluginDefinition &amp; { name: string; })[]</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>24 inherited properties from 8 models</summary>

From [WebSessionConnectionsMixin](../websessionconnectionsmixin): <span id="property-sessionconnections">[`sessionConnections`](../websessionconnectionsmixin#property-sessionconnections)</span>

From [ConnectionManagementSessionMixin](../connectionmanagementsessionmixin): <span id="property-connectioninstances">[`connectionInstances`](../connectionmanagementsessionmixin#property-connectioninstances)</span>, <span id="property-connectiontrackconfigs">[`connectionTrackConfigs`](../connectionmanagementsessionmixin#property-connectiontrackconfigs)</span>, <span id="property-connectiontextsearchadapters">[`connectionTextSearchAdapters`](../connectionmanagementsessionmixin#property-connectiontextsearchadapters)</span>

From [WorkspaceLayoutMixin](../workspacelayoutmixin): <span id="property-layout">[`layout`](../workspacelayoutmixin#property-layout)</span>, <span id="property-activepanelid">[`activePanelId`](../workspacelayoutmixin#property-activepanelid)</span>, <span id="property-maximizedpanelid">[`maximizedPanelId`](../workspacelayoutmixin#property-maximizedpanelid)</span>

From [AssembliesMixin](../assembliesmixin): <span id="property-sessionassemblies">[`sessionAssemblies`](../assembliesmixin#property-sessionassemblies)</span>, <span id="property-temporaryassemblies">[`temporaryAssemblies`](../assembliesmixin#property-temporaryassemblies)</span>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="property-sessiontracks">[`sessionTracks`](../sessiontracksmanagersessionmixin#property-sessiontracks)</span>, <span id="property-trackconfigdeltas">[`trackConfigDeltas`](../sessiontracksmanagersessionmixin#property-trackconfigdeltas)</span>

From [BaseSessionModel](../basesessionmodel): <span id="property-id">[`id`](../basesessionmodel#property-id)</span>, <span id="property-name">[`name`](../basesessionmodel#property-name)</span>, <span id="property-focusedviewid">[`focusedViewId`](../basesessionmodel#property-focusedviewid)</span>, <span id="property-highlights">[`highlights`](../basesessionmodel#property-highlights)</span>, <span id="property-highlightbands">[`highlightBands`](../basesessionmodel#property-highlightbands)</span>, <span id="property-heldformissingplugins">[`heldForMissingPlugins`](../basesessionmodel#property-heldformissingplugins)</span>

From [MultipleViewsSessionMixin](../multipleviewssessionmixin): <span id="property-views">[`views`](../multipleviewssessionmixin#property-views)</span>, <span id="property-stickyviewheaders">[`stickyViewHeaders`](../multipleviewssessionmixin#property-stickyviewheaders)</span>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="property-drawerposition">[`drawerPosition`](../drawerwidgetsessionmixin#property-drawerposition)</span>, <span id="property-drawerwidth">[`drawerWidth`](../drawerwidgetsessionmixin#property-drawerwidth)</span>, <span id="property-widgets">[`widgets`](../drawerwidgetsessionmixin#property-widgets)</span>, <span id="property-activewidgets">[`activeWidgets`](../drawerwidgetsessionmixin#property-activewidgets)</span>, <span id="property-minimized">[`minimized`](../drawerwidgetsessionmixin#property-minimized)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-pendingfilehandleids">**pendingFileHandleIds**</span><br><code>string[]</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>14 inherited volatiles from 5 models</summary>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="volatile-editabletrackconfigs">[`editableTrackConfigs`](../sessiontracksmanagersessionmixin#volatile-editabletrackconfigs)</span>, <span id="volatile-pendingtracksaves">[`pendingTrackSaves`](../sessiontracksmanagersessionmixin#volatile-pendingtracksaves)</span>, <span id="volatile-tracksources">[`trackSources`](../sessiontracksmanagersessionmixin#volatile-tracksources)</span>

From [BaseSessionModel](../basesessionmodel): <span id="volatile-selection">[`selection`](../basesessionmodel#volatile-selection)</span>, <span id="volatile-selectiontrackid">[`selectionTrackId`](../basesessionmodel#volatile-selectiontrackid)</span>, <span id="volatile-hovered">[`hovered`](../basesessionmodel#volatile-hovered)</span>, <span id="volatile-queueofdialogs">[`queueOfDialogs`](../basesessionmodel#volatile-queueofdialogs)</span>, <span id="volatile-preferencesoverrides">[`preferencesOverrides`](../basesessionmodel#volatile-preferencesoverrides)</span>

From [SnackbarModel](../snackbarmodel): <span id="volatile-snackbarmessages">[`snackbarMessages`](../snackbarmodel#volatile-snackbarmessages)</span>, <span id="volatile-errordialog">[`errorDialog`](../snackbarmodel#volatile-errordialog)</span>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="volatile-poppedout">[`poppedOut`](../drawerwidgetsessionmixin#volatile-poppedout)</span>, <span id="volatile-modalwidgets">[`modalWidgets`](../drawerwidgetsessionmixin#volatile-modalwidgets)</span>

From [ThemeManagerSessionMixin](../thememanagersessionmixin): <span id="volatile-systemprefersdark">[`systemPrefersDark`](../thememanagersessionmixin#volatile-systemprefersdark)</span>, <span id="volatile-darkreaderdark">[`darkReaderDark`](../thememanagersessionmixin#volatile-darkreaderdark)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-root">**root**</span><br><code>AbstractWebRootModel</code> |  |
| <span id="getter-shareurl">**shareURL**</span><br><code>string</code> |  |
| <span id="getter-trustsconfigthemes">**trustsConfigThemes**</span><br><code>boolean</code> | the page that mounts the app wrote its config |

<details class="inherited-members" data-pagefind-ignore>
<summary>45 inherited getters from 10 models</summary>

From [WebSessionConnectionsMixin](../websessionconnectionsmixin): <span id="getter-connections">[`connections`](../websessionconnectionsmixin#getter-connections)</span>

From [WorkspaceLayoutMixin](../workspacelayoutmixin): <span id="getter-tree">[`tree`](../workspacelayoutmixin#getter-tree)</span>, <span id="getter-panels">[`panels`](../workspacelayoutmixin#getter-panels)</span>, <span id="getter-tabs">[`tabs`](../workspacelayoutmixin#getter-tabs)</span>, <span id="getter-visibletree">[`visibleTree`](../workspacelayoutmixin#getter-visibletree)</span>

From [AppSessionMixin](../appsessionmixin): <span id="getter-version">[`version`](../appsessionmixin#getter-version)</span>, <span id="getter-gitcommit">[`gitCommit`](../appsessionmixin#getter-gitcommit)</span>, <span id="getter-history">[`history`](../appsessionmixin#getter-history)</span>, <span id="getter-assemblymanager">[`assemblyManager`](../appsessionmixin#getter-assemblymanager)</span>

From [AssembliesMixin](../assembliesmixin): <span id="getter-takenassemblynames">[`takenAssemblyNames`](../assembliesmixin#getter-takenassemblynames)</span>, <span id="getter-assemblies">[`assemblies`](../assembliesmixin#getter-assemblies)</span>, <span id="getter-assemblynames">[`assemblyNames`](../assembliesmixin#getter-assemblynames)</span>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="getter-trackbasesbyid">[`trackBasesById`](../sessiontracksmanagersessionmixin#getter-trackbasesbyid)</span>, <span id="getter-tracks">[`tracks`](../sessiontracksmanagersessionmixin#getter-tracks)</span>, <span id="getter-trackcatalog">[`trackCatalog`](../sessiontracksmanagersessionmixin#getter-trackcatalog)</span>, <span id="getter-promotabletrackids">[`promotableTrackIds`](../sessiontracksmanagersessionmixin#getter-promotabletrackids)</span>

From [BaseSessionModel](../basesessionmodel): <span id="getter-highlightsvisible">[`highlightsVisible`](../basesessionmodel#getter-highlightsvisible)</span>, <span id="getter-highlightlabelsvisible">[`highlightLabelsVisible`](../basesessionmodel#getter-highlightlabelsvisible)</span>, <span id="getter-jbrowse">[`jbrowse`](../basesessionmodel#getter-jbrowse)</span>, <span id="getter-rpcmanager">[`rpcManager`](../basesessionmodel#getter-rpcmanager)</span>, <span id="getter-configuration">[`configuration`](../basesessionmodel#getter-configuration)</span>, <span id="getter-adminmode">[`adminMode`](../basesessionmodel#getter-adminmode)</span>, <span id="getter-textsearchmanager">[`textSearchManager`](../basesessionmodel#getter-textsearchmanager)</span>, <span id="getter-dialogcomponent">[`DialogComponent`](../basesessionmodel#getter-dialogcomponent)</span>, <span id="getter-dialogprops">[`DialogProps`](../basesessionmodel#getter-dialogprops)</span>, <span id="getter-animationmode">[`animationMode`](../basesessionmodel#getter-animationmode)</span>, <span id="getter-scrollzoom">[`scrollZoom`](../basesessionmodel#getter-scrollzoom)</span>, <span id="getter-numbergrouping">[`numberGrouping`](../basesessionmodel#getter-numbergrouping)</span>

From [SnackbarModel](../snackbarmodel): <span id="getter-snackbarmessageset">[`snackbarMessageSet`](../snackbarmodel#getter-snackbarmessageset)</span>

From [MultipleViewsSessionMixin](../multipleviewssessionmixin): <span id="getter-launchingviewids">[`launchingViewIds`](../multipleviewssessionmixin#getter-launchingviewids)</span>, <span id="getter-launchesfailed">[`launchesFailed`](../multipleviewssessionmixin#getter-launchesfailed)</span>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="getter-visiblewidget">[`visibleWidget`](../drawerwidgetsessionmixin#getter-visiblewidget)</span>, <span id="getter-drawervisible">[`drawerVisible`](../drawerwidgetsessionmixin#getter-drawervisible)</span>, <span id="getter-effectivedrawerwidth">[`effectiveDrawerWidth`](../drawerwidgetsessionmixin#getter-effectivedrawerwidth)</span>, <span id="getter-modalwidgetvisible">[`modalWidgetVisible`](../drawerwidgetsessionmixin#getter-modalwidgetvisible)</span>

From [ThemeManagerSessionMixin](../thememanagersessionmixin): <span id="getter-configthemes">[`configThemes`](../thememanagersessionmixin#getter-configthemes)</span>, <span id="getter-themename">[`themeName`](../thememanagersessionmixin#getter-themename)</span>, <span id="getter-thememode">[`themeMode`](../thememanagersessionmixin#getter-thememode)</span>, <span id="getter-selectedthememode">[`selectedThemeMode`](../thememanagersessionmixin#getter-selectedthememode)</span>, <span id="getter-effectivethememode">[`effectiveThemeMode`](../thememanagersessionmixin#getter-effectivethememode)</span>, <span id="getter-themeisdark">[`themeIsDark`](../thememanagersessionmixin#getter-themeisdark)</span>, <span id="getter-themeoptions">[`themeOptions`](../thememanagersessionmixin#getter-themeoptions)</span>, <span id="getter-palette">[`palette`](../thememanagersessionmixin#getter-palette)</span>, <span id="getter-styletheme">[`styleTheme`](../thememanagersessionmixin#getter-styletheme)</span>, <span id="getter-theme">[`theme`](../thememanagersessionmixin#getter-theme)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-canedittrack">**canEditTrack**</span><br><code>(trackId: string) =&gt; boolean</code> | whether the user may edit this track's config (admins may edit any; everyone else only session tracks) |
| <span id="method-gettrackactions">**getTrackActions**</span><br><code>(config: AnyTrackConfig, view?: TrackActionView) =&gt; MenuItem[]</code> | raw track actions (Settings, Copy, Delete) without submenu wrapper |

<details class="inherited-members" data-pagefind-ignore>
<summary>28 inherited methods from 8 models</summary>

From [TrackMenuItemsSessionMixin](../trackmenuitemssessionmixin): <span id="method-gettracklistmenuitems">[`getTrackListMenuItems`](../trackmenuitemssessionmixin#method-gettracklistmenuitems)</span>, <span id="method-gettrackactionmenuitems">[`getTrackActionMenuItems`](../trackmenuitemssessionmixin#method-gettrackactionmenuitems)</span>

From [ReferenceManagementSessionMixin](../referencemanagementsessionmixin): <span id="method-getreferringmultiple">[`getReferringMultiple`](../referencemanagementsessionmixin#method-getreferringmultiple)</span>, <span id="method-getreferring">[`getReferring`](../referencemanagementsessionmixin#method-getreferring)</span>

From [WorkspaceLayoutMixin](../workspacelayoutmixin): <span id="method-haspanel">[`hasPanel`](../workspacelayoutmixin#method-haspanel)</span>, <span id="method-findtab">[`findTab`](../workspacelayoutmixin#method-findtab)</span>, <span id="method-tabcontainingview">[`tabContainingView`](../workspacelayoutmixin#method-tabcontainingview)</span>, <span id="method-panelcontainingview">[`panelContainingView`](../workspacelayoutmixin#method-panelcontainingview)</span>, <span id="method-isviewhidden">[`isViewHidden`](../workspacelayoutmixin#method-isviewhidden)</span>

From [AppSessionMixin](../appsessionmixin): <span id="method-menus">[`menus`](../appsessionmixin#method-menus)</span>

From [AssembliesMixin](../assembliesmixin): <span id="method-findassemblyconf">[`findAssemblyConf`](../assembliesmixin#method-findassemblyconf)</span>, <span id="method-caneditassembly">[`canEditAssembly`](../assembliesmixin#method-caneditassembly)</span>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="method-canonicaltrackid">[`canonicalTrackId`](../sessiontracksmanagersessionmixin#method-canonicaltrackid)</span>, <span id="method-assemblysequencebyid">[`assemblySequenceById`](../sessiontracksmanagersessionmixin#method-assemblysequencebyid)</span>, <span id="method-trackbasebyid">[`trackBaseById`](../sessiontracksmanagersessionmixin#method-trackbasebyid)</span>, <span id="method-withtrackedits">[`withTrackEdits`](../sessiontracksmanagersessionmixin#method-withtrackedits)</span>, <span id="method-withsequenceedits">[`withSequenceEdits`](../sessiontracksmanagersessionmixin#method-withsequenceedits)</span>, <span id="method-basetrackconfig">[`baseTrackConfig`](../sessiontracksmanagersessionmixin#method-basetrackconfig)</span>, <span id="method-gettrackconfigchanges">[`getTrackConfigChanges`](../sessiontracksmanagersessionmixin#method-gettrackconfigchanges)</span>, <span id="method-gettrackbyid">[`getTrackById`](../sessiontracksmanagersessionmixin#method-gettrackbyid)</span>, <span id="method-gettracksbyid">[`getTracksById`](../sessiontracksmanagersessionmixin#method-gettracksbyid)</span>, <span id="method-istrackoverride">[`isTrackOverride`](../sessiontracksmanagersessionmixin#method-istrackoverride)</span>, <span id="method-geteditabletrackconfig">[`getEditableTrackConfig`](../sessiontracksmanagersessionmixin#method-geteditabletrackconfig)</span>

From [BaseSessionModel](../basesessionmodel): <span id="method-getpreferencedefault">[`getPreferenceDefault`](../basesessionmodel#method-getpreferencedefault)</span>, <span id="method-getpreference">[`getPreference`](../basesessionmodel#method-getpreference)</span>, <span id="method-getpreferencechanges">[`getPreferenceChanges`](../basesessionmodel#method-getpreferencechanges)</span>

From [ThemeManagerSessionMixin](../thememanagersessionmixin): <span id="method-allthemes">[`allThemes`](../thememanagersessionmixin#method-allthemes)</span>, <span id="method-getactivethemeoptions">[`getActiveThemeOptions`](../thememanagersessionmixin#method-getactivethemeoptions)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-addassemblyconf">**addAssemblyConf**</span><br><code>(conf: AnyConfiguration) =&gt; void</code> |  |
| <span id="action-addsessionplugin">**addSessionPlugin**</span><br><code>(plugin: PluginDefinition &amp; { name: string; }) =&gt; void</code> |  |
| <span id="action-opensessioncopy">**openSessionCopy**</span><br><code>(snapshot: Record&lt;string, unknown&gt;) =&gt; Promise&lt;void&gt;</code> | Opens a session file in place of this session, which the root offers back |
| <span id="action-removesessionplugin">**removeSessionPlugin**</span><br><code>(pluginDefinition: PluginDefinition) =&gt; void</code> | asks for the whole-app reload only when a plugin the loader took from the session list came from the entry or from the definition passed, which a session opened since the load may not list; removing one that did not load changes nothing until the next load |
| <span id="action-setsession">**setSession**</span><br><code>(sessionSnapshot: Record&lt;string, unknown&gt;) =&gt; void</code> |  |
| <span id="action-setpendingfilehandleids">**setPendingFileHandleIds**</span><br><code>(ids: string[]) =&gt; void</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>115 inherited actions from 12 models</summary>

From [WebSessionConnectionsMixin](../websessionconnectionsmixin): <span id="action-addsessionconnectionconf">[`addSessionConnectionConf`](../websessionconnectionsmixin#action-addsessionconnectionconf)</span>, <span id="action-addconnectionconf">[`addConnectionConf`](../websessionconnectionsmixin#action-addconnectionconf)</span>, <span id="action-deleteconnection">[`deleteConnection`](../websessionconnectionsmixin#action-deleteconnection)</span>

From [ConnectionManagementSessionMixin](../connectionmanagementsessionmixin): <span id="action-makeconnection">[`makeConnection`](../connectionmanagementsessionmixin#action-makeconnection)</span>, <span id="action-breakconnection">[`breakConnection`](../connectionmanagementsessionmixin#action-breakconnection)</span>, <span id="action-teardownconnection">[`teardownConnection`](../connectionmanagementsessionmixin#action-teardownconnection)</span>, <span id="action-clearconnections">[`clearConnections`](../connectionmanagementsessionmixin#action-clearconnections)</span>, <span id="action-captureconnectiontrack">[`captureConnectionTrack`](../connectionmanagementsessionmixin#action-captureconnectiontrack)</span>, <span id="action-setconnectiontrackconfig">[`setConnectionTrackConfig`](../connectionmanagementsessionmixin#action-setconnectiontrackconfig)</span>, <span id="action-setconnectiontextsearchadapters">[`setConnectionTextSearchAdapters`](../connectionmanagementsessionmixin#action-setconnectiontextsearchadapters)</span>, <span id="action-pruneconnectiontrackconfig">[`pruneConnectionTrackConfig`](../connectionmanagementsessionmixin#action-pruneconnectiontrackconfig)</span>, <span id="action-hydrateconnection">[`hydrateConnection`](../connectionmanagementsessionmixin#action-hydrateconnection)</span>

From [ReferenceManagementSessionMixin](../referencemanagementsessionmixin): <span id="action-dereferencetrack">[`dereferenceTrack`](../referencemanagementsessionmixin#action-dereferencetrack)</span>

From [WorkspaceLayoutMixin](../workspacelayoutmixin): <span id="action-setactivepanelid">[`setActivePanelId`](../workspacelayoutmixin#action-setactivepanelid)</span>, <span id="action-togglemaximizedpanel">[`toggleMaximizedPanel`](../workspacelayoutmixin#action-togglemaximizedpanel)</span>, <span id="action-restorepanels">[`restorePanels`](../workspacelayoutmixin#action-restorepanels)</span>, <span id="action-setactivetab">[`setActiveTab`](../workspacelayoutmixin#action-setactivetab)</span>, <span id="action-renametab">[`renameTab`](../workspacelayoutmixin#action-renametab)</span>, <span id="action-splitpanel">[`splitPanel`](../workspacelayoutmixin#action-splitpanel)</span>, <span id="action-closepanel">[`closePanel`](../workspacelayoutmixin#action-closepanel)</span>, <span id="action-addtab">[`addTab`](../workspacelayoutmixin#action-addtab)</span>, <span id="action-closetab">[`closeTab`](../workspacelayoutmixin#action-closetab)</span>, <span id="action-addviewtotab">[`addViewToTab`](../workspacelayoutmixin#action-addviewtotab)</span>, <span id="action-closeview">[`closeView`](../workspacelayoutmixin#action-closeview)</span>, <span id="action-droptabinpanel">[`dropTabInPanel`](../workspacelayoutmixin#action-droptabinpanel)</span>, <span id="action-droptabinnewsplit">[`dropTabInNewSplit`](../workspacelayoutmixin#action-droptabinnewsplit)</span>, <span id="action-setsizes">[`setSizes`](../workspacelayoutmixin#action-setsizes)</span>, <span id="action-applylayoutspec">[`applyLayoutSpec`](../workspacelayoutmixin#action-applylayoutspec)</span>, <span id="action-moveviewtonewtab">[`moveViewToNewTab`](../workspacelayoutmixin#action-moveviewtonewtab)</span>, <span id="action-moveviewtosplit">[`moveViewToSplit`](../workspacelayoutmixin#action-moveviewtosplit)</span>, <span id="action-moveviewtotab">[`moveViewToTab`](../workspacelayoutmixin#action-moveviewtotab)</span>, <span id="action-homeunassignedviews">[`homeUnassignedViews`](../workspacelayoutmixin#action-homeunassignedviews)</span>, <span id="action-setpendingmove">[`setPendingMove`](../workspacelayoutmixin#action-setpendingmove)</span>, <span id="action-tileviews">[`tileViews`](../workspacelayoutmixin#action-tileviews)</span>, <span id="action-layoutviews">[`layoutViews`](../workspacelayoutmixin#action-layoutviews)</span>, <span id="action-arrangeauthoredlayout">[`arrangeAuthoredLayout`](../workspacelayoutmixin#action-arrangeauthoredlayout)</span>

From [AppSessionMixin](../appsessionmixin): <span id="action-renamecurrentsession">[`renameCurrentSession`](../appsessionmixin#action-renamecurrentsession)</span>

From [AssembliesMixin](../assembliesmixin): <span id="action-addsessionassembly">[`addSessionAssembly`](../assembliesmixin#action-addsessionassembly)</span>, <span id="action-addassembly">[`addAssembly`](../assembliesmixin#action-addassembly)</span>, <span id="action-removeassembly">[`removeAssembly`](../assembliesmixin#action-removeassembly)</span>, <span id="action-removesessionassembly">[`removeSessionAssembly`](../assembliesmixin#action-removesessionassembly)</span>, <span id="action-addtemporaryassembly">[`addTemporaryAssembly`](../assembliesmixin#action-addtemporaryassembly)</span>, <span id="action-removetemporaryassembly">[`removeTemporaryAssembly`](../assembliesmixin#action-removetemporaryassembly)</span>, <span id="action-editassembly">[`editAssembly`](../assembliesmixin#action-editassembly)</span>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="action-addsessiontrackconf">[`addSessionTrackConf`](../sessiontracksmanagersessionmixin#action-addsessiontrackconf)</span>, <span id="action-publishtrackconf">[`publishTrackConf`](../sessiontracksmanagersessionmixin#action-publishtrackconf)</span>, <span id="action-addtrackconf">[`addTrackConf`](../sessiontracksmanagersessionmixin#action-addtrackconf)</span>, <span id="action-updatetrackconfiguration">[`updateTrackConfiguration`](../sessiontracksmanagersessionmixin#action-updatetrackconfiguration)</span>, <span id="action-savependingtrackedits">[`savePendingTrackEdits`](../sessiontracksmanagersessionmixin#action-savependingtrackedits)</span>, <span id="action-promotetrackconfigdeltas">[`promoteTrackConfigDeltas`](../sessiontracksmanagersessionmixin#action-promotetrackconfigdeltas)</span>, <span id="action-resettrackconfiguration">[`resetTrackConfiguration`](../sessiontracksmanagersessionmixin#action-resettrackconfiguration)</span>, <span id="action-deletetrackconf">[`deleteTrackConf`](../sessiontracksmanagersessionmixin#action-deletetrackconf)</span>, <span id="action-deletetrackconfwithundo">[`deleteTrackConfWithUndo`](../sessiontracksmanagersessionmixin#action-deletetrackconfwithundo)</span>, <span id="action-deletetrackconfswithundo">[`deleteTrackConfsWithUndo`](../sessiontracksmanagersessionmixin#action-deletetrackconfswithundo)</span>, <span id="action-restoretrackconf">[`restoreTrackConf`](../sessiontracksmanagersessionmixin#action-restoretrackconf)</span>

From [BaseSessionModel](../basesessionmodel): <span id="action-setselection">[`setSelection`](../basesessionmodel#action-setselection)</span>, <span id="action-clearselection">[`clearSelection`](../basesessionmodel#action-clearselection)</span>, <span id="action-sethovered">[`setHovered`](../basesessionmodel#action-sethovered)</span>, <span id="action-sethighlightsvisible">[`setHighlightsVisible`](../basesessionmodel#action-sethighlightsvisible)</span>, <span id="action-sethighlightlabelsvisible">[`setHighlightLabelsVisible`](../basesessionmodel#action-sethighlightlabelsvisible)</span>, <span id="action-addhighlight">[`addHighlight`](../basesessionmodel#action-addhighlight)</span>, <span id="action-removehighlight">[`removeHighlight`](../basesessionmodel#action-removehighlight)</span>, <span id="action-updatehighlight">[`updateHighlight`](../basesessionmodel#action-updatehighlight)</span>, <span id="action-sethighlights">[`setHighlights`](../basesessionmodel#action-sethighlights)</span>, <span id="action-setpreferenceoverride">[`setPreferenceOverride`](../basesessionmodel#action-setpreferenceoverride)</span>, <span id="action-clearpreferenceoverrides">[`clearPreferenceOverrides`](../basesessionmodel#action-clearpreferenceoverrides)</span>, <span id="action-clearpreferenceoverride">[`clearPreferenceOverride`](../basesessionmodel#action-clearpreferenceoverride)</span>, <span id="action-setscrollzoom">[`setScrollZoom`](../basesessionmodel#action-setscrollzoom)</span>, <span id="action-setname">[`setName`](../basesessionmodel#action-setname)</span>, <span id="action-setfocusedviewid">[`setFocusedViewId`](../basesessionmodel#action-setfocusedviewid)</span>, <span id="action-removeactivedialog">[`removeActiveDialog`](../basesessionmodel#action-removeactivedialog)</span>, <span id="action-queuedialog">[`queueDialog`](../basesessionmodel#action-queuedialog)</span>, <span id="action-removedialog">[`removeDialog`](../basesessionmodel#action-removedialog)</span>

From [SnackbarModel](../snackbarmodel): <span id="action-notify">[`notify`](../snackbarmodel#action-notify)</span>, <span id="action-notifyerror">[`notifyError`](../snackbarmodel#action-notifyerror)</span>, <span id="action-seterrordialog">[`setErrorDialog`](../snackbarmodel#action-seterrordialog)</span>, <span id="action-pushsnackbarmessage">[`pushSnackbarMessage`](../snackbarmodel#action-pushsnackbarmessage)</span>, <span id="action-notifyprogress">[`notifyProgress`](../snackbarmodel#action-notifyprogress)</span>, <span id="action-setsnackbarprogress">[`setSnackbarProgress`](../snackbarmodel#action-setsnackbarprogress)</span>, <span id="action-popsnackbarmessage">[`popSnackbarMessage`](../snackbarmodel#action-popsnackbarmessage)</span>, <span id="action-removesnackbarmessage">[`removeSnackbarMessage`](../snackbarmodel#action-removesnackbarmessage)</span>, <span id="action-removesnackbarentry">[`removeSnackbarEntry`](../snackbarmodel#action-removesnackbarentry)</span>

From [MultipleViewsSessionMixin](../multipleviewssessionmixin): <span id="action-moveviewdown">[`moveViewDown`](../multipleviewssessionmixin#action-moveviewdown)</span>, <span id="action-moveviewup">[`moveViewUp`](../multipleviewssessionmixin#action-moveviewup)</span>, <span id="action-moveviewtotop">[`moveViewToTop`](../multipleviewssessionmixin#action-moveviewtotop)</span>, <span id="action-moveviewtobottom">[`moveViewToBottom`](../multipleviewssessionmixin#action-moveviewtobottom)</span>, <span id="action-orderviews">[`orderViews`](../multipleviewssessionmixin#action-orderviews)</span>, <span id="action-addview">[`addView`](../multipleviewssessionmixin#action-addview)</span>, <span id="action-replaceview">[`replaceView`](../multipleviewssessionmixin#action-replaceview)</span>, <span id="action-removeview">[`removeView`](../multipleviewssessionmixin#action-removeview)</span>, <span id="action-takeoutviewsmissingfrom">[`takeOutViewsMissingFrom`](../multipleviewssessionmixin#action-takeoutviewsmissingfrom)</span>, <span id="action-setstickyviewheaders">[`setStickyViewHeaders`](../multipleviewssessionmixin#action-setstickyviewheaders)</span>, <span id="action-setuseworkspaces">[`setUseWorkspaces`](../multipleviewssessionmixin#action-setuseworkspaces)</span>, <span id="action-launchview">[`launchView`](../multipleviewssessionmixin#action-launchview)</span>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="action-setdrawerposition">[`setDrawerPosition`](../drawerwidgetsessionmixin#action-setdrawerposition)</span>, <span id="action-updatedrawerwidth">[`updateDrawerWidth`](../drawerwidgetsessionmixin#action-updatedrawerwidth)</span>, <span id="action-resizedrawer">[`resizeDrawer`](../drawerwidgetsessionmixin#action-resizedrawer)</span>, <span id="action-addwidget">[`addWidget`](../drawerwidgetsessionmixin#action-addwidget)</span>, <span id="action-showwidget">[`showWidget`](../drawerwidgetsessionmixin#action-showwidget)</span>, <span id="action-hidewidget">[`hideWidget`](../drawerwidgetsessionmixin#action-hidewidget)</span>, <span id="action-restorewidgets">[`restoreWidgets`](../drawerwidgetsessionmixin#action-restorewidgets)</span>, <span id="action-minimizewidgetdrawer">[`minimizeWidgetDrawer`](../drawerwidgetsessionmixin#action-minimizewidgetdrawer)</span>, <span id="action-showwidgetdrawer">[`showWidgetDrawer`](../drawerwidgetsessionmixin#action-showwidgetdrawer)</span>, <span id="action-popoutwidget">[`popoutWidget`](../drawerwidgetsessionmixin#action-popoutwidget)</span>, <span id="action-returnwidgettodrawer">[`returnWidgetToDrawer`](../drawerwidgetsessionmixin#action-returnwidgettodrawer)</span>, <span id="action-setmodalwidgets">[`setModalWidgets`](../drawerwidgetsessionmixin#action-setmodalwidgets)</span>, <span id="action-hideallwidgets">[`hideAllWidgets`](../drawerwidgetsessionmixin#action-hideallwidgets)</span>, <span id="action-closemodalwidget">[`closeModalWidget`](../drawerwidgetsessionmixin#action-closemodalwidget)</span>, <span id="action-openwidget">[`openWidget`](../drawerwidgetsessionmixin#action-openwidget)</span>, <span id="action-editconfiguration">[`editConfiguration`](../drawerwidgetsessionmixin#action-editconfiguration)</span>

From [ThemeManagerSessionMixin](../thememanagersessionmixin): <span id="action-setthemename">[`setThemeName`](../thememanagersessionmixin#action-setthemename)</span>, <span id="action-notedarkreader">[`noteDarkReader`](../thememanagersessionmixin#action-notedarkreader)</span>, <span id="action-setsystemprefersdark">[`setSystemPrefersDark`](../thememanagersessionmixin#action-setsystemprefersdark)</span>, <span id="action-setsystemthemeoverride">[`setSystemThemeOverride`](../thememanagersessionmixin#action-setsystemthemeoverride)</span>, <span id="action-setthememode">[`setThemeMode`](../thememanagersessionmixin#action-setthememode)</span>

</details>
