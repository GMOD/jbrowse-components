---
name: graph-figures-after-plugin-10-8
description: "Graph plugin 10.29 is live (bandage-core 21.1.0, Hops) and the 10.28 reshoot is published; left: landing the C. elegans page on the walk file (branch bovine-walks) and moving the portal. The paper is submitted and out of scope."
---

# Graph figures after plugin 10.28

Graph plugin 10.27.0 nests every LinearGraphDisplay slot and GraphGenomeView
prop as bandage-core's GraphSpec does and refuses an old flat key (plugin
960676ca); 10.28.0 renames the hop count to `data.hops` and makes
`data.context` bp past the region. jbrowse.org's hosted `latest` serves 10.28.0.
The mapping table is
`git -C ~/src/jbrowse-plugin-graphgenomeviewer show 960676ca^:src/graphSpec/retiredSpellings.ts`.
Colin prefers graph tracks on the walk format over the segment index.

## Done on 2026-12-04

- `graph-grammar-respell`, the idea
  `ideas/ready/a-walk-file-is-one-graphtrack-with-one-adapter.md`, jb2hubs'
  bandage-core 21 port and its configs, the hprc and arabidopsis_pangenome
  demo configs and `latest` at 10.28.0 are all live.
- The fly branch landed: `fly_minigraph_walks` reads
  `demos/fly_pangenome/fly-dm6-minigraph.dm6.walks.gz` (built on ada into
  `/mnt/sdb/cdiesh/flyPangenome/build/`) with the fold10000 index as its
  overview, which draws a whole dm6 chromosome. The Minigraph-Cactus walk file
  is off jbrowse.org; its copy stays in `ada:/mnt/sdb/cdiesh/mc/fly-dm6-mc/walks/`.
- The fly callouts anchor on the walk graph's node ids, found with
  `website/scripts/probe-graph-nodes.ts` and checked against `walks.gfa.gz`:
  at Cyp28d1 A2 and CantonS_Yunnan carry the 15.7 kb, and 5.3–38 kb
  insertions leave after node 13611; seven strains, SAM_HiFi now among them,
  skip CHKov1's Doc. The page's "Follow each assembly through the graph"
  section shows the three thread figures, all six published.

## Next, in order

- **`frame: 'view'` lets content outside the window run past the pane by
  design** (`FRAME_EASE.y = 0.5`, a larger scale and a smooth pan), so still
  figures that must hold the whole cut state `frame: 'cut'`, as
  `pangenome/graph_kiv2_walks` does. The old copy-number ring does not return
  unfolded (25,025 nodes past the 20,000 limit), so that figure shows private
  loops only, as its caption says.
- The 10.28 reshoot is published (2026-12-04): still figures state `frame:
  'cut'` and `data.limits.bp` where they need the whole cut; portal-launch
  figures stay bare so they match what a reader gets. Review page:
  <https://claude.ai/artifact/1zRD2DhXQXBkbqEWUF1CDm>.
- **Rice reads the walk file** (2026-12-04): `rice_minigraph_walks` reads
  `demos/rice_pangenome/rice-agis1-minigraph.Nipponbare.walks.gz`, built on ada
  in `/mnt/sdb/cdiesh/ricePangenome/build/` (47 GAFs in two hours, three at a
  time). The walk graph keeps the rGFA's segment numbers without the `s`, so
  the callouts moved from `s25454` to `25454`. **Drop `rice_minigraph_segments`
  from `pangenome_nonhuman.json` after the next docs deploy**: the live rice
  page's links still name it.
- **Mouse reads the walk file** (2026-12-05): `mouse_minigraph_walks` reads
  `demos/mouse_pangenome/mouse-mm39-minigraph.mm39.walks.gz`, built on ada in
  `/mnt/sdb/cdiesh/mouseWalks/` (`walks.sh`: 359 per-chromosome `--vc` maps,
  ten at a time at up to 75 GB, about four hours). Its callouts anchor on the
  walk graph's merged nodes (`ins:130037900:16471:130037902` at Nnt,
  `110010677~110010688` at Dock2). Dock2 is a tandem repeat array, where
  walks break and two assemblies of one strain take different paths, so its
  "lacks" callout says mm39, not C57BL/6J. **Drop `mouse_minigraph_segments`
  with `rice_minigraph_segments` after the next docs deploy.**
- **Bovine reads the walk file** (2026-12-05): `bovine_minigraph_walks` reads
  `demos/bovine_pangenome/bovine-arsucd12-minigraph.bosTau9.walks.gz`. The
  Zenodo graphs carry every assembly's P line, so the build's walks stage
  renames and renumbers them and runs `--walks` with no mapping (the whole
  script ran in 9 min on ada in `/mnt/sdb/cdiesh/bovineWalks/`; its VCF came
  out identical to the hosted one). The four graph figures are published;
  KIT's deletion is now the thick grey arc, TAS2R46's the thin one. **Drop
  `bovine_minigraph_segments` with the rice and mouse ones after the next docs
  deploy.**
- **C. elegans is on branch `bovine-walks`** (one commit on top of main): a
  `celegans_minigraph_graph` track (`GfaTabixAdapter`, `walksUri` on the
  already hosted `celegans-ce11-minigraph.ce11` walk file, fold10000 as
  `coarse`) replaces `celegans_minigraph_segments` on the page and in
  `graph-rice-fly.ts`; the lanes track `celegans_minigraph_walks` stays as is.
  The callouts anchor on `3558+` (N2's 19 kb peel-1 element), `37378+` (the
  Cer1) and `ins:74867:1073:74890+` (the glc-1 deletion), found with
  `probe-graph-nodes.ts --track=celegans_minigraph_graph`. Left: reshoot
  `worm_peel1`, `worm_plg1`, `worm_glc1` and `worm_n2_hairpin` at the new
  330 px worm graph height (at 260 the key ran off the pane, since it lists two
  marks fly's lacks), check the glc-1 callout now sits above its node (below,
  it fell off the capture) and that the three graph captions still read true,
  publish, rebase the commit onto main and land it.
- **Then jb2hubs' portal**, which still reads the fly, rice, mouse and bovine
  segment indexes (so those builds keep writing them).
