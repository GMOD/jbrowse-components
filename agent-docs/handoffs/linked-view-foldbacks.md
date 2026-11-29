---
name: linked-view-foldbacks
description:
  "Long-read SVs drawn straight from a BAM: band names, own-strand colours,
  split-from-SA-tag colour and the count-label layout are landed; two rows for
  a foldback has green gates and waits on one stopped ship check, a rebase and
  a ggjbrowse engine bump."
---

# Long-read SVs in the alignments track

Started 2026-11-28 from Colin comparing JBrowse with kero-browse's "read
rotation" track (https://kero.hgc.jp/examples/CLCL/hg38/index.html, BAM
`https://kero.hgc.jp/cgi-bin/download/CLCL/bam/RERF-LC-KJ/minimap2/1d.sorted.mod.bam`,
chr19:1,201,271-1,232,962). His aim: the default track, or the default plus one
Read connections switch, draws an SV well with nothing hand-tuned, and "i need
users to really intuitively understand our visuals".

## State at the stop (2026-11-29)

- **Local main is ahead of origin** by the count-label layout (seventeen
  commits ending `42671409c6`), one doc commit of another session and this
  handoff. The layout's gates ran on ada at `42671409c6` (326 related suites,
  `--types`). Not yet run: ggjbrowse's `scripts/check-against-jbrowse.sh`
  against it, then the push.
- **Origin main is green through `eeb0dc65cb`**, the Downstream canary
  included (ggjbrowse `3fc93f4` carries engine `634452e492`).

## Landed

- **The two arc bands are named Aggregate arcs and Per-read arcs** (Colin's
  pick). Config slots keep their names. "Per-read" is not literal where reads
  agree to the base: those share one thicker arc, and the docs say so.
- **An unpaired split piece paints its own mapping strand in the linked view**
  (ADR-289).
- **A chain counts as split from the SA tag too** (`523dde8bed`), so a primary
  whose other piece is off screen no longer paints "Normal" and no longer
  changes colour on a pan. About 13% of the primaries in an ONT pileup carry
  the tag, so that share of an ordinary long-read linked view now paints light
  red or blue; the `split` facet already filed them as split.
- **Aggregate-arc counts that would overprint are set apart** (local main,
  `features/junctions/labelLayout.ts`, 222 lines): one left-to-right pass
  pushes a count right of the counts before it on its level, a count closer
  than the gap counts as overprinting, a count past its reach is dropped, and
  only arcs within a flat 2 px of each other share one count. A pushed count
  and the one it was pushed off carry an underline in their arc's colour.
  HG008-T chr7:361,636 reads "3 33 2 54", COLO829 chr7:126,527,390 "16 19", the
  PTEN deletion "32 6" (ADR-288 keeps a split and a gapped deletion as two
  junctions). Two probing reviews shaped it, and the second's fixes are in.

## Decided, nothing to build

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
- **Count labels, each tried and declined**: a group recentred on its arcs (318
  lines, cubic cost, and no picture needed it); a twin tolerance scaled to the
  arc's span (it hid an alternative acceptor's 40 under an 812 with feet 21 px
  apart); hiding the PTEN gap deletion's 6.

## Next, in order

- **Two rows for a foldback: one ship check, rebase, land.** Branch
  `worktree-agent-ac92d4625fa2417cf`, head `9a3f7c5567`, on `eeb0dc65cb`. At
  that head on ada: 1,642 related suites, `--types` and
  `scripts/moduleClosure.test.ts` pass, and both jbrowse-web snapshot files pass
  unchanged. A third probing review ruled "ship after these fixes" and the
  fixes are in, with one reversed: the reviewer's single elbow corner drew the
  elbow over the read bar for about 1.1 kb at `foldont` and 3.1 kb at STK11, so
  the two-corner rule is back and ADR-290 records the fixed corner as Rejected.
  Still to do:
  - The ship/don't-ship check of the fix round (`fdf22b7494..9a3f7c5567`) was
    stopped before it reported. Its brief is
    `round4/briefs/11-final-check-two-row-delta.brief.md` and its partial probes
    are in `round4/rows-final-stopped/`. Its mask probe had printed "visible
    folds 139084, visible on one row 0". It had not yet compared the tables'
    elbow handles with the painter's path, which no one has probed.
  - Rebase onto main, rerun `jb-test` and `--types`, run eslint and oxlint on
    the tree, land.
  - New in the fix round: the tables report `kind: 'elbowAlongRow'` or
    `'elbowAlongEndRow'` where they said `'straight'`; a strand mask per region
    decides which chains can fold, so a fold whose two pieces never share a
    displayed region keeps one row (ADR-290 says so).
- **ggjbrowse engine bump after each push that changes the tables**: run its
  `scripts/check-against-jbrowse.sh` against the pushed main (it passed against
  `eeb0dc65cb` with no test change), then commit the bundle. The inversion
  gallery pair was redrawn at `634452e492` and may change again with the SA-tag
  colours.
- **Reshoot and publish the figures** once two rows is in (lists below).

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

- **Paired short reads in the linked view** put the discordant pairs below a 500
  px track unless the `svSignal` filter is on (`del_pairs_linked` against
  `del_pairs_linked_svsignal` in `earlier/panel/shots/`): rows fill in start
  order, so a pair spanning the deletion lands under every read stacked at its
  left end. Laying chains out widest first would lift them; that changes the
  look of every linked view, so it needs a spike shot across the panel before
  anyone decides.
- **An interchromosomal join has no mark in the default track**; only the linked
  view connects the windows.
  `ideas/waiting-on-a-call/one-mark-per-interchromosomal-cluster.md` holds the
  open call on what such a mark would be.

## Follow-ups from what landed

- Published figures still show the old chips, legend titles and menu rows (the
  `rnaseq/*`, `circrna/*`, SV and `cancer_sv/*` figures, and the menu figures
  `alignments/select_arc_display`, `alignments/filter_dialog`,
  `alignments_soft_clipped_menu`, `alignments/read_cloud`), and the long-read
  linked-view figures show the old colours (`inversion_long_read`,
  `pangenome/long_reads`, `cancer_sv/k562_fusion_inspector_reads`,
  `paper/sv_read_evidence*`, `sv_cgiab/translocation_breakpoint_split`,
  `grant/sv_translocation_*`, jbrowse-img `sv_read_arcs`). Reshoot once two rows
  lands, since the same figures change again.

## Leftover worktrees and branches

The removal guard refuses a worktree whose commits landed by cherry-pick, so
these stay until someone clears them by hand.

- From 2026-11-28: `agent-a99e52b52eb2f64a8` (band rename),
  `agent-a7d560d3c71505c14` (first count-label layout and the declined
  `arcdodge-class-offset`), `agent-a6bfe7401e5b098e1` (own strand), the
  `band-names` spike, the `sv-combined` picture branch, and the earlier
  prototypes `agent-acad3c8820d6fa730`, `agent-a5efb71446e512276`,
  `agent-a853172b43b1339f7`, `agent-a947742b0696d93b6`.
- From 2026-11-29: `agent-ac92d4625fa2417cf` is the live two-row branch.
  Superseded or landed: `agent-a684a646cd05ab8ec` and `agent-a96f8b4fc38535efc`
  (two rows, earlier rounds), `agent-a5360d789777ad853`,
  `agent-ad59959130804f757` and `agent-a1dfeff38b9f541db` (count labels),
  `agent-aa8f44a649b845772` (SA tag), and the reviewers' detached worktrees
  `agent-ac4a7eb5009c6f9fd`, `agent-a534ad6977eff6af3`,
  `agent-a48bc154bc56aabfe`, `agent-a7cba23b9472d5715`,
  `agent-afcf60b7af4a3a7bb` and `agent-a70bcae358fbcce42` (the last holds
  untracked `zzprobe-*` files).
- Outside the repo: `~/src/jbrowse-components-cifix` (branch `ci-fix`, an
  installed worktree used as `JBROWSE_COMPONENTS` for the ggjbrowse check) and
  `~/src/ggjbrowse-canary` (ggjbrowse branch `engine-check`).

## Captures

- Specs, capture scripts, review inputs and pictures are in
  `~/jb-sv-panel-2026-11-28/` on the laptop. `round3/` is the 2026-11-28 round
  (`context.md` is the agent brief; `tools/cap.sh` shoots a build already on
  ada, `tools/shoot.sh` a new commit; `specs-all/` holds both panels' specs).
  `round4/` is 2026-11-29: `briefs/` (every agent brief), the reviewers' probe
  files (`labels-review*/`, `rows-review/`), `gates/` (the ada logs) and the
  final pictures (`shots-labels5/`, `shots-rows6/`, with `shots-rows4/` for
  every locus). `earlier/` holds the first two panels.
- **Keep all of it out of `~/.cache` and out of the session scratchpad**: each
  was emptied mid-session by something unknown, once.
- **ada ports 3917, 3961 and 3962 hold long-running servers**; a capture
  pointed there shoots the wrong build. Both scripts refuse a busy port and
  check `build-info.json`'s commit.
- **`npx serve` outlives its parent on ada**; kill by port after a shoot.
- **A config writing `unit: chain` stays grey**; only the menu action sets the
  colour field, so a spec sets `encoding.color: 'insertSizeAndOrientation'`.
- Arrowheads are legible at `pileup: { mark: { height: 14 } }` and dpr 2;
  `filter: [{ field: 'split', equal: true }]` keeps the split reads only.
- The kero server sends no Content-Length, so `samtools` cannot seek in that
  BAM; read it with `@gmod/bam`.
