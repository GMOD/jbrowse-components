---
name: jb-surface-changes-awaiting-the-eval-matrix
description: "Five changes to what an agent types or is told through `jb`: one spelling for the session, a shorter `jb.help`, `applyDisplaySettings` throwing on an unknown key, `jb.showTrack`, skipping the idle settle. Each is an A/B against the kept eval baseline."
---

# `jb` surface changes awaiting the eval matrix

Each an A/B against the kept baseline
(`scripts/agent-evals/CLAUDE.md`) once the variant-server matrix is
rebuilt ([mcp-docs-site-pages-and-always-load](mcp-docs-site-pages-and-always-load.md)):

- **One spelling for the session.** Desktop code gets `session`, `rootModel` and
  `pluginManager` as arguments; Web has `jb.session`, `jb.rootModel` and no
  `pluginManager`. The guide's bare `session.` does not run on Web and goes stale
  after `jb.loadSessionSpec`. Candidate: `jb.pluginManager` and `jb.session`
  everywhere.
- **`jb.help` without the plot and `rows` grammar**, which `jb.describeSlots`
  answers.
- **`applyDisplaySettings` throwing on an unknown key**, as `jb.addView` does.
- **`jb.showTrack(trackId, …)` for catalog tracks**, leaving `jb.addTrack` to files
  ([ablate-the-jb-spellings-agents-stumbled-on](ablate-the-jb-spellings-agents-stumbled-on.md)).
- **Skipping the trailing settle on a call that changed nothing**
  (`SETTLE_AFTER_CODE_MS`).

Declined: `jb.docs()` on Web, since `jb.help` ends with the guide's URL.

**Sizing the run**: a variant that changes one helper (the
`applyDisplaySettings` throw, `jb.showTrack`, the ablated spellings) can run
only the tasks whose baseline runs reached that route (`jbUsage.ts`), plus the
tasks the variant should push onto it. A briefing change (`jb.help`, the session
spelling, `alwaysLoad`, the settle skip) reaches every task and needs the full
grid. The headline number is the tutorials set (47 of 94 tasks), which nothing
is tuned on.
