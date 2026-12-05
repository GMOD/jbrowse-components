---
name: jb-surface-changes-awaiting-the-eval-matrix
description: "Changes to what an agent types or is told through `jb`, each an A/B against the kept eval baseline: a shorter `jb.help`, a Web result envelope, `applyDisplaySettings({ type })` switching display, skipping the idle settle; the cut of the helpers the tree already answers, decided and waiting on its own A/B."
---

# `jb` surface changes awaiting the eval matrix

Each an A/B against the kept baseline
(`scripts/agent-evals/CLAUDE.md`) once the variant-server matrix is
rebuilt ([mcp-docs-site-pages-and-always-load](mcp-docs-site-pages-and-always-load.md)):

- **`jb.help` shrunk to the contract**, the 1,000-character clip warning,
  the helper names and the topic list, which `jb.describeSlots` and
  `jb.docs(topic)` answer: today it is every `jb.docs` topic joined. A/B by
  patching `window.jb.help` through `pageBridge.ts`.
- **A Web result envelope** (`jb.run`), or telling the agent to end each
  evaluation with `await jb.waitReady()`.
- **`applyDisplaySettings({ type })` switching display type**, which today
  only a first show or `view.launchTrack` settings do.
- **Skipping the trailing settle on a call that changed nothing**
  (`SETTLE_AFTER_CODE_MS`).

**Sizing the run**: a variant that changes one helper (the
`applyDisplaySettings` throw) can run
only the tasks whose baseline runs reached that route (`jbUsage.ts`), plus the
tasks the variant should push onto it. A briefing change (`jb.help`, `alwaysLoad`,
the settle skip) reaches every task and needs the full
grid. The headline number is the tutorials set (47 of 94 tasks), which nothing
is tuned on.

Decided: `jb.setSession` is gone. The 2026-12-04 Desktop baselines
(`~/agent-evals/2026-12-04-desktop-{dev,tutorials}-sonnet/summary.json`) called
it 2 times across 73 tasks and 0 in dev, where `edit-session-document`, the
task written for it, passed through model actions; it also raced its own
restore. The route instead: actions on `jb.session` (`setName`, `closeView`,
`view.hideTrack`), and `jb.addView` / `jb.loadSessionSpec` to build.

Decided, not landed: `jb` is handles on the live tree, and the helpers that
re-implemented a model getter or action are cut, each taught by its tree route
(`agent-docs/handoffs/jb-cut-to-mst-handles.md`). Their calls in the
2026-12-04 Desktop baselines, dev then tutorials:

- `jb.view()`, 9 and 70: `jb.session.views.find(v => v.id === id)`, a
  synteny view's rows `view.views`.
- `jb.trackModel()`, 24 and 85: `view.getTrack(trackId)`, or a synteny band's
  `view.trackContainers[i].tracks`.
- `jb.visibleRegions()`, 5 and 17: `view.visibleWholeBaseRegions` after
  `jb.waitReady()`.
- `jb.inspect()`, 2 and 18: `jb.mst.getMembers(node)` and
  `jb.mst.getSnapshot(node)`.
- `jb.listTracks()`, 13 and 55: `jb.session.trackCatalog`, a new session getter.
- `jb.addTrack`'s catalog form and showing half: `view.launchTrack(trackId, {},
  settings)`; `jb.addTrack({ location })` stays and only adds the config. The
  route counts both forms together: 2 and 26 calls.

The model guards the tree routes needed went in with it: a view refuses a track
on none of its assemblies, and a synteny stack's `launchTrack` refuses a level
it lacks, each with an error notification. The cut lands only after a post-cut
eval run is compared with a pre-cut run of current main.

Declined: `applyDisplaySettings` throwing on an unknown key (its doc comment
says why); `jb.json`, an options-object convention, and helpers for adapter
probing or lazy view types, since no eval transcript asks for them.
