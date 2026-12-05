---
name: jb-agent-api-rebaseline
description: "The jb agent API plan: batch 1 landed (one jb.* dialect, jb.docs topics, clip-proof describeSlots, addTrack settings reports, setSession fixes); the Desktop baselines are recorded, the Web baseline and post-batch grid are not. Read before changing jbApi.ts or the agent evals."
---

# The jb agent API: batch 1 landed, the grid run next

The design stays: code over the raw model, helpers only where the model fails
silently, a declarative spec for building. What changes is delivery on Web,
host parity, and silent-failure reports.

## State (2026-12-04, evening)

- **Harness fixed** (`a4221ee23c`): each Desktop run opens its task's `config`
  as Web does; a failed call is charged to the route at the error's position;
  Web summaries carry routes plus clipped, blocked and `jb.help` read counts.
- **Stale `If-Range`, fixed** (`8c16d73d4d`): `generic-filehandle2` 2.7.0
  revalidates every read and `@gmod/range-cache-filehandle` 2.1.0 refuses a
  range whose size contradicts the one it recorded. Limits: a same-size
  re-upload slips past; a file that grows while open errors until reload.
- **Baselines, sonnet, pre-batch-1 builds:** Desktop dev 24/26
  (`~/agent-evals/2026-12-04-desktop-dev-sonnet`, before the filehandle bump);
  Desktop tutorials 37/47 (`…-desktop-tutorials-sonnet`, after it). Of the
  tutorial fails, the two `nv-` HG002 tasks named a trackId the hub had merged
  away (fixed in batch 1, graders proven with `hostedCheck.ts`) and
  `fx-lct-figure` ran in a hidden window, so 37/44 measured. Web: not run; a
  4-task start is filed `…-web-dev-sonnet-PARTIAL-stopped` (stopped to save
  tokens).
- **Batch 1 landed**: the `jb.*` dialect, `jb.pluginManager`, `jb.docs(topic)`
  over the help's topics (`JbApi/jbDocs.ts`), `describeSlots` one line per
  slot plus a path, `no-slot` entries naming `owners`, `listTracks` by type
  and assembly, `addTrack`'s settings report (core's
  `takeLaunchSettingsReport`, keyed on the settings object), initializing
  views named, both loose spellings refused, the three `setSession` bugs, the
  Desktop page-error sink, renderer backgrounding off in the app while MCP is
  on, the Chrome clip and block notes in the guide.

## Next

- Web dev and tutorials on a fresh `pnpm --filter @jbrowse/web build` of
  main, Chrome tab left active, then Desktop `--no-docs` on dev to compare
  against. This is now the post-batch-1 grid, so the pre-batch-1 Web number
  is lost unless an older build is kept.
- Desktop dev and tutorials again on a fresh desktop build, against the
  baselines above; confirm no task reports a hidden window.
- After batch 1, `jb.addTrack` launches into the band of a synteny view whose
  pair matches the track's assemblies (`view.trackContainers`), throws when
  the view does not hold the track afterwards, and a display property sent to
  a built display reports `display-prop`. Left from that review: a SyntenyTrack
  with no `viewId` likely throws "N views could take this", since the rows
  qualify through `LGVSyntenyDisplay`; no realSession test drives a real
  `LinearSyntenyView`; `display-prop` on a key with a differently named action
  overstates "only a first show".

## Needs a number

- `jb.help` shrunk to the contract, the clip warning, helper names and the
  topic list (A/B by patching `window.jb.help` through `pageBridge.ts`).
- A Web result envelope (`jb.run`), or "end with `await jb.waitReady()`".
- `applyDisplaySettings({ type })` switching display type; `jb.view()`
  returning a lone synteny view over its rows; keeping `setSession`.

## Declined

- `applyDisplaySettings` throwing on an unknown key: the `unapplied` keys
  were settings living elsewhere, which a pointer fixes and a throw does not.
- `jb.json`, an options-object convention, helpers for adapter probing or
  lazy view types: nothing in the record asks for them.
