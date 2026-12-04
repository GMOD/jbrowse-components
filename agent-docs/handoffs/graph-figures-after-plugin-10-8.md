---
name: graph-figures-after-plugin-10-8
description: "Graph plugin 10.28 is live and the fly page reads the walk file; left: reshoot every graph figure against 10.28, the Hops relabel, and moving the other pangenome pages to walk files. The paper is submitted and out of scope."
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
- **Move the other pangenome pages to the walk file**, one per pass: rice,
  mouse, bovine, C. elegans, then jb2hubs' portal, which still reads the fly
  segment index (so the fly build keeps writing it).
- **Three E. coli figures** whose look the handoff held are settled; the
  reshoots that came back changed after 10.8 (`graph_context_*`,
  `hprc_c4_*`, `mouse_dock2` and the RefSeq-sweep set) are covered by the
  full reshoot above.
