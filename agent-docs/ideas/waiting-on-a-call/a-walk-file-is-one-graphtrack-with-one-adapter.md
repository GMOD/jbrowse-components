---
name: a-walk-file-is-one-graphtrack-with-one-adapter
description: One walk file opens through two adapter types because core reads lane capabilities and the synteny category per adapter type. Per-config capabilities and category in core, GfaTabixAdapter answering lane requests by their options, and build writing walks would let users hear one story, a GraphTrack on a GfaTabixAdapter; the lanes' and graph's walk-file overviews stay gfa-to-tabix's open questions.
---

# A walk file is one GraphTrack with one adapter

The goal is one user story for gfa-to-tabix output: add a `GraphTrack` on a
`GfaTabixAdapter`. Colin's rulings: the name stays `GfaTabixAdapter` and it
reads walk files; gbz-base is not part of the story.

## Why one file has two adapter types

File → Open sends a `.walks.gz` with its `.idx` reachable to
`GfaWalksSyntenyAdapter` (lanes); only a `GfaTabixAdapter` hint gives the
lane-less "Haplotype walks without lanes" (plugin
`src/graphTrackDefaults/guessAdapter.ts`). Lanes need a second type because
core reads them off the adapter type, not the config:

- the capability reads: `adapterCapabilities()` in
  `packages/core/src/pluggableElementTypes/models/baseTrackConfig.ts`,
  `declaresLanes` in `packages/core/src/util/tracks.ts`, and in
  linear-comparative-view `MultiWaySyntenyDisplay/model.ts` and
  `multiwayTables.ts`
- the category: `isSyntenyTrack` (`packages/synteny-core/src/getSyntenyTracks.ts`)
  lists a track in the synteny, dotplot and circular views only when its
  adapter type's category is `Synteny adapters`

Declaring lanes statically on `GfaTabixAdapter` would offer every index track
the synteny displays and the comparative views' pickers (`viewCanDisplayTrack`).

## The change

- **Core: capabilities and category from the config.** An optional function on
  `AdapterType` for each, falling back to the static values. Core hands
  adapter configs over as a raw snapshot (`preProcessTrackConfig`), a frozen
  session entry (`filterTracks`) or a live node (`BaseTrackModel`), so it
  normalises to a snapshot before calling; the function accepts `walksUri` or
  `walksLocation`, as the plugin's `walkIndexed` does
  (`src/graphTrackConfig.ts`). The generated website display table reads
  capabilities too (`displayChoice.ts`) and must agree
- **Plugin: `GfaTabixAdapter` answers lane requests.** `getFeatures` picks by
  the request's comparative options, not the config, so a plain request still
  gets segments: on a host below the core release a walk track keeps its
  segments lane and simply offers no lanes. The lanes display always sends
  `readsLanesAgainstAnchor` (`MultiWaySyntenyDisplay/afterAttach.ts`), pair
  fetches `lanePairs`, a pairwise band `targetAssemblyName`
  (`synteny-core` `ComparativeOptions`); whether every dotplot and circular
  fetch sends one is unchecked, and decides whether options suffice. Walk-indexed, it
  declares the lane capabilities and the synteny category; `walksUri` wins over
  `uri`, as it does today. `withLaneAnchor` keys on `LANE_ADAPTERS`
  (`panSNAliases/trackAdapterConfig.ts`) and must take `GfaTabixAdapter`'s walk
  configs, which carry no anchor `assemblyNames` today. `GfaWalksSyntenyAdapter`
  stays registered and hidden, as the former names are
- **gfa-to-tabix: `build` writes the walks** when the GFA has W or P lines and
  integer node ids (`--walks` refuses others), and `.graph.json` names them;
  this is the pending owner tick in gfa-to-tabix
  `handoffs/2026-11-22-synthesis.md`, with its default-haplotypes question.
  The Add workflow reads the manifest only for a segment file today; it would
  read it for a walk file too and pick the walk file for the track's assembly
- **Docs:** graph-track pages name `GfaTabixAdapter` only (forms pages keep
  `GfaWalksFormsAdapter`); the config reference says once that "tabix" is the
  tool's name

Weighed and declined:

- A display-type predicate, set on GraphTrack's own display copies, with lanes
  declared statically and an index answering an empty header: one read site in
  place of several, but a host below the core release would offer synteny
  displays on every index track, which open empty
- A `Core-preProcessTrackConfig` hook rewriting `GfaTabixAdapter` + walks to
  the hidden lanes type: exported configs and sessions would show the other
  name

## Who names the lanes type today

`demos/hprc` holds one walk file as two tracks (`hprc_v2_1_walks`,
`hprc_v2_1_walk_lanes`); website specs, the figure manifest and the
haplotypes, C. elegans and repeats tutorials name `hprc_v2_1_walk_lanes` and
`celegans_minigraph_walks`; `test_data/graphgenomeview/paper_hprc.json` uses
the former names. jb2hubs' pangenome configs and asset checks keep
`GfaWalksSyntenyAdapter`, since jb2hubs boots on hosts below the release.

## What the segment index keeps

The graph's whole-chromosome overview, rGFA rank, carriers on the segments
lane, and graphs `--walks` cannot write: non-integer node ids, and a minigraph
rGFA unless each assembly is mapped with `minigraph --vc` and `from-gaf`, whose
node placement is loose to 1 kb. So `build` keeps writing it. A walk-file
overview for the graph is gfa-to-tabix's
`ideas/waiting-on-a-number/walk-files-in-place-of-the-index.md`; the lanes
have none either (`hasCoarseTier: false`), which gfa-to-tabix's
`ideas/waiting-on-someone-else/lanes-coarse-table.md` and
`ready/a-graph-coarse-tier-from-walk-visit-differences.md` here take up.
Reads are not on a walk track yet; walk files' integer node ids could key a
GAF index.

## Before any of it

- Run `GfaTabixAdapter` with `walksUri` and the index's `coarse` on the fly
  track. By the code (`openIndex` attaches walks to the fine tier only;
  `graphTrackReach.ts` checks only the `coarse` slot) the graph gets the
  index's overview today, though likely not the bubble index (derived from
  `uri`) or threads at that zoom. If it holds, user docs can say it now
- The call: whether lanes on one adapter are worth a core release, or a walk
  file stays two types with graph-track docs naming only `GfaTabixAdapter`
