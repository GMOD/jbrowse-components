---
name: linked-view-foldbacks
description:
  "SVs drawn straight from a BAM. Landed and pushed: evidence-first linked rows,
  split-read tints, per-read arc order and feet, the split arc floor, aggregate
  arcs above coverage, and their 53 figures. Open: six ggjbrowse gallery halves
  and its next engine, a parked pair arc."
---

# SVs in the alignments track

Started 2026-11-28 from Colin comparing JBrowse with kero-browse's "read
rotation" track (https://kero.hgc.jp/examples/CLCL/hg38/index.html, BAM
`https://kero.hgc.jp/cgi-bin/download/CLCL/bam/RERF-LC-KJ/minimap2/1d.sorted.mod.bam`,
chr19:1,201,271-1,232,962). His aim: the default track, or the default plus one
Read connections switch, draws an SV well with nothing hand-tuned, and "i need
users to really intuitively understand our visuals".

## State on 2026-11-29, end of day

- **jbrowse-components main** carries everything under Landed. CI's Push
  workflow and the downstream canary were green at `1d8bf387cd`; the last
  Landed bullet and this handoff went out after it.
- **ggjbrowse main `e28f186`** has the engine from `1d8bf387cd`, its tests and
  the R halves of its figures. It lacks the last Landed bullet.
- **The 53 reshot figures are published** (`figures.lock` on main; 48 moved,
  five compose parts were unchanged). The four shot after the tightest-first
  fix were checked against their published copies first.

## Landed

Each ADR holds the rule, its costs and what was declined.

- **The two arc bands are named Aggregate arcs and Per-read arcs** (Colin's
  pick). Config slots keep their names.
- **An unpaired split piece paints its own mapping strand in the linked view**
  (ADR-289), and a chain counts as split from the SA tag too (`523dde8bed`).
- **Aggregate-arc counts that would overprint are set apart**
  (`features/junctions/labelLayout.ts`).
- **A read that folds back over itself takes two rows, in two blocks by top
  strand** (ADR-290).
- **The linked view paints a plain fill by insert size and orientation**
  (ADR-292).
- **One-row molecules are placed by their SV evidence, then widest first**
  (ADR-293): split reads, SV-size gaps, discordant pairs, each combination a
  block.
- **A paired read split by an inversion paints a tint of the LL green or RR
  blue its connector paints** (ADR-294); the key lists each tint under its
  pair color.
- **In the per-read arcs band thin arcs paint over thick ones**
  (`arcPaintOrder`, `reference/ARC_BAND.md`), and **only a split join draws
  breakend feet** (ADR-286, amended).
- **A split junction draws on 1% of the depth at its feet** (ADR-296,
  `junction.splitFraction`), which clears the chimera arcs of a deep RNA-seq
  gene. It amends ADR-288, which had declined a depth-relative floor; Colin
  had no preference on the value.
- **The aggregate arcs stand in a 60 px strip above coverage, stroked 1 to
  6 px and more see-through the wider they are** (ADR-295), Colin's pick. On a
  short track coverage is fitted first.
- **Molecules in several regions are placed tightest first** (ADR-293,
  amended the same day). As first pushed that block was widest first too, and
  at `cancer_sv/k562_fusion_inspector_reads` the pile at the seam drew
  interleaved with long intron lines; the figure reshoot caught it. No
  reviewer read the one-line fix: it restores the earlier order for that
  block with the earlier test, 362 related suites pass, and the reshot figure
  draws its wedge again (`round7-widest/figures/crossfix/`).
- **A junction count keeps clear of the band chip rows** (`Keepout` in
  `features/junctions/labelLayout.ts`, `bandChipRowsOnScreen`), as it keeps
  off a region divider. The `circrna/zkscan1_backsplice` count it was written
  for had already moved clear when the arcs went to their strip above
  coverage; it still applies to the tallest arcs' counts at a strip's top and
  to arcs over coverage. No figure moved.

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

## Next

- **Held figures, each with its reason** (`round7-widest/figures/`): six
  that carry an earlier unpublished change
  (`multi-sv-trio`, `alignments_soft_clipped`, `alignments/strand_split_depth`,
  `display_settings_url_snapshot`, `pangenome_cactus/reads`,
  `protein/ccr5_delta32` and its combo); 49 alignments figures stale from
  before today, which today's changes did not move.
  `embed_linear_genome_view/final` was not shot: ada has no embedded UMD
  build.
- **ggjbrowse**: the JBrowse halves of six gallery pairs are stale beside
  their redrawn R halves (`genes_and_reads`, `two_regions`, `deletion`,
  `compact_reads`, `base_zoom`, `inversion`); they need `pnpm build` in
  `~/src/jbrowse-components-cifix` or ada, then ggjbrowse's gallery script
  run for those names without its R-only flag. It also follows the
  tightest-first fix: rebuild the engine, rerun its check-against-jbrowse
  script, redraw the cancer SV chain figure. Its new tests have two gaps for lack of a
  bundled file: no junction under 1% of depth, and no RR-type split read.
- **A counted arc for discordant pairs** is parked with its measurement and
  spike branch:
  `ideas/waiting-on-a-number/a-counted-arc-per-cluster-of-discordant-pairs.md`.
- **A seam-crossing elbow in the tables API**: `alignmentConnectorCurves`
  takes one `reversed` and says both ends lie in one region, so a host drawing
  an `elbowAlongRow` across a seam has to map the corner through `endRegion`
  itself; the function's doc does not say how.
- **A change to a `.slang` file or a uniform layout needs the shader pixel
  check by hand** before landing: `node --experimental-transform-types
  scripts/gpu-pixels/run.ts --adapter=llvmpipe alignments`. No jest gate runs
  it, and ADR-294's two new uniform slots turned CI's Shaders job red.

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

- **Three browser-test goldens are stale**: `alignments-long-reads-sv-linked`,
  `inversion-pbsim-linked` and `inversion-simple-bam-linked`, in every backend
  directory, predate the linked view's derived colour and the fold order.
  Goldens run on no CI; refresh them after reading each diff.
- **An interchromosomal join has no mark in the default track**; only the linked
  view connects the windows.
  `ideas/waiting-on-a-call/one-mark-per-interchromosomal-cluster.md` holds the
  open call on what such a mark would be.

## Figures

- **Republished earlier on 2026-11-29**: 49 figures after two rows for a fold,
  then five more after the fold order and the derived color
  (`round5-figures/`, `round6-review/figs/`).
- **Published at the end of 2026-11-29**: the 53 named in
  `round7-widest/figures/publish-commands.txt`; logs `publish[123].log` there.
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

- **This session's agent worktrees still stand** (`git worktree list`): the
  removal guard refuses a worktree whose commits reached main by cherry-pick,
  and each push restacked onto origin. All are landed or superseded but the
  pair arc spike, which the parked idea cites by commit (`2138a185f5`).
- From before: `~/src/jbrowse-components-band-names` (the `band-names` spike)
  and `~/src/jbrowse-components-sv-combined` (the `sv-combined` picture
  branch), both with commits main lacks.
- `~/src/ggjbrowse-canary` (ggjbrowse branch `engine-check`, pushed as
  ggjbrowse main `e28f186`) and `~/src/jbrowse-components-cifix`, the
  installed engine it checked against, detached at `1d8bf387cd`.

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
  four pick pages as published.
- **The pick pages**, private to Colin, with his saved picks:
  row order https://claude.ai/artifact/9DHrJMrz9D9VtvsCWgx14i, follow-ups
  https://claude.ai/artifact/PixCrmYt7jQMtYnJHEqoXu, arc style, feet and the
  pair arc https://claude.ai/artifact/EUWndhUzhA5SwTUDWFHqY8, the split arc
  floor https://claude.ai/artifact/N1XVEMTixy4kNDrz7Uiu2K.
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
