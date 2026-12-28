---
name: jb-surface-changes-awaiting-the-eval-matrix
description: "Changes to what an agent types or is told through `jb`, each an A/B against main on the agent evals: a shorter `jb.help`, a Web result envelope, `applyDisplaySettings({ type })` switching display, skipping the idle settle."
---

# `jb` surface changes awaiting the eval matrix

Each an A/B, one sonnet run per arm on a build of each, as the 2026-12-09 cut
comparison below ran; no rebuilt server matrix is needed for that. The Desktop
arms compare against the 2026-12-09 main runs; the Web arms (`jb.help` through
`pageBridge.ts`, the result envelope) wait on the first Web baseline
([todo/a-first-web-agent-eval-baseline](../../todo/a-first-web-agent-eval-baseline.md)):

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
- **Track metadata an agent can filter on.** `trackCatalogEntry` leaves out
  `metadata`, so "all H3K27ac" is a match on names. Adding it to every record
  grows the bare catalog dump that already failed `empty-session` (below), so
  the arm to try keeps it off the listing and teaches a route to it.

**Sizing the run**: a variant that changes one helper (the
`applyDisplaySettings` throw) can run
only the tasks whose baseline runs reached that route (`jbUsage.ts`), plus the
tasks the variant should push onto it. A briefing change (`jb.help`, `alwaysLoad`,
the settle skip) reaches every task and needs the full
grid. The headline number is the tutorials set (47 of 94 tasks), which nothing
is tuned on.

Decided: `jb.setSession` is gone. The 2026-12-04 Desktop baselines
(`~/projects/agents/agent-evals/2026-12-04-desktop-{dev,tutorials}-sonnet/summary.json`) called
it 2 times across 73 tasks and 0 in dev, where `edit-session-document`, the
task written for it, passed through model actions; it also raced its own
restore. The route instead: actions on `jb.session` (`setName`, `closeView`,
`view.hideTrack`), and `jb.addView` / `jb.loadSessionSpec` to build.

Landed in 7294feec7b: `jb` is handles on the live tree, and the helpers that
re-implemented a model getter or action are cut, each taught by its tree route.
The Desktop eval after the cut showed more returned text; rerun it now that the
MCP texts, the jbrowse-mcp skill and the agent guides teach
`session.trackCatalog.filter(t => …).map(t => t.trackId)` over the bare
catalog. Their calls in the
2026-12-04 Desktop baselines, dev then tutorials:

- `jb.view()`, 9 and 70: `jb.session.views.find(v => v.id === id)`, a
  synteny view's rows `view.views`.
- `jb.trackModel()`, 24 and 85: `view.getTrack(trackId)`, or a synteny band's
  `view.trackContainers[i].tracks`.
- `jb.visibleRegions()`, 5 and 17: `view.visibleRegions` after
  `jb.waitReady()`.
- `jb.inspect()`, 2 and 18: `jb.mst.getMembers(node)` and
  `jb.mst.getSnapshot(node)`.
- `jb.listTracks()`, 13 and 55: `jb.session.trackCatalog`, a new session getter.
- `jb.addTrack`'s catalog form and showing half: `view.launchTrack(trackId, { settings })`; `jb.addTrack({ location })` stays and only adds the config. The
  route counts both forms together: 2 and 26 calls.

The model guards the tree routes needed went in with it: a view refuses a track
on none of its assemblies, and a synteny stack's `launchTrack` refuses a level
it lacks, each with an error notification.

The comparison it was held for, one sonnet run per arm on 2026-12-09
(`~/projects/agents/agent-evals/2026-12-09-desktop-{dev,tutorials}-sonnet-{main-1e5dc44,cut-9db994d}`),
main then cut: dev 23/26 and 23/26, errored calls 8 and 6; tutorials 38/47 and
42/47, errored calls 46 and 27. The cut runs return more `run_javascript`
text (dev 92k and 134k characters, tutorials 672k and 810k): agents read
`session.trackCatalog` whole, records and descriptions, where `jb.listTracks`
searched, and one dev failure (`empty-session`) picked a gene track off a
25,000-character dump.

Declined: `applyDisplaySettings` throwing on an unknown key (its doc comment
says why); `jb.json`, an options-object convention, and helpers for adapter
probing or lazy view types, since no eval transcript asks for them.
