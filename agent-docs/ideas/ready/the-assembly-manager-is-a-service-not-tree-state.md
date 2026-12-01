---
name: the-assembly-manager-is-a-service-not-tree-state
description: AssemblyManager is an MST model whose one property an autorun rebuilds from config, so it pays the tree lifecycle without using snapshots, undo or patches. It becomes a plain MobX class with the same members, and core exports a named `Assembly` type.
---

# The assembly manager is a service, not tree state

**Ruling: do it**, with a named `Assembly` type exported from core so Apollo's
next build compiles, and a ledger entry in `reference/PLUGIN_ABI_STABILITY.md`.
Colin tells Apollo of the export before the release.

`assemblyManagerFactory`'s one property, `assemblies`, is rebuilt from
`assemblyList` by an `afterAttach` autorun with a self-write under `untracked`.
Nothing reads an assembly as a snapshot, undoes it or listens to patches. The
tree costs a startup window (`has()` falls back to `confByName`), the orphan
pass in `reconcile`, ADR-069's liveness rules, and type weight
(`scripts/moduleClosure.ts` would say how much of it goes, since
`Assembly.configuration` stays a config node).

The change: a plain MobX class, a computed `Map<name, Assembly>` built lazily,
same public members, as `RpcManager` is. Persisted or undoable state is MST; a
service derived from config is plain MobX.

Read from outside (this repo, `publishedPluginReads.json`, `~/src` plugins,
2026-11-17): Apollo and the assistant chatbot read `assemblies` as an array and
Apollo calls `getConf(assembly, …)`, which needs only `.configuration`; keep
`configuration`, `name`, `aliases`, `error`, `initialized`. Apollo types one as
`Instance<ReturnType<typeof assemblyManager>>['assemblies'][0]`. Nothing found
calls an MST function on an assembly; a plugin outside the search that does
breaks with no warning.

Not proposed: an MST-free render-core lifecycle (until render-core alone has a
user), and plain config objects in the worker (no number, and an adapter that
treats `this.config` as a node breaks silently).
