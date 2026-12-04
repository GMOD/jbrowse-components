---
name: a-walk-file-is-one-graphtrack-with-one-adapter
description: The user story for gfa-to-tabix output is one GraphTrack on one GfaTabixAdapter. Core lets an adapter type derive its capabilities and category from its config, GfaTabixAdapter answers a walk file's comparative requests with lanes and plain ones with reference nodes, and build writes walks beside the index; hosts below the core release keep today's walk track.
---

# A walk file is one GraphTrack with one adapter

A user is told one thing: run gfa-to-tabix, add a `GraphTrack` on a
`GfaTabixAdapter` (`walksUri` for a walk file, `uri` for the segment index,
`coarse` for the overview). Rulings: the name stays `GfaTabixAdapter`; gbz-base
is not part of the story.

Today one walk file opens through two adapter types, `GfaTabixAdapter` (graph)
and `GfaWalksSyntenyAdapter` (graph and lanes), because core reads lanes off the
adapter type: `adapterCapabilities()` in
`packages/core/src/pluggableElementTypes/models/baseTrackConfig.ts`,
`declaresLanes` in `packages/core/src/util/tracks.ts`, and in
linear-comparative-view `MultiWaySyntenyDisplay/model.ts` and
`multiwayTables.ts`; and the synteny, dotplot and circular views list a track
only when its adapter type's category is `Synteny adapters` (`isSyntenyTrack`,
`packages/synteny-core/src/getSyntenyTracks.ts`).

## The change

- **Core: an adapter type may derive its capabilities and category from its
  config.** `AdapterType` takes optional functions of the adapter snapshot,
  read wherever the static values are, the static values remaining the
  fallback. Core gets adapter configs as a raw snapshot
  (`preProcessTrackConfig`), a frozen session entry (`filterTracks`) or a live
  node (`BaseTrackModel`), so it normalises to a snapshot first. The generated
  website display table (`displayChoice.ts`) reads the same function
- **Core: the chord display marks its request.** `ChordSyntenyDisplay` fetches
  with `{ lodTier: 'coarse' }` alone; it adds `readsLanesAgainstAnchor`, which
  the lanes display already sends, so every comparative caller says so:
  dotplot and pairwise synteny send `targetAssemblyName`, lane pairs
  `lanePairs` or `queryAssemblyName`
- **Plugin: `GfaTabixAdapter` serves lanes from a walk file.** Walk-indexed
  (`walkIndexed`, `src/graphTrackConfig.ts`, accepting `walksUri` or
  `walksLocation`) it declares the lane capabilities and the synteny category;
  `getFeatures` answers a request carrying any of those options with lane
  records and a plain one with reference nodes, as today. It takes
  `laneRibbons` and the anchor `assemblyNames`, and `withLaneAnchor`'s
  `LANE_ADAPTERS` (`panSNAliases/trackAdapterConfig.ts`) includes it.
  `walksUri` wins over `uri`, as today. `GfaWalksSyntenyAdapter` stays as a
  hidden alias, as the former names are; File → Open and the add-track workflow
  write `GfaTabixAdapter`
- **gfa-to-tabix: `build` writes the walk files** when the GFA has W or P lines
  and integer node ids, the first 8 haplotypes as the track's defaults, and
  `.graph.json` names them (the pending tick in gfa-to-tabix
  `handoffs/2026-11-22-synthesis.md`). The add-track workflow reads the
  manifest for a walk file too and writes `walksUri` with the index's `coarse`,
  so one prefix gives graph, lanes and overview
- **Docs:** graph-track pages name `GfaTabixAdapter` only; forms pages keep
  `GfaWalksFormsAdapter`, a different plot. The config reference says once that
  "tabix" is the tool's name

A host below the core release reads only the static list, so a walk
`GfaTabixAdapter` there is today's track: graph and reference nodes, no lanes.
v5.0.0 is not out, so the core change ships in it and no released v5 host lacks
it.

Declined: a display predicate on GraphTrack's display copies with lanes declared
statically (a host below the release would offer empty synteny displays on
every index track); a `Core-preProcessTrackConfig` hook rewriting to the hidden
type (exported configs would show the other name).

## Order

- **Now, no release:** write walk tracks as `GfaTabixAdapter` with `walksUri`
  and, where an index exists, its `coarse`; check one such track draws its
  overview (by the code it does: `openIndex` attaches walks to the fine tier
  only and `graphTrackReach.ts` reads only the `coarse` slot; the bubble index,
  derived from `uri`, and threads at that zoom may be missing). Graph-track docs
  say the one-adapter paragraph
- **Core release, then plugin release:** the change above. Walk tracks written
  now gain lanes with no config edit
- **After:** `demos/hprc`'s two tracks over one walk file become one, keeping
  `hprc_v2_1_walk_lanes` as its id since the haplotypes, C. elegans and repeats
  tutorials, the specs and the figure manifest name it; jb2hubs keeps
  `GfaWalksSyntenyAdapter` until its host floor passes the release

## What the segment index keeps

The graph's overview, rGFA rank, carriers on the segments lane, and graphs
`--walks` cannot write (non-integer node ids; a minigraph rGFA unless each
assembly is mapped with `minigraph --vc` and `from-gaf`, loose to 1 kb). `build`
keeps writing it. A walk-file overview is gfa-to-tabix's
`ideas/waiting-on-a-number/walk-files-in-place-of-the-index.md`; the lanes'
own overview is gfa-to-tabix's `ideas/waiting-on-someone-else/lanes-coarse-table.md`
and `a-graph-coarse-tier-from-walk-visit-differences.md` here. Reads on a walk
track are not built; walk files' integer node ids could key a GAF index.
