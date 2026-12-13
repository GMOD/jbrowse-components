---
name: view-owned-synthetic-assemblies
description: A comparative view's synthetic assembly lives in `session.temporaryAssemblies`, a list that outlives its owner. Three ways of moving it onto the owner each broke something. Parked 2026-11-09 with no open bug, though one was fixed in the release path since; the untried fourth keeps the list and derives only the removal.
---

# View-owned synthetic assemblies

A read-vs-ref launch and a multi-way lane synthesize an assembly into
`session.temporaryAssemblies`, which outlives its owner; hence
`releaseTemporaryAssemblies` from both `beforeDetach` and `beforeDestroy`, the
lane refcount in `laneHolders.ts`, `installLaneAssemblies` and
`namesTemporaryAssembly`'s guards. Parked by Colin 2026-11-09 as a cleanup with
no user-visible bug; since then `881edadc54` fixed one in `laneHolders.ts`, where
hiding a multi-way track after a re-anchor onto a described lane released the
assembly the new view stood on. Put a design before an adversarial reviewer
first.

A replacement keeps all four of these:

- **The config node is in the session tree the moment the session is**, since
  unloadable tracks are dropped in the action that assigns it, before any
  reaction (`viewTeardown.test.tsx`, "an inline view-local config survives a
  session round trip").
- **A detached session still resolves it** (ADR-069).
- **Assembly lookups do not read the views**: `SvInspectorView.ownViews` depends
  on an assembly, a MobX cycle.
- **Two displays can share a lane**: one config node per name in the tree.

Tried, each broke one: the owner holding the config node (two displays of one
lane make `assembly.configuration` ambiguous); the owner declaring a snapshot
and an autorun keeping nodes (`76c3988871`, reverted: the node is one reaction
late and the read's sequence track was dropped); nodes derived in a getter (the
`ownViews` cycle). In any design the per-launch stamp in the read assembly's
name stays, and a walk for declarations stops at the view, since reading
`track.displays[]` builds every lazy track.

**Proposal**: keep adding as today, derive only removal. The session records
which temporary assemblies are view-owned (a persisted name set), owners declare
the names they draw, and one autorun removes a view-owned name no open view
declares. A late removal is harmless where a late add was not. It retires the
release hooks, the refcount and `installLaneAssemblies`. Check it against
`SvInspectorView`; `clearView` would drop the assembly at once.
