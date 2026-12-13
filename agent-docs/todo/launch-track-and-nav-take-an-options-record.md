---
name: launch-track-and-nav-take-an-options-record
description: "launchTrack is new in v5 and takes positional arguments whose second slot means a track snapshot on one view and a level on another; 5.0.0 freezes whatever shape it has, so it takes an options record before the release."
metadata:
  area: agent-api
  category: ready
  order: 4
  first_move: "Read `launchTrackGeneric` and every `launchTrack` definition and caller (linear genome, synteny, synteny band, circular, dotplot views)"
---

# launchTrack takes an options record

`launchTrack` is not in v4.3.0, so only v5 betas call it. Its second slot is a
track snapshot on the linear genome view and a level on the synteny view, and
the taught call pads it with `{}`: `launchTrack(id, {}, settings)`. In the
agent eval transcripts three sessions put display settings in the second slot,
where the linear genome view drops them silently.

- `view.launchTrack(trackId, { settings, level, snapshot, inlineConf })` on
  every view that has it, refusing the old positional form (a non-object
  second argument, or any third argument) with an error naming the new one.
- `showTrack` stays positional: it is v4 API that plugins and embedders call.
- `navToLocString` stays as it is: v4 API, its fourth-slot options work, and a
  record form can be added later without breaking anyone.

## Done when

`launchTrack` takes the record on every view, every in-repo caller passes it,
the MCP texts, `jbDocs.ts`, the jbrowse-mcp skill, the agent guides and the
eval task texts teach it, and the v5.0.0 changelog's agent section names it.
