---
id: jbrowsedesktoprootmodel
title: JBrowseDesktopRootModel
description: "Holds JBrowse Desktop's top-level state: the loaded config, the session, internet accounts, undo history, the app menus and the text-indexing jobs."
sidebar_label: Root -> JBrowseDesktopRootModel
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. [View source](https://github.com/GMOD/jbrowse-components/blob/main/products/jbrowse-desktop/src/rootModel/rootModel.ts).

Holds JBrowse Desktop's top-level state: the loaded config, the session,
internet accounts, undo history, the app menus and the text-indexing jobs.

Many properties of the root model are available through the session, and
we generally prefer using the session model (via e.g. `getSession`) over the
root model (via e.g. `getRoot`) in plugin code.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-jobsmanager">**jobsManager**</span><br><code>JobsManager</code> · default <code>{}</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>5 inherited properties from 3 models</summary>

From [HistoryManagementMixin](../historymanagementmixin): <span id="property-history">[`history`](../historymanagementmixin#property-history)</span>

From [InternetAccountsMixin](../internetaccountsmixin): <span id="property-internetaccounts">[`internetAccounts`](../internetaccountsmixin#property-internetaccounts)</span>

From [BaseRootModel](../baserootmodel): <span id="property-jbrowse">[`jbrowse`](../baserootmodel#property-jbrowse)</span>, <span id="property-session">[`session`](../baserootmodel#property-session)</span>, <span id="property-sessionpath">[`sessionPath`](../baserootmodel#property-sessionpath)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-version">**version**</span><br><code>string</code> |  |
| <span id="volatile-adminmode">**adminMode**</span><br><code>boolean</code> |  |
| <span id="volatile-opennewsessioncallback">**openNewSessionCallback**</span><br><code>(_path: string) =&gt; Promise&lt;void&gt;</code> |  |
| <span id="volatile-openlinkcallback">**openLinkCallback**</span><br><code>(_link: string, _signal?: AbortSignal) =&gt; Promise&lt;void&gt;</code> |  |
| <span id="volatile-returntostartscreencallback">**returnToStartScreenCallback**</span><br><code>() =&gt; void</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>8 inherited volatiles from 3 models</summary>

From [PluginsUpdatedMixin](../pluginsupdatedmixin): <span id="volatile-pluginsupdated">[`pluginsUpdated`](../pluginsupdatedmixin#volatile-pluginsupdated)</span>

From [RootAppMenuMixin](../rootappmenumixin): <span id="volatile-mutablemenuactions">[`mutableMenuActions`](../rootappmenumixin#volatile-mutablemenuactions)</span>

From [BaseRootModel](../baserootmodel): <span id="volatile-rpcmanager">[`rpcManager`](../baserootmodel#volatile-rpcmanager)</span>, <span id="volatile-error">[`error`](../baserootmodel#volatile-error)</span>, <span id="volatile-textsearchmanager">[`textSearchManager`](../baserootmodel#volatile-textsearchmanager)</span>, <span id="volatile-pluginmanager">[`pluginManager`](../baserootmodel#volatile-pluginmanager)</span>, <span id="volatile-detachdisposers">[`detachDisposers`](../baserootmodel#volatile-detachdisposers)</span>, <span id="volatile-assemblymanager">[`assemblyManager`](../baserootmodel#volatile-assemblymanager)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-menus">**menus**</span><br><code>() =&gt; Menu[]</code> |  |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setopennewsessioncallback">**setOpenNewSessionCallback**</span><br><code>(cb: (arg: string) =&gt; Promise&lt;void&gt;) =&gt; void</code> |  |
| <span id="action-setopenlinkcallback">**setOpenLinkCallback**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(cb: (link: string, signal?: AbortSignal) =&gt; Promise&lt;…&gt;) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(cb: (link: string, signal?: AbortSignal) =&gt; Promise&lt;void&gt;) =&gt; void</code></pre></dialog></span> | Wired by the Loader to open a JBrowse Web link as a new session (the Loader owns plugin-manager lifecycle, as with openNewSessionCallback). |
| <span id="action-setreturntostartscreencallback">**setReturnToStartScreenCallback**</span><br><code>(cb: () =&gt; void) =&gt; void</code> | Wired by the Loader to tear down this plugin manager and show the start screen (the Loader owns plugin-manager lifecycle). |
| <span id="action-savesession">**saveSession**</span><br><code>(val: SessionSnap, sessionPath?: string) =&gt; Promise&lt;void&gt;</code> |  |
| <span id="action-updatetrackbase">**updateTrackBase**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackConf: { [key: string]: unknown; … }) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackConf: { [key: string]: unknown; trackId: string; }) =&gt; void</code></pre></dialog></span> | Replace a track's base config: its sessionTracks entry when the session owns the track, otherwise its jbrowse.tracks entry. |
| <span id="action-reloadplugins">**reloadPlugins**</span><br><code>() =&gt; Promise&lt;void&gt;</code> | Persist the session, then rebuild the plugin manager from disk so the changed plugin set takes effect. Run by `onPluginsUpdated`, which reports a failure on the session it leaves open |
| <span id="action-sessiontosave">**sessionToSave**</span><br><code>() =&gt; SessionSnap</code> | What a save now would write, pending track edits included. Two that differ say the session was edited between them. |
| <span id="action-flushsession">**flushSession**</span><br><code>() =&gt; Promise&lt;boolean&gt;</code> | Save now rather than waiting out the autosave's 1s throttle. Every path that tears the session down has to call this first. Resolves to whether the session was saved, having reported a failure. |
| <span id="action-opengenomedialog">**openGenomeDialog**</span><br><code>(initialFiles?: FileLocation[]) =&gt; void</code> | Opens the genome dialog, with `initialFiles` already staged in it when given (a drop on the session). |

<details class="inherited-members" data-pagefind-ignore>
<summary>17 inherited actions from 4 models</summary>

From [PluginsUpdatedMixin](../pluginsupdatedmixin): <span id="action-setpluginsupdated">[`setPluginsUpdated`](../pluginsupdatedmixin#action-setpluginsupdated)</span>

From [RootAppMenuMixin](../rootappmenumixin): <span id="action-appendmenu">[`appendMenu`](../rootappmenumixin#action-appendmenu)</span>, <span id="action-insertmenu">[`insertMenu`](../rootappmenumixin#action-insertmenu)</span>, <span id="action-appendtomenu">[`appendToMenu`](../rootappmenumixin#action-appendtomenu)</span>, <span id="action-insertinmenu">[`insertInMenu`](../rootappmenumixin#action-insertinmenu)</span>, <span id="action-appendtosubmenu">[`appendToSubMenu`](../rootappmenumixin#action-appendtosubmenu)</span>, <span id="action-insertinsubmenu">[`insertInSubMenu`](../rootappmenumixin#action-insertinsubmenu)</span>

From [InternetAccountsMixin](../internetaccountsmixin): <span id="action-initializeinternetaccount">[`initializeInternetAccount`](../internetaccountsmixin#action-initializeinternetaccount)</span>, <span id="action-createephemeralinternetaccount">[`createEphemeralInternetAccount`](../internetaccountsmixin#action-createephemeralinternetaccount)</span>, <span id="action-findappropriateinternetaccount">[`findAppropriateInternetAccount`](../internetaccountsmixin#action-findappropriateinternetaccount)</span>

From [BaseRootModel](../baserootmodel): <span id="action-seterror">[`setError`](../baserootmodel#action-seterror)</span>, <span id="action-adddetachdisposer">[`addDetachDisposer`](../baserootmodel#action-adddetachdisposer)</span>, <span id="action-detach">[`detach`](../baserootmodel#action-detach)</span>, <span id="action-setsession">[`setSession`](../baserootmodel#action-setsession)</span>, <span id="action-setdefaultsession">[`setDefaultSession`](../baserootmodel#action-setdefaultsession)</span>, <span id="action-setsessionpath">[`setSessionPath`](../baserootmodel#action-setsessionpath)</span>, <span id="action-renamecurrentsession">[`renameCurrentSession`](../baserootmodel#action-renamecurrentsession)</span>

</details>
