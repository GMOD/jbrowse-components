---
name: launch-track-and-nav-take-an-options-record
description: "launchTrack and navToLocString still take positional arguments, and the jb cut ruled them into options records. After 5.0.0 the reshape is a breaking change, so it lands before the release or waits for v6."
metadata:
  area: agent-api
  category: ready
  order: 4
  first_move: "Read `launchTrackGeneric` and every `navToLocString(` caller, including the three store plugins that pass the positional form"
---

# launchTrack and navToLocString take an options record

The `jb` cut (7294feec7b) made `jb` handles on the MST tree, so agents call
view actions directly, and two of them still take positional arguments
(`plugins/linear-genome-view/src/LinearGenomeView/model.ts`, `launchTrack`).
Ruled on 2026-12-05 (`~/agent-evals/briefs-2026-12-05/naming-rulings.md`):

- `view.launchTrack(trackId, { settings, level, snapshot, inlineConf })` on
  the linear genome view and the synteny view alike, refusing the old
  positional form.
- `view.navToLocString(input, { assemblyName, grow, showHitTrack })`, keeping
  the positional form working, since three store plugins call it.
- `view.getTrack(id)` on every view that holds tracks.

## Done when

Both actions take the record on every view, the MCP texts, the jbrowse-mcp
skill and the agent guides teach it, and the v5.0.0 changelog's agent section
names it.
