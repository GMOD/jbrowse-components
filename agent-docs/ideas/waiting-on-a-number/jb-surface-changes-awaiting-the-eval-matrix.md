---
name: jb-surface-changes-awaiting-the-eval-matrix
description: "Four changes to what an agent types or is told through `jb`: a shorter `jb.help`, `applyDisplaySettings` throwing on an unknown key, `jb.showTrack`, skipping the idle settle. Each is an A/B against the kept eval baseline."
---

# `jb` surface changes awaiting the eval matrix

Each an A/B against the kept baseline
(`scripts/agent-evals/CLAUDE.md`) once the variant-server matrix is
rebuilt ([mcp-docs-site-pages-and-always-load](mcp-docs-site-pages-and-always-load.md)):

- **`jb.help` without the plot and `rows` grammar**, which `jb.describeSlots`
  answers.
- **`applyDisplaySettings` throwing on an unknown key**, as `jb.addView` does.
- **`jb.showTrack(trackId, …)` for catalog tracks**, leaving `jb.addTrack` to files.
- **Skipping the trailing settle on a call that changed nothing**
  (`SETTLE_AFTER_CODE_MS`).

Declined: `jb.docs()` on Web, since `jb.help` ends with the guide's URL.

**Sizing the run**: a variant that changes one helper (the
`applyDisplaySettings` throw, `jb.showTrack`) can run
only the tasks whose baseline runs reached that route (`jbUsage.ts`), plus the
tasks the variant should push onto it. A briefing change (`jb.help`, `alwaysLoad`,
the settle skip) reaches every task and needs the full
grid. The headline number is the tutorials set (47 of 94 tasks), which nothing
is tuned on.
