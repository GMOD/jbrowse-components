---
name: graph-figures-after-plugin-10-8
description: "Graph plugin 10.27+ refuses the flat graph spellings: respell branches here and in jb2hubs wait on a hosted-bundle promotion and a reshoot; the fly page moves to the walk file, whose build runs on ada; jb2hubs' bandage-core 21 port. The paper is submitted and out of scope."
---

# Graph figures after plugin 10.27

Graph plugin 10.27.0 (npm, 2026-12-03) nests every LinearGraphDisplay slot and
GraphGenomeView prop as bandage-core's GraphSpec does and refuses an old flat
key with no fallback (plugin 960676ca). jbrowse.org's hosted `latest` still
serves 10.26.0, which reads the flat keys, so nothing is broken until `latest`
moves. A further release renames the hop count to `data.hops` (`data.context`
becomes bp past the region); another session is publishing it to npm only and
leaves the `latest` promotion to this thread. That release is plugin branch
`refused-key-only` (worktree
`~/src/jbrowse-plugin-graphgenomeviewer/.claude/worktrees/refused-key-only`),
reviewed and green but unreleased, as 10.28.0; its order is in
`agent-docs/todo/release-10-28-data-hops.md` there, and `pnpm dep` waits on
the two respell branches below. In it `data.hops` and `data.context` (bp) are
whole numbers >= 0. jb2hubs' port should take @jbrowse/bandage-core 21.0.1,
the latest. The mapping table is
`git -C ~/src/jbrowse-plugin-graphgenomeviewer show 960676ca^:src/graphSpec/retiredSpellings.ts`.
Colin prefers graph tracks on the walk format over the segment index.

## Branches, none landed or pushed

- `graph-grammar-respell` (worktree `.claude/worktrees/graph-grammar-respell`,
  3 commits): every graph setting in specs, the spec recipe, docs and evals in
  the grammar, `data.hops` included. An Opus review of it was running when the
  session ended; rerun one before landing (probe the views now stating
  `transform` threads, colour domains 10.26 ignored, `'uniform'` → `#3498db`,
  the depth width mapping).
- `worktree-agent-af292b7035cc479fb` (worktree
  `.claude/worktrees/agent-af292b7035cc479fb`), stacked on the respell: the
  five fly thread-spec commits, eight graph figures already published (lock
  committed), the rGFA subgraph callout, the KIV-2 caption, five `test_data`
  configs without v4 keys, the fly build script's walk stage
  (gfa-to-tabix 5.2.0 `from-gaf`), the fly page reading the walk file
  (`fly_minigraph_walks`, `dm6#1`) with the segment index and overview dropped,
  and a "Make the walk file" section.
- jb2hubs `graph-grammar-1027` (worktree
  `~/src/jb2hubs/.claude/worktrees/graph-grammar-1027`): the pangenome configs
  drop `layoutMode: force`, and `website/` is ported to bandage-core 21.0.0
  (e22d44fb4c, 625922b459): all 65 `check-pangenome-graphs` drawings on the 12
  HPRC examples match 19.2.0's. No other jb2hubs file writes graph-plugin
  settings. On 21.0.1 and `@gmod/gfa-tabix` 10.2.0 (f85a8042ef06); an Opus
  review found no bugs. Land it onto `origin/main` (local `main` lacks the
  19.2.0 pin c82c96), upload its configs before or with the `latest` move
  (S3's still carry `layoutMode`, which 10.27 refuses), run
  `check-pangenome-launches` after, and delete the throwaway worktree
  `prebump-19-2` once the branch lands (the guard refuses it before).

## Next, in order

- **Finish the fly walk file.** systemd unit `fly-walks3` on ada runs
  `/mnt/sdb/cdiesh/flyPangenome/walks-par.sh` (log `walks3.log`; 19 of 29 GAFs at 10:25 on 2026-12-04, ~20-50 min each), three
  `minigraph --vc` at a time, then writes
  `build/fly-dm6-minigraph.dm6.walks.gz`. Upload it and its `.idx` to
  `demos/fly_pangenome/` (new objects, plain `aws s3 cp`).
- **Delete the unused Minigraph-Cactus walk file** this thread uploaded,
  `demos/fly_pangenome/fly-dm6-mc.dm6.walks.gz` and `.idx`; its copy stays in
  `ada:/mnt/sdb/cdiesh/mc/fly-dm6-mc/walks/`.
- **Wait for the plugin's "released" message**, then land the respell and fly
  branches, run the plugin-store step that promotes `latest`, and deploy the
  jb2hubs configs in the same window. Tell the releasing session when done.
- **Reshoot every graph figure** against the new `latest`; read each against
  its published copy (the respell expects colour-domain changes). Two the
  review named:
  - `pggb_bubble_tier`, `pggb_locus_sample_rows` and `rgfa_subgraph_launch`
    now pin their colour ramp to the span their specs state, which 10.26
    ignored. Accept the change unless the ramp washes out.
  - The `*_minigraph_segments` tracks (HPRC, arabidopsis, mouse, bovine,
    E. coli) colour graph nodes by `nodes.encoding.color: { field: 'rank' }`,
    whose rank scheme is what 10.26 drew; the flat `encoding.color` now
    reaches only the basic display. Check `bovine_whole_chromosome`, the one
    figure that takes the track's colour rather than stating `position`.
  - Plugin follow-ups from the Fable grammar review, none blocking: a view's
    stated `spec` should take the plugin defaults as the track does (the
    specs spread `THREADS` to compensate); unset node colour under
    `walkrows` should be uniform (three specs state `#3498db`); a constant
    node width should leave links at their px default; the depth width's
    sqrt `range` should mean the drawn thickness.
- **"Graph context" is "Hops"** from the plugin release after 10.28
  (plugin bf9d34cd). When the hosted bundle carries it, say "Hops" in
  `website/docs/user_guides/graph_genome_view.md` (the bold label and the
  figure caption) and in `graph-ecoli.ts`'s comment and its
  `Graph context: None` / `1 hop` panel titles; the `graph_context_*` ids stay.
- **Check the fly track's overview** before landing the fly branch: it is
  `GfaTabixAdapter` with `walksUri` and the fold10000 index as `coarse`, the
  shape `ideas/ready/a-walk-file-is-one-graphtrack-with-one-adapter.md`
  (branch `graph-adapter-idea`) has walk tracks take now. Zoom to a whole dm6
  chromosome: the coarse tier must draw under the walk track's
  `assemblyNameToPanSN` of `dm6#1`, where the old index track used `dm6`.
- **Re-anchor the fly callouts** to the walk graph: locus specs' `graphCallout`
  ids (`s81728`, `s78371`, `s120265`) and the thread specs' folded-node ids
  came from other graphs. CHKov1's "no thread" callout on SAM_HiFi may no
  longer hold, since this build keeps the HiFi chr3 whole.
- **Write the fly page's "follow each assembly" section** from the new shots;
  the locus figures may already draw threads, which would fold it into them.
- **Move the other pangenome pages to the walk file**, one per pass: rice,
  mouse, bovine, C. elegans, then jb2hubs' portal, which still reads the fly
  segment index (so the fly build keeps writing it).
- **Three E. coli figures** whose look the handoff held are settled; the
  reshoots that came back changed after 10.8 (`graph_context_*`,
  `hprc_c4_*`, `mouse_dock2` and the RefSeq-sweep set) are covered by the
  full reshoot above.
