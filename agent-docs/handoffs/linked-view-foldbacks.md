---
name: linked-view-foldbacks
description:
  "SVs drawn from a BAM. Landed: evidence-first linked rows, split-read tints,
  per-read arc order, the split floor, aggregate arcs, table feet and tick
  feet; no per-read feet. Open: webgpu goldens, ten held figures, ggjbrowse
  drawing the tick's foot."
---

# SVs in the alignments track

Started 2026-11-28 from Colin comparing JBrowse with kero-browse's "read
rotation" track (https://kero.hgc.jp/examples/CLCL/hg38/index.html, BAM
`https://kero.hgc.jp/cgi-bin/download/CLCL/bam/RERF-LC-KJ/minimap2/1d.sorted.mod.bam`,
chr19:1,201,271-1,232,962). His aim: the default track, or the default plus one
Read connections switch, draws an SV well with nothing hand-tuned, and "i need
users to really intuitively understand our visuals".

## State on 2026-12-02

- **jbrowse-components main** carries everything under Landed. Since
  2026-11-29 that includes the tables' side: `junctions` states each breakend
  foot (`startFoot`, `endFoot`, `glyph.footPx`), `junctions` rows come
  in the band's paint order, and a junction with a foot on no displayed region
  is not `shown`. `alignmentsGeometry.parity.test.ts` reads all three off the
  band's marks.
- **Per-read arcs draw no breakend feet** (`2458675387`, ADR-286's
  2026-12-02 amendment); the junctions band keeps them. Ten published figures
  were reshot without them (`figures.lock`); the pick page is
  https://claude.ai/artifact/8FAG4HcqhxGoZe4XHg6HJz.
- **ggjbrowse main `ed263cc`** has the engine from `ff818c2eec`: junction feet
  in paint order, no per-read feet, and joins between contigs drawn as the
  band draws them. Its R and JBrowse halves of `long_reads_sv` and `inversion`
  come from `001ae7dde9`, the other alignments halves from `7ebde3121a`, both
  drawing the same marks. The downstream canary is green on `79485e7d41`.
- **The 53 reshot figures are published** (`figures.lock` on main; 48 moved,
  five compose parts were unchanged).
- **The junctions band joins split reads between chromosomes** (ADR-297),
  revised after the review in `~/jb-sv-panel-2026-11-28/fable-review/`: a
  join is filed in the lane of its piece on the lesser refName, so a strand
  facet draws it once, and it draws only once loaded regions hold both feet.
  Tests, sabotage logs and captures are in `round12-adr297-fixes/`.

## Landed

Each ADR holds the rule, its costs and what was declined: ADR-286 (amended), 289,
290, 292, 293 (amended), 294, 295, 296 and 297. The one-line "tightest first" fix for
molecules in several regions (ADR-293) had no reviewer; the related suites and
the reshot `cancer_sv/k562_fusion_inspector_reads` hold it.

## Decided, nothing to build

- **The split floor's leak at deep zoom stays**: zoomed in between the feet
  of an inversion or back-splice with neither foot loaded, the junction
  carries no share and draws (ADR-296, Consequences). The depth at the
  nearest fetched base is a Rejected row there; closing it needs the depth at
  feet outside the window, a fetch the window does not make.
- **The linked view's reads parity stays one test**, not parity cases: the
  tables list the mates a connector joins from left of the window, and the
  view merges read and connector key rows of one color under one title, a
  real difference rather than a helper gap. `alignmentsReads.parity.test.ts`
  compares the painted colors, the part that must agree.
- **Aggregate arc counts stay exact.** On 222 truth junctions (COLO829 ONT R10
  2024, HG008-T ONT R10, HG008-T HiFi) the largest exact junction holds a median
  95 to 98% of the reads within 100 bp; grouping within 50 bp (`e57b13b61b`)
  would fold about 10% of arcs into a neighbour in repeats. The STK11 undercount
  is 2019 R9 chemistry.
- **Per-read arcs keep drawing a split join the aggregate band also draws.**
  Drawing it once (`67ef94bb53`) lost one-read joins at three loci.
- **No class offset for aggregate arcs on one line** (`f805bb5e71`): it shows
  the hidden arc only when both ends are on screen and puts the wider arc below
  the narrower at a small inversion.
- **Two more for a fold, both in ADR-290's Rejected table**: a thin bar in
  the overlap colour on the seam between its rows (mocked, never built; Colin
  dropped it for now), and going back to one row under the yellow bar.
- **Count labels, each tried and declined**: a group recentred on its arcs (318
  lines, cubic cost, and no picture needed it); a twin tolerance scaled to the
  arc's span (it hid an alternative acceptor's 40 under an 812 with feet 21 px
  apart); hiding the PTEN gap deletion's 6.
- **Splice and SV junction arcs stay in one band.** Two bands is a Rejected
  row of ADR-296: with the chimeras floored the two color languages rarely
  meet, and a back-splice belongs beside the splices it relates to.
- **A written solid color does not survive the linked view** (ADR-292,
  Rejected): Colin kept the pair colors taking over on 2026-11-08.
- **In R, `a$junctions$shown <- …` brings back a junction the band left out**,
  drawn to its region's edge. `shown` is the one column the geom obeys
  (`reference/TABLES.md`), so an override is the caller's; a second column for
  the foot rule was declined.
- **An R export of a view zoomed inside several displayed regions drops a
  junction whose foot is off screen**: the tables read several regions as the
  displayed regions, as jb2export does several `--loc`.
- **No counted mark for a split-read join whose partner is off screen**
  (ADR-297, Measurements and a Rejected row): even a stem-only floor of 3
  reads and 10% draws 0.04 to 0.20 per ordinary 60 kb window, against a bar
  of well under 0.1. Mate pairs stay in
  `ideas/waiting-on-a-call/one-mark-per-interchromosomal-cluster.md`.
- **A split junction within one reference counted in both lanes of a facet**,
  when different regions fetched its pieces, is an ADR-297 consequence: it
  takes a facet, several regions and such a junction, and the per-lane merge
  cannot tell a duplicate without read identity.
- **The `junctions` table's order across regions stays as it is**:
  `reference/TABLES.md` says rows come over all regions while the display
  paints region by region.
- **The alias leftovers after `33caf7eaa4` stay**: `connectorKeyInWindows`
  places connector ends by the view's spelling, the breakpoint split view
  compares two rows' refNames as each view spells them
  (`BreakpointSplitView/model.ts` ~600), and `exportRegions`
  (`fetchTrackData.ts` ~57) merges export regions by the view's spelling, so
  `chrA:1-100` with `ctgA:50-150` writes the overlap twice. Each needs one
  contig spelled two ways in one view, which no demo, test config or
  tutorial does.
- **The shader pixel check needs no new CI step**: the Shaders job in
  `push.yml` has run `scripts/gpu-pixels/run.ts --adapter=llvmpipe` over every
  fixture, the alignments ones included, on each push since `0f5a657812`
  (about 4 minutes for the whole job), and that is the red ADR-294's uniform
  slots turned. Running it by hand before landing a `.slang` or
  uniform-layout change only finds the red sooner.

## Next

- **Seven figures published from `e18364cd13`** (`round14-figures/`, stacked
  pairs in `cmp-final-vs-published/stacked/`), every change traced:
  `sv_channels_long_reads` and `alignments/select_arc_display` lose their
  feet and the clip and insertion triangles under four events (`71e2a38041`,
  shot either side of it); the K562 pair takes the widened-exon key block
  (`73358747cf`) and per-read arcs resolved over canonical regions
  (`33caf7eaa4`, the one commit in the window that touches them, since hg38
  spells `22` and the views `chr22`); `sv_cgiab/junction_synteny`,
  `cancer_sv/derivative_synteny` and `derivative_inserts` draw ADR-297's
  joins, and the two derivative frames grew 40 and 120 px for what the strip
  pushed below the fold. `derivative_inserts`' "darker mismatch tick" was row
  order at the fold, which differs between two shoots of one build.
- **40 figures published**, shot at `f72bb4011f` and the paper pair and
  trio at `b6d43f410c` (`round16-figures/`, before and after in `pairs/`),
  every change traced, by baseline shoots on ada where a commit was unclear
  (`base/`, `trio/`):
  - `paper/sv_junction_scaffold` and its compose `paper/sv_translocation`
    show the Aggregate arcs strip as "aggregate read links" and name the
    per-read bundle "per-read links"; the track grows 72 px by the strip.
  - `multi-sv-trio` shows the alignments key on the father's track. Its
    drift: the Records chip heads the records band and covers the clipped
    `HGSV_2769` label at the left edge (`0db0bf13c4`), the matrix fills the
    track's 390 px (`cc938c3823`), band chips (`0492ab6d11`), read ends
    (`3aecc2643b`, shot either side), feet (`2458675387`), no junctions
    band (`7c37f9b349`) and the 1172 px frame (`38a4ed88af`).
  - The 49 figures stale since round 7, less `paper/sv_scaffold_overview`
    (unchanged), `methylation/arabidopsis_wgbs_contexts` (reshot on main
    in `7c8d5e82a8`, the same bytes) and the ten held below: mostly band
    chips, the coverage axis past them (`8d4d206585`, `dbaf130acc`), the
    Normal read's 2 px gap (`75fea0f82a`), the header's ControlRow
    (`2bca78ffd3`), menu rewording, the track selector's icons
    (`019472b3be`) and the interbase marks (`f71abeba6f`, `87ddbbba09`,
    `3b5d2ea1f7`, each shot either side).
- **Held, each with its reason** (pairs in `round16-figures/pairs/`):
  - `insertion`: the "Soft-clipped bases" arrow ends in blank space, since
    the 2 px read gap (`75fea0f82a`) moved the rows under its `fracY`
    anchor; re-anchor it by row. Two Illumina reads near 55,706,010 also
    gained soft clips, untraced.
  - `hg002_haplotypes_follow_panel`: frame 1's ribbon floats mid-band,
    touching neither panel; likely the see-through indels (`2a7e8f7981`),
    not shot.
  - `multiway_synteny/ecoli_launch_result` and its compose
    `ecoli_launch_from_selection`: the grey off-screen-mate marks on the
    lower rows are gone, untraced.
  - `multiway_synteny/blocks_one_vs_all`: block edges gain a 1 px ramp and
    the fill moves from #ec8b8b to #ec8f8f between `3eac6862ed` and
    `dd789b452a` (11-09 to 11-17), untraced.
  - `multiway_synteny/ecoli_one_vs_all`: the graph pane's color ramp spans
    the whole cut, since the graph plugin stopped reading the flat `color:
    { field, domainMin, domainMax }` its spec still writes.
  - `multiway_synteny/ecoli_one_vs_all_whole_genome`: the gap between facet
    rows grew from 2 to 4 px, untraced.
  - `paper/drosophila_blocks`, `paper/ecoli_synteny`, `paper/synteny_views`:
    ada draws them at their publish commit as main does, so only the
    published copies' subpixel antialiasing differs; not churned, since the
    paper syncs from `figures.lock`.
- **The band-on figures did not move under `4413139ece` and `933e03c4e5`**:
  `sv_cgiab/junction_synteny` and the two derivative figures shoot
  identical to their published copies at `f72bb4011f`.
- **Held figures, each with its reason** (`round7-widest/figures/`): those
  that carry an earlier unpublished change
  (`alignments_soft_clipped`, `alignments/strand_split_depth`,
  `display_settings_url_snapshot`, `pangenome_cactus/reads`,
  `protein/ccr5_delta32` and its combo).
  `embed_linear_genome_view/final` was not shot: ada has no embedded UMD
  build.
- **ggjbrowse**: its tests have two gaps for lack of a bundled file, no
  junction under 1% of depth and no RR-type split read. It draws an
  interchromosomal tick as a line the height of the band where the band draws
  a stem and a 6 px foot. `arcTicks.foot` (1 or -1 along the genome) and
  `glyph.tickFootPx` now carry it (`reference/TABLES.md`); ggjbrowse has to
  draw the foot, with a tick fixture. Its own `long_reads_sv` gallery pair
  shows the difference: a hook in the JBrowse half, a bare line in the R half.
- **Split reads between chromosomes**: the junctions band draws a join once
  loaded regions hold both its breakends (ADR-297). A partner whose window is
  not loaded draws nothing, displayed or not (decided above; the tables list
  such joins with `shown` false, `class` translocation).
  The published figures with the band on over two references are
  `sv_cgiab/junction_synteny`, the two derivative figures and the paper pair
  (`round14-figures/search/find-multiref.ts` lists them from every spec);
  the K562 pair turns the band off. Before and after: https://claude.ai/artifact/M8Qz8XPukDZVYrtWAKACco
- **Per-read arcs taller than their band are cut at its bottom edge**, and their
  legs read as a picket fence, beside ticks of the same height (delpairs flanks,
  K562; `round10-perread-feet/shots/`). The blind reviewer rated it worse for
  legibility than the feet were.
- **A counted arc for discordant pairs** is parked with its measurement and
  spike branch:
  `ideas/waiting-on-a-number/a-counted-arc-per-cluster-of-discordant-pairs.md`.

## What kero's track is

`direction.bb`, the file behind "Read rotation", holds five BED records for one
molecule: three tagged `directed` with a row number and two tagged `dashed`,
with outer ends at round numbers. It is a hand-made annotation, and JBrowse
opens it as a plain feature track. A pileup of every read is not like for like
with it.

## The event at STK11

One molecule reads forward to II (1,216,572), jumps to IV (1,228,569), reverse
back to I (1,216,360), jumps to III (1,219,538), forward. Junctions: II–IV (LL,
7 reads) and I–III (RR, 9 reads). III–IV is in the molecule twice. Read
`140a6ebe-a6a2-409d-bfb8-419aa934cd04` carries all three pieces.

## Worth fixing

- **The webgpu copies of three goldens are stale**:
  `alignments-long-reads-sv-linked`, `inversion-pbsim-linked` and
  `inversion-simple-bam-linked` predate the arc strip and band chips, and
  shoot in a headed Firefox Nightly on the laptop's display, which needs
  Colin's OK. The canvas2d and webgl copies were retaken at `e09f29734f`
  (`snapshots.lock`): the inversion pair lost only its per-read feet, under
  the 1% gate, so it took `--force-snapshots`; the long-reads one drew no
  per-read arcs and did not move.
- **An interchromosomal mate-pair cluster has no counted mark in the
  default track**:
  `ideas/waiting-on-a-call/one-mark-per-interchromosomal-cluster.md` holds the
  open call. Split reads draw since ADR-297 once both windows are loaded.

## Figures

- **The `paper/sv_*` figures are published too** (`publish-paper.log`,
  before/after pairs in `round7-widest/figures/paper-pairs/`). The SUZ12
  read-evidence figure's PacBio track grew to 380 px at 3 px rows: widest
  first (ADR-293) puts the 30 kb deletion's split reads ahead of the tandem
  duplication's, whose same-strand overlap keeps one row, and the 202 px
  track cut them. At a locus holding two events the wider one's reads can
  fill the first screen; Colin left the default as ADR-293 has it.
- **Reshot and not published, each for a reason outside this thread**:
  - `rnaseq/junction_track`: a feature-track count "21" prints under the 1161
    arc.
  - `gene_track_collapse_introns`: three isoforms draw under a "One isoform"
    chip, and the axis's "800" sits under the chip.
  - `cancer_sv/k562_fusion_inspector_all` and `_pair`: 12 css px clipped below
    the fold after an SV inspector restyle.
  - `alignment_clipping_indicators`: the bottom pileup rows are cut.
- **Not in the figure store, so not shot**: `grant/*` (18 with an alignments
  track), and the hand-made `pag2026/linked_reads`, `pag2026/read_arcs` and
  `inversion_pair_orientation`.

## Leftover worktrees and branches

- **The worktrees were removed on 2026-12-02**, `cifix` and the
  `band-names` and `sv-combined` spikes included. Each tip main lacked is
  kept as `refs/archive/worktrees/<branch or worktree name>`. The pair arc
  spike is unfinished and parked as an idea.
- `~/src/ggjbrowse-canary` (ggjbrowse branch `no-perread-feet`, landed as
  `a6f8c5d`) still stands.

## Captures

- Specs, capture scripts, review inputs and pictures are in
  `~/jb-sv-panel-2026-11-28/` on the laptop. `round3/` is the 2026-11-28 round
  (`context.md` is the agent brief; `tools/cap.sh` shoots a build already on
  ada, `tools/shoot.sh` a new commit; `specs-all/` holds both panels' specs).
  `round4/` is 2026-11-29: `briefs/` (every agent brief), the reviewers' probe
  files (`labels-review*/`, `rows-review/`), `gates/` (the ada logs) and the
  final pictures (`shots-labels5/`, `shots-rows6/`, with `shots-rows4/` for
  every locus). `round5-figures/` is the figure reshoot (the agent's batches
  and comparisons, `frames*/` for the three reshot after spec fixes).
  `round6-review/` is the review of two rows against the yellow bar and what
  followed: both reports, every brief, the before and after captures of seven
  loci in strand colours and in grey (`shots/`), and `shoot.sh` / `cap.sh`,
  copies of round 3's tools that open a config whose hg38 sequence jbrowse.org
  serves, since UCSC's hg38.2bit stalled that day. `earlier/` holds the first
  two panels. `round7-widest/` is the rest of 2026-11-29: the row order, the
  tints, the arc bands and the floor. Its `shoot.sh` builds and shoots a
  commit and `cap.sh` shoots a build already on ada; `specs*/` and `shots*/`
  pair by suffix; `review-*/` hold each reviewer's probes, `gates/` the ada
  and push logs, `measure/` the depth-share and pair-cluster measurements with
  their scripts, `figures/` the reshoot, `ggjbrowse/` its before and after
  figures, and `arcs-page/`, `floor-page/`, `followups-page/` and `page/` the
  four pick pages as published. `round9-followups/` is 2026-12-01: the
  gallery halves before and after with each pair stacked (`ggjbrowse/`), the
  golden runs, the reviewer's diff, the gate and push logs, and the tutorial
  figures before (`ggjbrowse/tut-before/`) and stacked (`ggjbrowse/tutcmp/`).
  `round10-perread-feet/` is 2026-12-02: the per-read feet A/B shots and
  crops, the blind review (`review/`), the gates, the figure reshoot
  (`figures/`), the ggjbrowse redraw and the final reviews (`final-review/`).
  `round11-interchrom/` is ADR-297's first landing, `fable-review/` its
  independent review, and `round12-adr297-fixes/` the fixes: sabotage and ada
  logs (`gates/`), specs, shots and crops of the der(3) chain under strand and pairing
  facets and of two whole chromosomes zoomed to one breakend.
  `round14-figures/` is the reshoot after ADR-297 and the alias fixes: the
  shoots at main (`final/`) and at each traced commit (`base-*/`), the stacked
  pairs and crops, the publish log and the goldens (`goldens/`, before, after
  and their diffs). `round15-calls/` is the triage behind the 2026-12-02
  entries under "Decided, nothing to build" (`notes.md`, the off-screen
  partner measurement in `measure/`); `round16-decided/` carries them out:
  the swatch before and after (`swatch/`), sabotage and gate logs.
  `round16-figures/` is the figure reshoot after them: the shoot at main
  (`shots/main/`), the spec commit's (`shots/r16*/`), the `multi-sv-trio`
  sweep and baselines (`trio/`), every other baseline (`base/<name>/`, its
  `shoot.log` naming the commit), the attribution crops (`attrib/`) and
  `pairs/`.
- **The pick pages**, private to Colin, with his saved picks:
  row order https://claude.ai/artifact/9DHrJMrz9D9VtvsCWgx14i, follow-ups
  https://claude.ai/artifact/PixCrmYt7jQMtYnJHEqoXu, arc style, feet and the
  pair arc https://claude.ai/artifact/EUWndhUzhA5SwTUDWFHqY8, the split arc
  floor https://claude.ai/artifact/N1XVEMTixy4kNDrz7Uiu2K. The 2026-12-01
  follow-ups' before and after: https://claude.ai/artifact/9ujaWFNwbyi3dsWvQqwDFk
  (built from `round9-followups/page/`).
- **Keep all of it out of `~/.cache` and out of the session scratchpad**: each
  was emptied mid-session by something unknown, once.
- **ada ports 3917, 3961 and 3962 hold long-running servers**; a capture
  pointed there shoots the wrong build. Both scripts refuse a busy port and
  check `build-info.json`'s commit.
- **`npx serve` outlives its parent on ada**; kill by port after a shoot.
- Arrowheads are legible at `pileup: { mark: { height: 14 } }` and dpr 2;
  `filter: [{ field: 'split', equal: true }]` keeps the split reads only.
- The kero server sends no Content-Length, so `samtools` cannot seek in that
  BAM; read it with `@gmod/bam`.
