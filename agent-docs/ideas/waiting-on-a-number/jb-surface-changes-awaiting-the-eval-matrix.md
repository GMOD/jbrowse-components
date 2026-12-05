---
name: jb-surface-changes-awaiting-the-eval-matrix
description: "Changes to what an agent types or is told through `jb`, each an A/B against the kept eval baseline: a shorter `jb.help`, a Web result envelope, `applyDisplaySettings({ type })` switching display, `jb.view()` over a lone synteny view, `jb.showTrack`, skipping the idle settle, dropping `setSession`."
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
  only a first show or `jb.addTrack` settings do.
- **`jb.view()` answering a lone synteny view** rather than listing its rows.
- **Dropping `jb.setSession`**, kept until a run shows whether agents use it.
- **`jb.showTrack(trackId, …)` for catalog tracks**, leaving `jb.addTrack` to files.
- **Skipping the trailing settle on a call that changed nothing**
  (`SETTLE_AFTER_CODE_MS`).

**Sizing the run**: a variant that changes one helper (the
`applyDisplaySettings` throw, `jb.showTrack`) can run
only the tasks whose baseline runs reached that route (`jbUsage.ts`), plus the
tasks the variant should push onto it. A briefing change (`jb.help`, `alwaysLoad`,
the settle skip) reaches every task and needs the full
grid. The headline number is the tutorials set (47 of 94 tasks), which nothing
is tuned on.

Declined: `applyDisplaySettings` throwing on an unknown key (its doc comment
says why); `jb.json`, an options-object convention, and helpers for adapter
probing or lazy view types, since no eval transcript asks for them.
