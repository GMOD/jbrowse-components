---
id: jbrowsewebsessionmodel
title: JBrowseWebSessionModel
description: "The full-app web session: the shared web session plus the saved-session database management surface (favorites, recent sessions, activate/delete) and the permanent plugin list."
sidebar_label: Session -> JBrowseWebSessionModel
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. [View source](https://github.com/GMOD/jbrowse-components/blob/main/products/jbrowse-web/src/sessionModel/index.ts).

The full-app web session: the shared web session plus the saved-session
database management surface (favorites, recent sessions, activate/delete) and
the permanent plugin list.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<details class="inherited-members" data-pagefind-ignore open>
<summary>25 inherited properties from 9 models</summary>

From [BaseWebSessionModel](../basewebsessionmodel): <span id="property-sessionplugins">[`sessionPlugins`](../basewebsessionmodel#property-sessionplugins)</span>

From [WebSessionConnectionsMixin](../websessionconnectionsmixin): <span id="property-sessionconnections">[`sessionConnections`](../websessionconnectionsmixin#property-sessionconnections)</span>

From [ConnectionManagementSessionMixin](../connectionmanagementsessionmixin): <span id="property-connectioninstances">[`connectionInstances`](../connectionmanagementsessionmixin#property-connectioninstances)</span>, <span id="property-connectiontrackconfigs">[`connectionTrackConfigs`](../connectionmanagementsessionmixin#property-connectiontrackconfigs)</span>

From [WorkspaceLayoutMixin](../workspacelayoutmixin): <span id="property-layout">[`layout`](../workspacelayoutmixin#property-layout)</span>, <span id="property-activepanelid">[`activePanelId`](../workspacelayoutmixin#property-activepanelid)</span>, <span id="property-maximizedpanelid">[`maximizedPanelId`](../workspacelayoutmixin#property-maximizedpanelid)</span>

From [AssembliesMixin](../assembliesmixin): <span id="property-sessionassemblies">[`sessionAssemblies`](../assembliesmixin#property-sessionassemblies)</span>, <span id="property-temporaryassemblies">[`temporaryAssemblies`](../assembliesmixin#property-temporaryassemblies)</span>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="property-sessiontracks">[`sessionTracks`](../sessiontracksmanagersessionmixin#property-sessiontracks)</span>, <span id="property-trackconfigdeltas">[`trackConfigDeltas`](../sessiontracksmanagersessionmixin#property-trackconfigdeltas)</span>

From [BaseSessionModel](../basesessionmodel): <span id="property-id">[`id`](../basesessionmodel#property-id)</span>, <span id="property-name">[`name`](../basesessionmodel#property-name)</span>, <span id="property-focusedviewid">[`focusedViewId`](../basesessionmodel#property-focusedviewid)</span>, <span id="property-highlights">[`highlights`](../basesessionmodel#property-highlights)</span>, <span id="property-highlightsvisible">[`highlightsVisible`](../basesessionmodel#property-highlightsvisible)</span>, <span id="property-highlightlabelsvisible">[`highlightLabelsVisible`](../basesessionmodel#property-highlightlabelsvisible)</span>, <span id="property-heldformissingplugins">[`heldForMissingPlugins`](../basesessionmodel#property-heldformissingplugins)</span>

From [MultipleViewsSessionMixin](../multipleviewssessionmixin): <span id="property-views">[`views`](../multipleviewssessionmixin#property-views)</span>, <span id="property-stickyviewheaders">[`stickyViewHeaders`](../multipleviewssessionmixin#property-stickyviewheaders)</span>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="property-drawerposition">[`drawerPosition`](../drawerwidgetsessionmixin#property-drawerposition)</span>, <span id="property-drawerwidth">[`drawerWidth`](../drawerwidgetsessionmixin#property-drawerwidth)</span>, <span id="property-widgets">[`widgets`](../drawerwidgetsessionmixin#property-widgets)</span>, <span id="property-activewidgets">[`activeWidgets`](../drawerwidgetsessionmixin#property-activewidgets)</span>, <span id="property-minimized">[`minimized`](../drawerwidgetsessionmixin#property-minimized)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-permanentplugins">**permanentPlugins**</span><br><code>PermanentPluginEntry[]</code> | the plugins installed for this config on this browser, mirrored from localStorage.<br><br>Volatile rather than a view over storage, because a view is a MobX computed and this one would read no observable: it would compute once inside the plugin store's `observer` and cache the list forever. And volatile rather than a property, because the browser stores the list, not the session — sharing or exporting a session must not include it. |
| <span id="volatile-permanentpluginssafemode">**permanentPluginsSafeMode**</span><br><code>PermanentPluginsSafeMode &#124; undefined</code> | why this load skipped the list, or undefined when it loaded them, decided once at boot, so a session from the plugin-install rebuild reads the same answer |

<details class="inherited-members" data-pagefind-ignore>
<summary>14 inherited volatiles from 6 models</summary>

From [BaseWebSessionModel](../basewebsessionmodel): <span id="volatile-pendingfilehandleids">[`pendingFileHandleIds`](../basewebsessionmodel#volatile-pendingfilehandleids)</span>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="volatile-editabletrackconfigs">[`editableTrackConfigs`](../sessiontracksmanagersessionmixin#volatile-editabletrackconfigs)</span>, <span id="volatile-pendingtracksaves">[`pendingTrackSaves`](../sessiontracksmanagersessionmixin#volatile-pendingtracksaves)</span>

From [BaseSessionModel](../basesessionmodel): <span id="volatile-selection">[`selection`](../basesessionmodel#volatile-selection)</span>, <span id="volatile-selectiontrackid">[`selectionTrackId`](../basesessionmodel#volatile-selectiontrackid)</span>, <span id="volatile-hovered">[`hovered`](../basesessionmodel#volatile-hovered)</span>, <span id="volatile-queueofdialogs">[`queueOfDialogs`](../basesessionmodel#volatile-queueofdialogs)</span>, <span id="volatile-preferencesoverrides">[`preferencesOverrides`](../basesessionmodel#volatile-preferencesoverrides)</span>

From [SnackbarModel](../snackbarmodel): <span id="volatile-snackbarmessages">[`snackbarMessages`](../snackbarmodel#volatile-snackbarmessages)</span>, <span id="volatile-errordialog">[`errorDialog`](../snackbarmodel#volatile-errordialog)</span>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="volatile-poppedout">[`poppedOut`](../drawerwidgetsessionmixin#volatile-poppedout)</span>, <span id="volatile-modalwidgets">[`modalWidgets`](../drawerwidgetsessionmixin#volatile-modalwidgets)</span>

From [ThemeManagerSessionMixin](../thememanagersessionmixin): <span id="volatile-systemprefersdark">[`systemPrefersDark`](../thememanagersessionmixin#volatile-systemprefersdark)</span>, <span id="volatile-darkreaderdark">[`darkReaderDark`](../thememanagersessionmixin#volatile-darkreaderdark)</span>

</details>

## Getters

<details class="inherited-members" data-pagefind-ignore open>
<summary>43 inherited getters from 12 models</summary>

From [WebSessionManagementMixin](../websessionmanagementmixin): <span id="getter-savedsessionmetadata">[`savedSessionMetadata`](../websessionmanagementmixin#getter-savedsessionmetadata)</span>

From [BaseWebSessionModel](../basewebsessionmodel): <span id="getter-root">[`root`](../basewebsessionmodel#getter-root)</span>, <span id="getter-shareurl">[`shareURL`](../basewebsessionmodel#getter-shareurl)</span>

From [WebSessionConnectionsMixin](../websessionconnectionsmixin): <span id="getter-connections">[`connections`](../websessionconnectionsmixin#getter-connections)</span>

From [WorkspaceLayoutMixin](../workspacelayoutmixin): <span id="getter-tree">[`tree`](../workspacelayoutmixin#getter-tree)</span>, <span id="getter-panels">[`panels`](../workspacelayoutmixin#getter-panels)</span>, <span id="getter-tabs">[`tabs`](../workspacelayoutmixin#getter-tabs)</span>, <span id="getter-visibletree">[`visibleTree`](../workspacelayoutmixin#getter-visibletree)</span>

From [AppSessionMixin](../appsessionmixin): <span id="getter-version">[`version`](../appsessionmixin#getter-version)</span>, <span id="getter-gitcommit">[`gitCommit`](../appsessionmixin#getter-gitcommit)</span>, <span id="getter-history">[`history`](../appsessionmixin#getter-history)</span>, <span id="getter-assemblymanager">[`assemblyManager`](../appsessionmixin#getter-assemblymanager)</span>

From [AssembliesMixin](../assembliesmixin): <span id="getter-takenassemblynames">[`takenAssemblyNames`](../assembliesmixin#getter-takenassemblynames)</span>, <span id="getter-assemblies">[`assemblies`](../assembliesmixin#getter-assemblies)</span>, <span id="getter-assemblynames">[`assemblyNames`](../assembliesmixin#getter-assemblynames)</span>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="getter-trackbasesbyid">[`trackBasesById`](../sessiontracksmanagersessionmixin#getter-trackbasesbyid)</span>, <span id="getter-tracks">[`tracks`](../sessiontracksmanagersessionmixin#getter-tracks)</span>, <span id="getter-promotabletrackids">[`promotableTrackIds`](../sessiontracksmanagersessionmixin#getter-promotabletrackids)</span>

From [TracksManagerSessionMixin](../tracksmanagersessionmixin): <span id="getter-trackcatalog">[`trackCatalog`](../tracksmanagersessionmixin#getter-trackcatalog)</span>

From [BaseSessionModel](../basesessionmodel): <span id="getter-jbrowse">[`jbrowse`](../basesessionmodel#getter-jbrowse)</span>, <span id="getter-rpcmanager">[`rpcManager`](../basesessionmodel#getter-rpcmanager)</span>, <span id="getter-configuration">[`configuration`](../basesessionmodel#getter-configuration)</span>, <span id="getter-adminmode">[`adminMode`](../basesessionmodel#getter-adminmode)</span>, <span id="getter-textsearchmanager">[`textSearchManager`](../basesessionmodel#getter-textsearchmanager)</span>, <span id="getter-dialogcomponent">[`DialogComponent`](../basesessionmodel#getter-dialogcomponent)</span>, <span id="getter-dialogprops">[`DialogProps`](../basesessionmodel#getter-dialogprops)</span>, <span id="getter-animationmode">[`animationMode`](../basesessionmodel#getter-animationmode)</span>, <span id="getter-scrollzoom">[`scrollZoom`](../basesessionmodel#getter-scrollzoom)</span>, <span id="getter-numbergrouping">[`numberGrouping`](../basesessionmodel#getter-numbergrouping)</span>

From [SnackbarModel](../snackbarmodel): <span id="getter-snackbarmessageset">[`snackbarMessageSet`](../snackbarmodel#getter-snackbarmessageset)</span>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="getter-visiblewidget">[`visibleWidget`](../drawerwidgetsessionmixin#getter-visiblewidget)</span>, <span id="getter-drawervisible">[`drawerVisible`](../drawerwidgetsessionmixin#getter-drawervisible)</span>, <span id="getter-effectivedrawerwidth">[`effectiveDrawerWidth`](../drawerwidgetsessionmixin#getter-effectivedrawerwidth)</span>, <span id="getter-modalwidgetvisible">[`modalWidgetVisible`](../drawerwidgetsessionmixin#getter-modalwidgetvisible)</span>

From [ThemeManagerSessionMixin](../thememanagersessionmixin): <span id="getter-themename">[`themeName`](../thememanagersessionmixin#getter-themename)</span>, <span id="getter-thememode">[`themeMode`](../thememanagersessionmixin#getter-thememode)</span>, <span id="getter-selectedthememode">[`selectedThemeMode`](../thememanagersessionmixin#getter-selectedthememode)</span>, <span id="getter-effectivethememode">[`effectiveThemeMode`](../thememanagersessionmixin#getter-effectivethememode)</span>, <span id="getter-themeisdark">[`themeIsDark`](../thememanagersessionmixin#getter-themeisdark)</span>, <span id="getter-themeoptions">[`themeOptions`](../thememanagersessionmixin#getter-themeoptions)</span>, <span id="getter-palette">[`palette`](../thememanagersessionmixin#getter-palette)</span>, <span id="getter-styletheme">[`styleTheme`](../thememanagersessionmixin#getter-styletheme)</span>, <span id="getter-theme">[`theme`](../thememanagersessionmixin#getter-theme)</span>

</details>

## Methods

<details class="inherited-members" data-pagefind-ignore open>
<summary>30 inherited methods from 10 models</summary>

From [BaseWebSessionModel](../basewebsessionmodel): <span id="method-canedittrack">[`canEditTrack`](../basewebsessionmodel#method-canedittrack)</span>, <span id="method-gettrackactions">[`getTrackActions`](../basewebsessionmodel#method-gettrackactions)</span>

From [TrackMenuItemsSessionMixin](../trackmenuitemssessionmixin): <span id="method-gettracklistmenuitems">[`getTrackListMenuItems`](../trackmenuitemssessionmixin#method-gettracklistmenuitems)</span>, <span id="method-gettrackactionmenuitems">[`getTrackActionMenuItems`](../trackmenuitemssessionmixin#method-gettrackactionmenuitems)</span>

From [ReferenceManagementSessionMixin](../referencemanagementsessionmixin): <span id="method-getreferringmultiple">[`getReferringMultiple`](../referencemanagementsessionmixin#method-getreferringmultiple)</span>, <span id="method-getreferring">[`getReferring`](../referencemanagementsessionmixin#method-getreferring)</span>

From [WorkspaceLayoutMixin](../workspacelayoutmixin): <span id="method-haspanel">[`hasPanel`](../workspacelayoutmixin#method-haspanel)</span>, <span id="method-findtab">[`findTab`](../workspacelayoutmixin#method-findtab)</span>, <span id="method-tabcontainingview">[`tabContainingView`](../workspacelayoutmixin#method-tabcontainingview)</span>, <span id="method-panelcontainingview">[`panelContainingView`](../workspacelayoutmixin#method-panelcontainingview)</span>, <span id="method-isviewhidden">[`isViewHidden`](../workspacelayoutmixin#method-isviewhidden)</span>

From [AppSessionMixin](../appsessionmixin): <span id="method-menus">[`menus`](../appsessionmixin#method-menus)</span>

From [AssembliesMixin](../assembliesmixin): <span id="method-findassemblyconf">[`findAssemblyConf`](../assembliesmixin#method-findassemblyconf)</span>, <span id="method-caneditassembly">[`canEditAssembly`](../assembliesmixin#method-caneditassembly)</span>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="method-withtrackedits">[`withTrackEdits`](../sessiontracksmanagersessionmixin#method-withtrackedits)</span>, <span id="method-withsequenceedits">[`withSequenceEdits`](../sessiontracksmanagersessionmixin#method-withsequenceedits)</span>, <span id="method-basetrackconfig">[`baseTrackConfig`](../sessiontracksmanagersessionmixin#method-basetrackconfig)</span>, <span id="method-geteditabletrackconfig">[`getEditableTrackConfig`](../sessiontracksmanagersessionmixin#method-geteditabletrackconfig)</span>, <span id="method-gettrackconfigchanges">[`getTrackConfigChanges`](../sessiontracksmanagersessionmixin#method-gettrackconfigchanges)</span>, <span id="method-istrackoverride">[`isTrackOverride`](../sessiontracksmanagersessionmixin#method-istrackoverride)</span>

From [TracksManagerSessionMixin](../tracksmanagersessionmixin): <span id="method-canonicaltrackid">[`canonicalTrackId`](../tracksmanagersessionmixin#method-canonicaltrackid)</span>, <span id="method-gettrackbyid">[`getTrackById`](../tracksmanagersessionmixin#method-gettrackbyid)</span>, <span id="method-assemblysequencebyid">[`assemblySequenceById`](../tracksmanagersessionmixin#method-assemblysequencebyid)</span>, <span id="method-trackbasebyid">[`trackBaseById`](../tracksmanagersessionmixin#method-trackbasebyid)</span>, <span id="method-gettracksbyid">[`getTracksById`](../tracksmanagersessionmixin#method-gettracksbyid)</span>

From [BaseSessionModel](../basesessionmodel): <span id="method-getpreferencedefault">[`getPreferenceDefault`](../basesessionmodel#method-getpreferencedefault)</span>, <span id="method-getpreference">[`getPreference`](../basesessionmodel#method-getpreference)</span>, <span id="method-getpreferencechanges">[`getPreferenceChanges`](../basesessionmodel#method-getpreferencechanges)</span>

From [ThemeManagerSessionMixin](../thememanagersessionmixin): <span id="method-allthemes">[`allThemes`](../thememanagersessionmixin#method-allthemes)</span>, <span id="method-getactivethemeoptions">[`getActiveThemeOptions`](../thememanagersessionmixin#method-getactivethemeoptions)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-syncpermanentplugins">**syncPermanentPlugins**</span><br><code>() =&gt; void</code> | re-reads the permanent plugin list from the browser, after something outside this session has written it |
| <span id="action-addpermanentplugin">**addPermanentPlugin**</span><br><code>(plugin: PluginDefinition) =&gt; void</code> | keeps a plugin for every future visit to this JBrowse, and asks for the whole-app reload every plugin change needs |
| <span id="action-removepermanentplugin">**removePermanentPlugin**</span><br><code>(plugin: PluginDefinition) =&gt; void</code> | asks for the whole-app reload only when a loaded plugin came from the entry, since removing one this load skipped changes nothing until the next visit |
| <span id="action-setpermanentplugindisabled">**setPermanentPluginDisabled**</span><br><code>(plugin: PluginDefinition, disabled: boolean) =&gt; void</code> | switches a kept plugin off without taking it out of the list, so a user hunting one that crashed the app can keep the innocent ones. No reload is asked for: the entry is one the load already skipped, and rebuilding the app per switch is not what hunting a culprit wants |
| <span id="action-reloadwithpermanentplugins">**reloadWithPermanentPlugins**</span><br><code>() =&gt; void</code> | leaves safe mode: clears the crash marker and reloads the page |

<details class="inherited-members" data-pagefind-ignore>
<summary>123 inherited actions from 14 models</summary>

From [WebSessionManagementMixin](../websessionmanagementmixin): <span id="action-deletesavedsession">[`deleteSavedSession`](../websessionmanagementmixin#action-deletesavedsession)</span>, <span id="action-deletesavedsessions">[`deleteSavedSessions`](../websessionmanagementmixin#action-deletesavedsessions)</span>, <span id="action-setsavedsessionfavorite">[`setSavedSessionFavorite`](../websessionmanagementmixin#action-setsavedsessionfavorite)</span>, <span id="action-renamesavedsession">[`renameSavedSession`](../websessionmanagementmixin#action-renamesavedsession)</span>, <span id="action-activatesession">[`activateSession`](../websessionmanagementmixin#action-activatesession)</span>, <span id="action-opensessioncopy">[`openSessionCopy`](../websessionmanagementmixin#action-opensessioncopy)</span>

From [BaseWebSessionModel](../basewebsessionmodel): <span id="action-addassemblyconf">[`addAssemblyConf`](../basewebsessionmodel#action-addassemblyconf)</span>, <span id="action-addsessionplugin">[`addSessionPlugin`](../basewebsessionmodel#action-addsessionplugin)</span>, <span id="action-removesessionplugin">[`removeSessionPlugin`](../basewebsessionmodel#action-removesessionplugin)</span>, <span id="action-setsession">[`setSession`](../basewebsessionmodel#action-setsession)</span>, <span id="action-setpendingfilehandleids">[`setPendingFileHandleIds`](../basewebsessionmodel#action-setpendingfilehandleids)</span>

From [WebSessionConnectionsMixin](../websessionconnectionsmixin): <span id="action-addsessionconnectionconf">[`addSessionConnectionConf`](../websessionconnectionsmixin#action-addsessionconnectionconf)</span>, <span id="action-addconnectionconf">[`addConnectionConf`](../websessionconnectionsmixin#action-addconnectionconf)</span>, <span id="action-deleteconnection">[`deleteConnection`](../websessionconnectionsmixin#action-deleteconnection)</span>

From [ConnectionManagementSessionMixin](../connectionmanagementsessionmixin): <span id="action-makeconnection">[`makeConnection`](../connectionmanagementsessionmixin#action-makeconnection)</span>, <span id="action-breakconnection">[`breakConnection`](../connectionmanagementsessionmixin#action-breakconnection)</span>, <span id="action-teardownconnection">[`teardownConnection`](../connectionmanagementsessionmixin#action-teardownconnection)</span>, <span id="action-clearconnections">[`clearConnections`](../connectionmanagementsessionmixin#action-clearconnections)</span>, <span id="action-captureconnectiontrack">[`captureConnectionTrack`](../connectionmanagementsessionmixin#action-captureconnectiontrack)</span>, <span id="action-setconnectiontrackconfig">[`setConnectionTrackConfig`](../connectionmanagementsessionmixin#action-setconnectiontrackconfig)</span>, <span id="action-pruneconnectiontrackconfig">[`pruneConnectionTrackConfig`](../connectionmanagementsessionmixin#action-pruneconnectiontrackconfig)</span>, <span id="action-hydrateconnection">[`hydrateConnection`](../connectionmanagementsessionmixin#action-hydrateconnection)</span>

From [ReferenceManagementSessionMixin](../referencemanagementsessionmixin): <span id="action-dereferencetrack">[`dereferenceTrack`](../referencemanagementsessionmixin#action-dereferencetrack)</span>

From [WorkspaceLayoutMixin](../workspacelayoutmixin): <span id="action-setactivepanelid">[`setActivePanelId`](../workspacelayoutmixin#action-setactivepanelid)</span>, <span id="action-togglemaximizedpanel">[`toggleMaximizedPanel`](../workspacelayoutmixin#action-togglemaximizedpanel)</span>, <span id="action-restorepanels">[`restorePanels`](../workspacelayoutmixin#action-restorepanels)</span>, <span id="action-setactivetab">[`setActiveTab`](../workspacelayoutmixin#action-setactivetab)</span>, <span id="action-renametab">[`renameTab`](../workspacelayoutmixin#action-renametab)</span>, <span id="action-splitpanel">[`splitPanel`](../workspacelayoutmixin#action-splitpanel)</span>, <span id="action-closepanel">[`closePanel`](../workspacelayoutmixin#action-closepanel)</span>, <span id="action-addtab">[`addTab`](../workspacelayoutmixin#action-addtab)</span>, <span id="action-closetab">[`closeTab`](../workspacelayoutmixin#action-closetab)</span>, <span id="action-addviewtotab">[`addViewToTab`](../workspacelayoutmixin#action-addviewtotab)</span>, <span id="action-closeview">[`closeView`](../workspacelayoutmixin#action-closeview)</span>, <span id="action-droptabinpanel">[`dropTabInPanel`](../workspacelayoutmixin#action-droptabinpanel)</span>, <span id="action-droptabinnewsplit">[`dropTabInNewSplit`](../workspacelayoutmixin#action-droptabinnewsplit)</span>, <span id="action-setsizes">[`setSizes`](../workspacelayoutmixin#action-setsizes)</span>, <span id="action-applylayoutspec">[`applyLayoutSpec`](../workspacelayoutmixin#action-applylayoutspec)</span>, <span id="action-moveviewtonewtab">[`moveViewToNewTab`](../workspacelayoutmixin#action-moveviewtonewtab)</span>, <span id="action-moveviewtosplit">[`moveViewToSplit`](../workspacelayoutmixin#action-moveviewtosplit)</span>, <span id="action-moveviewtotab">[`moveViewToTab`](../workspacelayoutmixin#action-moveviewtotab)</span>, <span id="action-homeunassignedviews">[`homeUnassignedViews`](../workspacelayoutmixin#action-homeunassignedviews)</span>, <span id="action-setpendingmove">[`setPendingMove`](../workspacelayoutmixin#action-setpendingmove)</span>, <span id="action-tileviews">[`tileViews`](../workspacelayoutmixin#action-tileviews)</span>, <span id="action-layoutviews">[`layoutViews`](../workspacelayoutmixin#action-layoutviews)</span>

From [AppSessionMixin](../appsessionmixin): <span id="action-renamecurrentsession">[`renameCurrentSession`](../appsessionmixin#action-renamecurrentsession)</span>

From [AssembliesMixin](../assembliesmixin): <span id="action-addsessionassembly">[`addSessionAssembly`](../assembliesmixin#action-addsessionassembly)</span>, <span id="action-addassembly">[`addAssembly`](../assembliesmixin#action-addassembly)</span>, <span id="action-removeassembly">[`removeAssembly`](../assembliesmixin#action-removeassembly)</span>, <span id="action-removesessionassembly">[`removeSessionAssembly`](../assembliesmixin#action-removesessionassembly)</span>, <span id="action-addtemporaryassembly">[`addTemporaryAssembly`](../assembliesmixin#action-addtemporaryassembly)</span>, <span id="action-removetemporaryassembly">[`removeTemporaryAssembly`](../assembliesmixin#action-removetemporaryassembly)</span>, <span id="action-editassembly">[`editAssembly`](../assembliesmixin#action-editassembly)</span>

From [SessionTracksManagerSessionMixin](../sessiontracksmanagersessionmixin): <span id="action-addsessiontrackconf">[`addSessionTrackConf`](../sessiontracksmanagersessionmixin#action-addsessiontrackconf)</span>, <span id="action-publishtrackconf">[`publishTrackConf`](../sessiontracksmanagersessionmixin#action-publishtrackconf)</span>, <span id="action-addtrackconf">[`addTrackConf`](../sessiontracksmanagersessionmixin#action-addtrackconf)</span>, <span id="action-updatetrackconfiguration">[`updateTrackConfiguration`](../sessiontracksmanagersessionmixin#action-updatetrackconfiguration)</span>, <span id="action-savependingtrackedits">[`savePendingTrackEdits`](../sessiontracksmanagersessionmixin#action-savependingtrackedits)</span>, <span id="action-promotetrackconfigdeltas">[`promoteTrackConfigDeltas`](../sessiontracksmanagersessionmixin#action-promotetrackconfigdeltas)</span>, <span id="action-resettrackconfiguration">[`resetTrackConfiguration`](../sessiontracksmanagersessionmixin#action-resettrackconfiguration)</span>, <span id="action-deletetrackconf">[`deleteTrackConf`](../sessiontracksmanagersessionmixin#action-deletetrackconf)</span>, <span id="action-deletetrackconfwithundo">[`deleteTrackConfWithUndo`](../sessiontracksmanagersessionmixin#action-deletetrackconfwithundo)</span>, <span id="action-deletetrackconfswithundo">[`deleteTrackConfsWithUndo`](../sessiontracksmanagersessionmixin#action-deletetrackconfswithundo)</span>, <span id="action-restoretrackconf">[`restoreTrackConf`](../sessiontracksmanagersessionmixin#action-restoretrackconf)</span>

From [BaseSessionModel](../basesessionmodel): <span id="action-setselection">[`setSelection`](../basesessionmodel#action-setselection)</span>, <span id="action-clearselection">[`clearSelection`](../basesessionmodel#action-clearselection)</span>, <span id="action-sethovered">[`setHovered`](../basesessionmodel#action-sethovered)</span>, <span id="action-sethighlightsvisible">[`setHighlightsVisible`](../basesessionmodel#action-sethighlightsvisible)</span>, <span id="action-sethighlightlabelsvisible">[`setHighlightLabelsVisible`](../basesessionmodel#action-sethighlightlabelsvisible)</span>, <span id="action-addhighlight">[`addHighlight`](../basesessionmodel#action-addhighlight)</span>, <span id="action-removehighlight">[`removeHighlight`](../basesessionmodel#action-removehighlight)</span>, <span id="action-updatehighlight">[`updateHighlight`](../basesessionmodel#action-updatehighlight)</span>, <span id="action-sethighlights">[`setHighlights`](../basesessionmodel#action-sethighlights)</span>, <span id="action-setpreferenceoverride">[`setPreferenceOverride`](../basesessionmodel#action-setpreferenceoverride)</span>, <span id="action-clearpreferenceoverrides">[`clearPreferenceOverrides`](../basesessionmodel#action-clearpreferenceoverrides)</span>, <span id="action-clearpreferenceoverride">[`clearPreferenceOverride`](../basesessionmodel#action-clearpreferenceoverride)</span>, <span id="action-setscrollzoom">[`setScrollZoom`](../basesessionmodel#action-setscrollzoom)</span>, <span id="action-setname">[`setName`](../basesessionmodel#action-setname)</span>, <span id="action-setfocusedviewid">[`setFocusedViewId`](../basesessionmodel#action-setfocusedviewid)</span>, <span id="action-removeactivedialog">[`removeActiveDialog`](../basesessionmodel#action-removeactivedialog)</span>, <span id="action-queuedialog">[`queueDialog`](../basesessionmodel#action-queuedialog)</span>, <span id="action-removedialog">[`removeDialog`](../basesessionmodel#action-removedialog)</span>

From [SnackbarModel](../snackbarmodel): <span id="action-notify">[`notify`](../snackbarmodel#action-notify)</span>, <span id="action-notifyerror">[`notifyError`](../snackbarmodel#action-notifyerror)</span>, <span id="action-seterrordialog">[`setErrorDialog`](../snackbarmodel#action-seterrordialog)</span>, <span id="action-pushsnackbarmessage">[`pushSnackbarMessage`](../snackbarmodel#action-pushsnackbarmessage)</span>, <span id="action-notifyprogress">[`notifyProgress`](../snackbarmodel#action-notifyprogress)</span>, <span id="action-setsnackbarprogress">[`setSnackbarProgress`](../snackbarmodel#action-setsnackbarprogress)</span>, <span id="action-popsnackbarmessage">[`popSnackbarMessage`](../snackbarmodel#action-popsnackbarmessage)</span>, <span id="action-removesnackbarmessage">[`removeSnackbarMessage`](../snackbarmodel#action-removesnackbarmessage)</span>, <span id="action-removesnackbarentry">[`removeSnackbarEntry`](../snackbarmodel#action-removesnackbarentry)</span>

From [MultipleViewsSessionMixin](../multipleviewssessionmixin): <span id="action-moveviewdown">[`moveViewDown`](../multipleviewssessionmixin#action-moveviewdown)</span>, <span id="action-moveviewup">[`moveViewUp`](../multipleviewssessionmixin#action-moveviewup)</span>, <span id="action-moveviewtotop">[`moveViewToTop`](../multipleviewssessionmixin#action-moveviewtotop)</span>, <span id="action-moveviewtobottom">[`moveViewToBottom`](../multipleviewssessionmixin#action-moveviewtobottom)</span>, <span id="action-orderviews">[`orderViews`](../multipleviewssessionmixin#action-orderviews)</span>, <span id="action-addview">[`addView`](../multipleviewssessionmixin#action-addview)</span>, <span id="action-replaceview">[`replaceView`](../multipleviewssessionmixin#action-replaceview)</span>, <span id="action-removeview">[`removeView`](../multipleviewssessionmixin#action-removeview)</span>, <span id="action-takeoutviewsmissingfrom">[`takeOutViewsMissingFrom`](../multipleviewssessionmixin#action-takeoutviewsmissingfrom)</span>, <span id="action-setstickyviewheaders">[`setStickyViewHeaders`](../multipleviewssessionmixin#action-setstickyviewheaders)</span>, <span id="action-setuseworkspaces">[`setUseWorkspaces`](../multipleviewssessionmixin#action-setuseworkspaces)</span>, <span id="action-launchview">[`launchView`](../multipleviewssessionmixin#action-launchview)</span>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="action-setdrawerposition">[`setDrawerPosition`](../drawerwidgetsessionmixin#action-setdrawerposition)</span>, <span id="action-updatedrawerwidth">[`updateDrawerWidth`](../drawerwidgetsessionmixin#action-updatedrawerwidth)</span>, <span id="action-resizedrawer">[`resizeDrawer`](../drawerwidgetsessionmixin#action-resizedrawer)</span>, <span id="action-addwidget">[`addWidget`](../drawerwidgetsessionmixin#action-addwidget)</span>, <span id="action-showwidget">[`showWidget`](../drawerwidgetsessionmixin#action-showwidget)</span>, <span id="action-hidewidget">[`hideWidget`](../drawerwidgetsessionmixin#action-hidewidget)</span>, <span id="action-minimizewidgetdrawer">[`minimizeWidgetDrawer`](../drawerwidgetsessionmixin#action-minimizewidgetdrawer)</span>, <span id="action-showwidgetdrawer">[`showWidgetDrawer`](../drawerwidgetsessionmixin#action-showwidgetdrawer)</span>, <span id="action-popoutwidget">[`popoutWidget`](../drawerwidgetsessionmixin#action-popoutwidget)</span>, <span id="action-returnwidgettodrawer">[`returnWidgetToDrawer`](../drawerwidgetsessionmixin#action-returnwidgettodrawer)</span>, <span id="action-setmodalwidgets">[`setModalWidgets`](../drawerwidgetsessionmixin#action-setmodalwidgets)</span>, <span id="action-hideallwidgets">[`hideAllWidgets`](../drawerwidgetsessionmixin#action-hideallwidgets)</span>, <span id="action-closemodalwidget">[`closeModalWidget`](../drawerwidgetsessionmixin#action-closemodalwidget)</span>, <span id="action-openwidget">[`openWidget`](../drawerwidgetsessionmixin#action-openwidget)</span>, <span id="action-editconfiguration">[`editConfiguration`](../drawerwidgetsessionmixin#action-editconfiguration)</span>

From [ThemeManagerSessionMixin](../thememanagersessionmixin): <span id="action-setthemename">[`setThemeName`](../thememanagersessionmixin#action-setthemename)</span>, <span id="action-notedarkreader">[`noteDarkReader`](../thememanagersessionmixin#action-notedarkreader)</span>, <span id="action-setsystemprefersdark">[`setSystemPrefersDark`](../thememanagersessionmixin#action-setsystemprefersdark)</span>, <span id="action-setsystemthemeoverride">[`setSystemThemeOverride`](../thememanagersessionmixin#action-setsystemthemeoverride)</span>, <span id="action-setthememode">[`setThemeMode`](../thememanagersessionmixin#action-setthememode)</span>

</details>
