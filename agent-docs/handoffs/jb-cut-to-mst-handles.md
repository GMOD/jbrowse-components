---
name: jb-cut-to-mst-handles
description: "jb becomes handles on the MST tree: setSession and the visibleRegions/visibleBlocks rename landed; the cut of view/trackModel/visibleRegions/inspect/listTracks/addTrack-showing is rebuilt on main, gated and eval-compared, waiting on review and landing; a launchTrack/navToLocString reshape is ruled but unbuilt."
---

# jb cut back to handles on the MST tree

Colin (2026-12-05): "try to lean into ways where this is just manipulating
the mobx state tree itself. We don't want to just clone a bunch of
functionality onto window.jb"; before v5.0.0, breaking model renames are
allowed, and after it this cut is a breaking change. The full briefs and
rulings are in `~/agent-evals/briefs-2026-12-05/` (`cut-brief.md`,
`naming-rulings.md`).

## Landed

- `jb.setSession` removed, with the page-error and route-attribution fixes
  (ff36870221).
- LGV `visibleRegions` is whole-base, the pixel family `visibleBlocks`
  (e81d2e42c5, e92754d151). `jbrowse-plugin-tview` already prefers
  `visibleWholeBaseRegions` and falls back to `visibleRegions`.

## The cut, built and unlanded

The commits whose subjects open "A view refuses a track on none of its
assemblies" through "The hotspot-view eval solution", rebased on main
91fc66088b (gated and eval-compared on 1e5dc44182): the model guards and `session.trackCatalog`, the jb member cut
and its callers, the briefings, `jb.docs`, MCP texts, skills, website guides,
the parked idea, and the v5.0.0 changelog's agent section.

Green on 2026-12-09: `jb-test`, `jb-test --types`, `pnpm lint`,
`pnpm lint:eslint`, `pnpm verify --full`, `pnpm build:esm`, the MCP
conformance suite against the cut's Desktop build, and every grader the cut
touched (`selfCheck.ts` and `hostedCheck.ts` fail the same tasks on main and
the cut: hosted tasks under selfCheck, `ho-` and three `fx-` tasks under
hostedCheck). The Desktop eval comparison is in
`ideas/waiting-on-a-number/jb-surface-changes-awaiting-the-eval-matrix.md`:
no pass-rate loss, fewer errored calls, more returned text.

## Next

- An Opus review of the cut, then Colin's call to land it before the release
  candidate.
- Push the plugin guides' `jb.view(viewId)` rewrites with the cut, each on an
  unpushed branch `jb-tree-routes`: jbrowse-plugin-msaview's
  `docs/launching.md`, jbrowse-plugin-protein3d's `docs/launching.md` and
  `docs/sessions.md`; `agents_live_model.md` links to both.
- `resolveTrackDisplayChoice` makes a two-assembly track cover a dotplot's or
  synteny band's assemblies, a container with no `displayedRegions` of its own;
  a linear or circular view takes a track sharing any one of its assemblies.
- The MCP texts, the jbrowse-mcp skill and the agent guides teach
  `session.trackCatalog.filter(t => …).map(t => t.trackId)` rather than the
  bare catalog, which a 20,000-track hub makes ~3.8M characters; rerun the
  Desktop eval to see whether the returned text falls.
- Reshape branch, after the cut: `view.launchTrack(trackId, { settings,
  level, snapshot, inlineConf })` on LGV and synteny alike, refusing the old
  positional form; `view.navToLocString(input, { assemblyName, grow,
  showHitTrack })`, keeping the positional form three store plugins call
  working; `view.getTrack(id)` on every track-holding view.
