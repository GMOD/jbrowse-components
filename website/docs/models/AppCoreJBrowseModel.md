---
id: appcorejbrowsemodel
title: AppCoreJBrowseModel
description: "Holds the loaded config file, usually at rootModel.jbrowse, with actions that add and remove its assemblies and tracks."
sidebar_label: Root -> AppCoreJBrowseModel
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/app-core/src/JBrowseModel/index.ts).

Holds the loaded config file, usually at `rootModel.jbrowse`, with actions
that add and remove its assemblies and tracks. The model builds on the
[JBrowseRootConfig](/docs/config/jbrowserootconfig) config model, which a
state model can do because a config model is itself an MST tree.

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-assemblynames">**assemblyNames**</span><br><code>string[]</code> |  |
| <span id="getter-rpcmanager">**rpcManager**</span><br><code>RpcManager</code> |  |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-addassemblyconf">**addAssemblyConf**</span><br><code>(conf: AnyConfiguration) =&gt; <a href="../../config/baseassembly">BaseAssemblyConfig</a></code> |  |
| <span id="action-removeassemblyconf">**removeAssemblyConf**</span><br><code>(assemblyName: string) =&gt; void</code> |  |
| <span id="action-addtrackconf">**addTrackConf**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(loose: {…}, index?: number) =&gt; TrackConfigEntry</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(loose: { trackId: string; type?: string; }, index?: number) =&gt; TrackConfigEntry</code></pre></dialog></span> | Appends, or inserts at `index`, which is how an undone delete puts a track back where it was. A `trackId` already in the catalog returns that entry when the config matches it and throws when it differs. |
| <span id="action-addconnectionconf">**addConnectionConf**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(connectionConf: AnyConfiguration) =&gt; BaseConnectionConfig &amp; {…}</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(connectionConf: AnyConfiguration) =&gt; <a href="../../config/baseconnection">BaseConnectionConfig</a> &amp; { readonly [key: string]: unknown; }</code></pre></dialog></span> | Adds to the config's own `connections`, which every visitor to this instance loads. Takes a snapshot as readily as a built config model — the array coerces — since callers hand it plain JSON (a session spec's `sessionConnections`, the CLI's add-connection output). A `connectionId` already in the config returns that connection. |
| <span id="action-deleteconnectionconf">**deleteConnectionConf**</span><br><code>(configuration: AnyConfigurationModel) =&gt; boolean</code> |  |
| <span id="action-deletetrackconf">**deleteTrackConf**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackConf: AnyConfigurationModel &#124; {…}) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackConf: AnyConfigurationModel &#124; { trackId: string; }) =&gt; void</code></pre></dialog></span> |  |
| <span id="action-updatetrackconf">**updateTrackConf**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackConf: { [key: string]: unknown; … }) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackConf: { [key: string]: unknown; trackId: string; }) =&gt; void</code></pre></dialog></span> | Updates an existing track configuration. Used to sync editable configs back to the frozen tracks array. A trackId the array repeats replaces its last entry, the one the session resolves it to. |
| <span id="action-addplugin">**addPlugin**</span><br><code>(pluginDefinition: PluginDefinition) =&gt; void</code> |  |
| <span id="action-removeplugin">**removePlugin**</span><br><code>(pluginDefinition: PluginDefinition) =&gt; void</code> | Removes the entry the loaded copy came from — the version-pinned definition, or the bare store ref that resolved to it. Not every entry sharing a name or a ref, so the update flow's remove-then-add swaps one version for another; `holdsPluginVersion` argues both halves. |
| <span id="action-setdefaultsessionconf">**setDefaultSessionConf**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(sessionConf: IStateTreeNode &#124; { name: string; … }) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(sessionConf: IStateTreeNode &#124; { name: string; [key: string]: unknown; }) =&gt; void</code></pre></dialog></span> | takes the live session or a plain session snapshot |
| <span id="action-addinternetaccountconf">**addInternetAccountConf**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(internetAccountConf) =&gt; BaseInternetAccountConfig &amp; {…}</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(internetAccountConf: AnyConfigurationModel) =&gt; <a href="../../config/baseinternetaccount">BaseInternetAccountConfig</a> &amp; { readonly [key: string]: unknown; }</code></pre></dialog></span> |  |
| <span id="action-deleteinternetaccountconf">**deleteInternetAccountConf**</span><br><code>(configuration: AnyConfigurationModel) =&gt; boolean</code> |  |
