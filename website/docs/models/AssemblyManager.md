---
id: assemblymanager
title: AssemblyManager
description: "Keeps an Assembly for each assembly in the config and the session, and looks one up by name or alias."
sidebar_label: Assembly Management -> AssemblyManager
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/assemblyManager/assemblyManager.ts).

Keeps an `Assembly` for each assembly in the config and the session, and
looks one up by name or alias. A loaded assembly's regions, aliases and
refName maps hold until a page reload, even after an Assembly Editor edit: a
reload reaction and load epoch for live edits were built and backed out.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-assemblies">**assemblies**</span><br><code><a href="../assembly">Assembly</a>[]</code> | this is automatically managed by an autorun which looks in the parent session.assemblies, session.sessionAssemblies, and session.temporaryAssemblies |

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-unrecognizedreports">**unrecognizedReports**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ report(session: unknown, name: string, handlerCount: number,…</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ report(session: unknown, name: string, handlerCount: number, fire: () =&gt; unknown): void; reportFor(session: unknown, name: string): { handled: boolean; claim?: Promise&lt;void&gt;; } &#124; undefined; }</code></pre></dialog></span> | rate limiter for `get`'s `Core-handleUnrecognizedAssembly` reports, so each unknown name reaches the extension point once per session |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-assemblynamemap">**assemblyNameMap**</span><br><code>Record&lt;string, <a href="../assembly">Assembly</a>&gt;</code> |  |
| <span id="getter-assemblynameslist">**assemblyNamesList**</span><br><code>string[]</code> | the canonical name of every configured assembly, read the way the afterAttach autorun names the models it builds |
| <span id="getter-confbyname">**confByName**</span><br><code>Map&lt;string, <a href="../../config/baseassembly">BaseAssemblyConfig</a>&gt;</code> | Every name in the configs: each assembly's `name` and its `aliases`, mapped to its config, which exists before the assembly's model does. What has checks before the models exist, and resolved by the same precedence as `assemblyNameMap`. |
| <span id="getter-assemblylist">**assemblyList**</span><br><code><a href="../../config/baseassembly">BaseAssemblyConfig</a>[]</code> | combined jbrowse.assemblies, session.sessionAssemblies, and session.temporaryAssemblies |
| <span id="getter-rpcmanager">**rpcManager**</span><br><code>RpcManager</code> |  |

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-getcanonicalassemblyname">**getCanonicalAssemblyName**</span><br><code>(asmName: string) =&gt; string</code> |  |
| <span id="method-getdisplayname">**getDisplayName**</span><br><code>(asmName: string) =&gt; string</code> |  |
| <span id="method-get">**get**</span><br><code>(asmName: string) =&gt; <a href="../assembly">Assembly</a> &#124; undefined</code> | The assembly `asmName` names, or undefined. For a name the manager has no assembly for, calls `Core-handleUnrecognizedAssembly` so a plugin can supply it. That side effect is unwanted for a caller only asking *whether* the session has the assembly, which should use has. Each name is reported at most once per session, since a handler resolves it out of band and the assembly turning up is itself the reactive signal. |
| <span id="method-has">**has**</span><br><code>(asmName: string) =&gt; boolean</code> | Whether the session has this assembly. Use this, not `get`, to ask only whether the assembly is present: `!has(name)` is exactly the condition under which `get` reports `name` to `Core-handleUnrecognizedAssembly`, so probing with `get` tells every installed plugin to go resolve a name that a caller supplying the assembly itself (a hub connection, MAF row navigation) is about to create. |
| <span id="method-loadingassembly">**loadingAssembly**</span><br><code>(asmNames: string[]) =&gt; <a href="../assembly">Assembly</a> &#124; undefined</code> | The first of `asmNames` that hasn't finished loading — the one a view blocked on them is waiting for, and whose `statusMessage` / `statusProgress` its spinner should show. Returns the assembly itself (a stable reference, so a consuming getter doesn't invalidate on every read) or undefined once they are all loaded.<br><br>Reads the name map rather than calling `get`: a view's loading getter runs during render, and `get` reports an unknown name to `Core-handleUnrecognizedAssembly`, whose handler may add a connection to the session mid-render. |
| <span id="method-settleassemblyresolution">**settleAssemblyResolution**</span><br><code>(assemblyName: string) =&gt; Promise&lt;void&gt;</code> | Wait out whatever might still be about to supply `assemblyName`, and resolve once nothing is.<br><br>Resolution is a chain of events, not a duration: a handler probes and adds a connection, the connection fetches a config, the config's assemblies are added to the session. Each link is observable, so this method waits on each instead of guessing a delay.<br><br>- the handler's promise, if it returned one, covers the part before the session gains anything to watch (the hubs plugin's HEAD probe)<br>- any connection still fetching could be providing the assembly, so its `loading` flag going false is the next event. Every loading connection counts, not just one naming this assembly: a connection config need not declare what it will turn out to provide, and waiting for one connection too many costs a moment while missing one returns the wrong answer.<br><br>A handler that returned nothing gets UNDECLARED_HANDLER_GRACE_MS instead, because it left nothing to wait on. |
| <span id="method-waitforassembly">**waitForAssembly**</span><br><code>(assemblyName: string) =&gt; Promise&lt;<a href="../assembly">Assembly</a> &#124; undefined&gt;</code> | use this method instead of assemblyManager.get(assemblyName) to get an assembly with regions loaded |
| <span id="method-requireassembly">**requireAssembly**</span><br><code>(assemblyName: string) =&gt; Promise&lt;<a href="../assembly">Assembly</a>&gt;</code> | waitForAssembly, but a name that cannot be resolved is an error rather than an `undefined` for the caller to interpret.<br><br>Use it where a missing assembly produces a wrong result with no error. A refName map is one case: an empty map means an adapter gets queried with un-renamed refNames, finds nothing, and the track draws blank. Throwing here shows the assembly name to the user, who can add the assembly or fix the track.<br><br>`waitForAssembly` returns only once every handler and connection that could supply the name has finished, so an unresolved name here is final and throwing does not race a late load. |
| <span id="method-getrefnamemapforadapter">**getRefNameMapForAdapter**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(adapterConf, assemblyName, opts) =&gt; Promise&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(adapterConf: AdapterConf, assemblyName: string &#124; undefined, opts: AssemblyBaseOpts) =&gt; Promise&lt;RefNameAliases&gt;</code></pre></dialog></span> | The refName map for an adapter under `assemblyName`. Throws if the assembly cannot be resolved — see requireAssembly. No `assemblyName` at all is not a failure, just nothing to rename. |
| <span id="method-isvalidrefname">**isValidRefName**</span><br><code>(refName: string, assemblyName: string) =&gt; boolean</code> |  |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-removeassembly">**removeAssembly**</span><br><code>(asm: <a href="../assembly">Assembly</a>) =&gt; void</code> | private: you would generally want to add to manipulate jbrowse.assemblies, session.sessionAssemblies, or session.temporaryAssemblies instead of using this directly |
| <span id="action-addassembly">**addAssembly**</span><br><code>(configuration: <a href="../../config/baseassembly">BaseAssemblyConfig</a>) =&gt; void</code> | private: you would generally want to add to manipulate jbrowse.assemblies, session.sessionAssemblies, or session.temporaryAssemblies instead of using this directly<br><br>this can take an active instance of an assembly, in which case it is referred to, or it can take an identifier e.g. assembly name, which is used as a reference. snapshots cannot be used |
