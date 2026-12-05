---
name: jb-cut-to-mst-handles
description: "jb becomes handles on the MST tree: setSession is gone (landed); the cut of view/trackModel/visibleRegions/inspect/listTracks/addTrack-showing and the visibleRegions rename sit on unlanded worktree branches, unreviewed; a launchTrack/navToLocString reshape is ruled but unbuilt."
---

# jb cut back to handles on the MST tree

Colin (2026-12-05): "try to lean into ways where this is just manipulating
the mobx state tree itself. We don't want to just clone a bunch of
functionality onto window.jb"; before v5.0.0, breaking model renames are
allowed. The full briefs and rulings are in `~/agent-evals/briefs-2026-12-05/`
(`cut-brief.md`, `naming-rulings.md`).

## Landed (ff36870221)

`jb.setSession` removed; Web page errors survive a settle-free call; the
page-error cap evicts by last firing; the eval's route attribution charges
only calls that ran; agent prose matches the code (single-object
`getFeatures`, addTrack's `settings` key, `notReady`, `closeView`).

## Unlanded branches (worktrees under `.claude/worktrees/`)

- **`worktree-agent-ace3a6b97e7d948f2`, the cut.** Commits: the model guards
  (wrong assembly refused in `resolveTrackDisplayChoice` by notify-and-undefined;
  synteny stack refuses a missing level) and the `session.trackCatalog` getter;
  then the jb member cut; then a WIP commit (stopped mid-step: callers, prose,
  the parked idea unfinished). Not reviewed, not gated. Finish it per
  `cut-brief.md` "How to do each cut", then an Opus review and `jb-test`,
  `jb-test --types`, `pnpm verify --full` on ada.
- **`worktree-agent-aff563674b092dfcc`, the rename.** LGV `visibleRegions` is
  whole-base (was `visibleWholeBaseRegions`); the pixel family is
  `visibleRegionsPx` on the LGV, dotplot axis and ring host. Typecheck clean on
  ada; its review was stopped before reporting. Ruled since: rename
  `visibleRegionsPx` to `visibleBlocks` (Px is false on the dotplot axis;
  "block" is core's word), not yet done.
  `jbrowse-plugin-tview` reads `visibleWholeBaseRegions` (3 source files, 2
  tests); patch it after the next beta publishes (Colin: rarely used).

## Next

- Pre-cut Desktop eval on main (dev + tutorials, sonnet,
  `eval:mcp:headless`), then the same on the cut branch; the cut lands only on
  that comparison. The 2026-12-04 baselines predate 21 JbApi commits.
- Reshape branch, after the cut: `view.launchTrack(trackId, { settings,
  level, snapshot, inlineConf })` on LGV and synteny alike, refusing the old
  positional form; `view.navToLocString(input, { assemblyName, grow,
  showHitTrack })`; `view.getTrack(id)` on every track-holding view.
