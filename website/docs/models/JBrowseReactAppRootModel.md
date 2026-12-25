---
id: jbrowsereactapprootmodel
title: JBrowseReactAppRootModel
description: "Holds the top-level state of the embeddable JBrowse React app: the loaded config, the session, internet accounts and the app menus."
sidebar_label: Root -> JBrowseReactAppRootModel
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. [View source](https://github.com/GMOD/jbrowse-components/blob/main/products/jbrowse-react-app/src/rootModel/rootModel.ts).

Holds the top-level state of the embeddable JBrowse React app: the loaded
config, the session, internet accounts and the app menus.

Many properties of the root model are available through the session, and
we generally prefer using the session model (via e.g. `getSession`) over the
root model (via e.g. `getRoot`) in plugin code.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-menubar">**menuBar**</span><br><code><a href="../../config/viewpart">ViewPartConfig</a></code> · default <code>{}</code> | The app bar across the top, a [](/docs/config/viewpart) object: `{ show: false }` leaves out the menus, the session name and the host's `headerButtons`. |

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
| <span id="volatile-pluginsupdatedcallback">**pluginsUpdatedCallback**</span><br><code>((args: PluginsUpdate) =&gt; void) &#124; undefined</code> | host hook for PluginsUpdated, set from createViewState's `onPluginsUpdated`. Undefined means the host didn't ask to handle it. |

<details class="inherited-members" data-pagefind-ignore>
<summary>10 inherited volatiles from 4 models</summary>

From [HoldsKeysMixin](../holdskeysmixin): <span id="volatile-holdskeys">[`holdsKeys`](../holdskeysmixin#volatile-holdskeys)</span>

From [PluginsUpdatedMixin](../pluginsupdatedmixin): <span id="volatile-pluginsupdated">[`pluginsUpdated`](../pluginsupdatedmixin#volatile-pluginsupdated)</span>

From [RootAppMenuMixin](../rootappmenumixin): <span id="volatile-mutablemenuactions">[`mutableMenuActions`](../rootappmenumixin#volatile-mutablemenuactions)</span>

From [BaseRootModel](../baserootmodel): <span id="volatile-rpcmanager">[`rpcManager`](../baserootmodel#volatile-rpcmanager)</span>, <span id="volatile-adminmode">[`adminMode`](../baserootmodel#volatile-adminmode)</span>, <span id="volatile-error">[`error`](../baserootmodel#volatile-error)</span>, <span id="volatile-textsearchmanager">[`textSearchManager`](../baserootmodel#volatile-textsearchmanager)</span>, <span id="volatile-pluginmanager">[`pluginManager`](../baserootmodel#volatile-pluginmanager)</span>, <span id="volatile-detachdisposers">[`detachDisposers`](../baserootmodel#volatile-detachdisposers)</span>, <span id="volatile-assemblymanager">[`assemblyManager`](../baserootmodel#volatile-assemblymanager)</span>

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
| <span id="action-setpluginsupdatedcallback">**setPluginsUpdatedCallback**</span><br><code>(callback: (args: PluginsUpdate) =&gt; void) =&gt; void</code> |  |
| <span id="action-startnewsession">**startNewSession**</span><br><code>() =&gt; void</code> | File > New session. A host calling `setDefaultSession` or `setSession` itself gets no notice. |
| <span id="action-opensessioncopy">**openSessionCopy**</span><br><code>(snapshot: Record&lt;string, unknown&gt;) =&gt; Promise&lt;void&gt;</code> | Opens an imported session file, under a fresh id |

<details class="inherited-members" data-pagefind-ignore>
<summary>18 inherited actions from 5 models</summary>

From [HoldsKeysMixin](../holdskeysmixin): <span id="action-setholdskeys">[`setHoldsKeys`](../holdskeysmixin#action-setholdskeys)</span>

From [PluginsUpdatedMixin](../pluginsupdatedmixin): <span id="action-setpluginsupdated">[`setPluginsUpdated`](../pluginsupdatedmixin#action-setpluginsupdated)</span>

From [RootAppMenuMixin](../rootappmenumixin): <span id="action-appendmenu">[`appendMenu`](../rootappmenumixin#action-appendmenu)</span>, <span id="action-insertmenu">[`insertMenu`](../rootappmenumixin#action-insertmenu)</span>, <span id="action-appendtomenu">[`appendToMenu`](../rootappmenumixin#action-appendtomenu)</span>, <span id="action-insertinmenu">[`insertInMenu`](../rootappmenumixin#action-insertinmenu)</span>, <span id="action-appendtosubmenu">[`appendToSubMenu`](../rootappmenumixin#action-appendtosubmenu)</span>, <span id="action-insertinsubmenu">[`insertInSubMenu`](../rootappmenumixin#action-insertinsubmenu)</span>

From [InternetAccountsMixin](../internetaccountsmixin): <span id="action-initializeinternetaccount">[`initializeInternetAccount`](../internetaccountsmixin#action-initializeinternetaccount)</span>, <span id="action-createephemeralinternetaccount">[`createEphemeralInternetAccount`](../internetaccountsmixin#action-createephemeralinternetaccount)</span>, <span id="action-findappropriateinternetaccount">[`findAppropriateInternetAccount`](../internetaccountsmixin#action-findappropriateinternetaccount)</span>

From [BaseRootModel](../baserootmodel): <span id="action-seterror">[`setError`](../baserootmodel#action-seterror)</span>, <span id="action-adddetachdisposer">[`addDetachDisposer`](../baserootmodel#action-adddetachdisposer)</span>, <span id="action-detach">[`detach`](../baserootmodel#action-detach)</span>, <span id="action-setsession">[`setSession`](../baserootmodel#action-setsession)</span>, <span id="action-setdefaultsession">[`setDefaultSession`](../baserootmodel#action-setdefaultsession)</span>, <span id="action-setsessionpath">[`setSessionPath`](../baserootmodel#action-setsessionpath)</span>, <span id="action-renamecurrentsession">[`renameCurrentSession`](../baserootmodel#action-renamecurrentsession)</span>

</details>
