---
id: assembliesmixin
title: AssembliesMixin
description: "Adds sessionAssemblies (admin-aware, persisted-with-session assemblies) and temporaryAssemblies (used for ad-hoc read-vs-ref style assemblies)."
sidebar_label: Mixin -> AssembliesMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/app-core/src/Assemblies/AssembliesMixin.ts).

Adds `sessionAssemblies` (admin-aware, persisted-with-session assemblies) and
`temporaryAssemblies` (used for ad-hoc read-vs-ref style assemblies).

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-sessionassemblies">**sessionAssemblies**</span><br><code><a href="../../config/baseassembly">BaseAssemblyConfig</a>[]</code> · default <code>[]</code> |  |
| <span id="property-temporaryassemblies">**temporaryAssemblies**</span><br><code><a href="../../config/baseassembly">BaseAssemblyConfig</a>[]</code> · default <code>[]</code> |  |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-takenassemblynames">**takenAssemblyNames**</span><br><code>string[]</code> | Every name and alias `findAssemblyConf` answers for, so a form can refuse one before doing work under it. |
| <span id="getter-assemblies">**assemblies**</span><br><code><a href="../../config/baseassembly">BaseAssemblyConfig</a>[]</code> | sessionAssemblies plus jbrowse config assemblies. Does not include temporaryAssemblies; this is the list shown in the AssemblySelector dropdown. |
| <span id="getter-assemblynames">**assemblyNames**</span><br><code>string[]</code> | names of the assemblies returned by the `assemblies` getter |

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-findassemblyconf">**findAssemblyConf**</span><br><code>(name: string) =&gt; <a href="../../config/baseassembly">BaseAssemblyConfig</a> &#124; undefined</code> | The assembly config whose name or one of whose aliases is `name`, from any of the three arrays the assemblyManager draws on, or undefined.<br><br>One namespace, because the manager looks a name up across all three and the first config with it wins: a second one would be listed and never used. So each add path checks all three, not just the array it pushes to. Aliases count too: a new assembly named `GRCh38` beside an `hg38` aliased `GRCh38` would leave `get('GRCh38')` to array order. |
| <span id="method-caneditassembly">**canEditAssembly**</span><br><code>(name: string) =&gt; boolean</code> | A session assembly is always the user's to change; one from the config is only an admin's. |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-addsessionassembly">**addSessionAssembly**</span><br><code>(conf: AnyConfiguration) =&gt; <a href="../../config/baseassembly">BaseAssemblyConfig</a></code> |  |
| <span id="action-addassembly">**addAssembly**</span><br><code>(conf: AnyConfiguration) =&gt; void</code> |  |
| <span id="action-removeassembly">**removeAssembly**</span><br><code>(name: string) =&gt; void</code> | Its sequence track is hidden first: the track's config is the assembly's, so one left open would throw wherever it is read. The feature track a GenBank file brought with its sequence goes with it. One from the config goes as an undoable step, since the history snapshots the session alone. |
| <span id="action-removesessionassembly">**removeSessionAssembly**</span><br><code>(assemblyName: string) =&gt; void</code> |  |
| <span id="action-addtemporaryassembly">**addTemporaryAssembly**</span><br><code>(conf: AnyConfiguration) =&gt; <a href="../../config/baseassembly">BaseAssemblyConfig</a></code> | used for read vs ref type assemblies. |
| <span id="action-removetemporaryassembly">**removeTemporaryAssembly**</span><br><code>(name: string) =&gt; void</code> |  |
| <span id="action-editassembly">**editAssembly**</span><br><code>(name: string) =&gt; void</code> | Opens the assembly manager on that assembly's editor |
