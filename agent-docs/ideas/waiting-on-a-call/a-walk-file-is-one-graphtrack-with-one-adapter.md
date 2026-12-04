---
name: a-walk-file-is-one-graphtrack-with-one-adapter
description: A user should hear one story for gfa-to-tabix output, a GraphTrack on a GfaTabixAdapter, but a walk file opens through two adapters because core reads capabilities per adapter type. Per-config capabilities in core, lanes folded into GfaTabixAdapter, and build writing walks beside the index would close it; the walk-file overview stays gfa-to-tabix's open question.
---

# A walk file is one GraphTrack with one adapter

Users are told several things for a pangenome graph: which file, which track
type and which adapter. The goal is one story: run gfa-to-tabix, add a
`GraphTrack` on a `GfaTabixAdapter`. Colin's rulings: the name stays
`GfaTabixAdapter` and it reads walk files; gbz-base is not part of the story.

## Where it stands (graph plugin 10.28)

| File                    | Track        | Adapter                         | Gives                                       |
| ----------------------- | ------------ | ------------------------------- | ------------------------------------------- |
| `.walks.gz` + `.idx`    | GraphTrack   | `GfaWalksSyntenyAdapter`        | graph, threads, a lane per haplotype        |
| the same                | GraphTrack   | `GfaTabixAdapter` + `walksUri`  | graph, threads, no lanes                    |
| `.graph.bed.gz`         | GraphTrack   | `GfaTabixAdapter` + `uri`       | graph, rank and carriers, `coarse` overview |
| `.walks.gz`             | VariantTrack | `GfaWalksFormsAdapter`          | structural forms over a pinned window       |
| `.bubbles.bed.gz`       | FeatureTrack | `MinigraphBubbleAdapter`        | bubbles                                     |

- File → Open sends a `.walks.gz` to `GfaWalksSyntenyAdapter`, and the add-track
  workflow offers "Haplotype walks" and "Haplotype walks without lanes"
  (plugin `src/graphTrackDefaults/guessAdapter.ts`,
  `src/GraphAddTrackWorkflow/buildTrackConfig.ts`)
- Forms and bubbles are other plots, not the graph, and keep their tracks

## Why two adapters

Core reads `adapterCapabilities` off the adapter type, not the track's config:
`adapterCapabilities()` in
`packages/core/src/pluggableElementTypes/models/baseTrackConfig.ts`,
`declaresLanes` in `packages/core/src/util/tracks.ts` and
`MultiWaySyntenyDisplay/model.ts`. Declaring lanes on `GfaTabixAdapter` would
offer every index track the synteny displays and list it in synteny and dotplot
track pickers (`viewCanDisplayTrack`), so lanes live on a second type.

## The change, in order

- **Core: capabilities from the config.** An optional function on
  `AdapterType` taking the adapter snapshot, read at the three sites above,
  falling back to the static list. It sees the snapshot before shorthand
  expansion, so it must accept `walksUri` or `walksLocation`, as the plugin's
  `walkIndexed` does (`src/graphTrackConfig.ts`)
- **Plugin: lanes on `GfaTabixAdapter`.** It takes `laneRibbons` and the anchor
  `assemblyNames`, declares the lane capabilities when walk-indexed, and its
  `getFeatures` answers segments for an index and lane records for a walk file
  (dropping walk mode's reference-node lane, whose boxes carry only `rank: 0`).
  File → Open and the workflow give a walk file one choice.
  `GfaWalksSyntenyAdapter` stays registered and hidden, as the former names
  are, while hosts below the core release read only the static list
- **gfa-to-tabix: `build` writes the walks too** when the GFA has W or P lines,
  and `.graph.json` names them; the Add workflow already reads the manifest for
  the coarse tier, so one prefix gives walks and overview
- **Docs:** user pages name `GfaTabixAdapter` only;
  `pangenome_prepare_graph.md` stops showing both adapters. The config
  reference says once that "tabix" is the tool's name, since the walk file is
  not tabix

A plugin-only stopgap, a `Core-preProcessTrackConfig` hook rewriting
`GfaTabixAdapter` + walks to the hidden lanes type, was weighed and declined:
exported configs and sessions would show the other name.

## What the segment index keeps

The whole-chromosome overview, rGFA rank, carriers on the segments lane, and
graphs with no walks (a plain GFA without W or P lines; a minigraph rGFA unless
each assembly is mapped with `minigraph --vc` and `from-gaf`, whose node
placement is loose to 1 kb). So it stays, written by `build` beside the walk
file. A walk-file overview tier is gfa-to-tabix's
`ideas/waiting-on-a-number/walk-files-in-place-of-the-index.md`.

## Before any of it

- `GfaTabixAdapter` with `walksUri` and the index's `coarse` together: by its
  code (`openIndex` attaches walks to the fine tier only;
  `src/graphTrackReach.ts` checks only the `coarse` slot) a walk track gets the
  index's overview today. Nothing tests or documents it; one run on the fly
  track settles it, and if it holds, user docs can say it now
- The call: whether a walk track's lanes are worth a core release, or a walk
  file stays two adapters with the docs naming only `GfaTabixAdapter`
