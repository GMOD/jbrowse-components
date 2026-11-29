---
name: linked-view-foldbacks
description:
  "Long-read SVs drawn straight from a BAM (kero-browse's STK11 'read rotation',
  COLO829 foldback, a twenty-example panel): band names and own-strand piece
  colours are landed; two rows for a foldback is mid fix round and the aggregate-arc count labels
  rework awaits its review; both were stopped for tokens, with commits and
  what is left."
---

# Long-read SVs in the alignments track

Started 2026-11-28 from Colin comparing JBrowse with kero-browse's "read
rotation" track (https://kero.hgc.jp/examples/CLCL/hg38/index.html, BAM
`https://kero.hgc.jp/cgi-bin/download/CLCL/bam/RERF-LC-KJ/minimap2/1d.sorted.mod.bam`,
chr19:1,201,271-1,232,962). His aim: the default track, or the default plus one
Read connections switch, draws an SV well with nothing hand-tuned, and "i need
users to really intuitively understand our visuals".

He was shown three picks at https://claude.ai/artifact/VuSyzXK2mDF44KN8dCrmWE
and answered "get subagent review"; the reviews decided them (below).

## Landed

- **The two arc bands are named Aggregate arcs and Per-read arcs** (Colin's
  pick). Config slots keep their names. "Per-read" is not literal where reads
  agree to the base: those share one thicker arc, and the docs say so. The
  legend heading stays "Arc colors" because `keyJunctionSplitsWithArcs` keys
  aggregate split classes there too.
- **An unpaired split piece paints its own mapping strand in the linked view**
  (ADR-289); the molecule frame and its consensus pass are gone. A Fable
  row-by-row review, an adversarial design review and a probing code review
  agreed; a cold reader ranked the old colours last.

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

## Next, in order

- **Two rows for a foldback: finish the fix round, then review, then land.**
  The fix agent was stopped mid-task (tokens) at `a3e45b791b`, with its ADR and
  guide rewording uncommitted in
  `~/jb-sv-panel-2026-11-28/round3/tworows3-uncommitted.patch`. Done there:
  `f4e0ef2745` assigns a fold's rows once per molecule across regions, one row
  per strand, replacing the per-region walk and `walksForward`; `a3e45b791b`
  adds a long-read bench case. Not done or not checked: the diagonal joins
  between sub-rows (`isGpuLinkedReadLine` sends same-region pairs to the
  straight-line pass), secondaries and tie-breaks, the tests for exactly 50
  bp, the `runFirst` elbow, two regions, a flipped region and arrival order,
  the ADR-290 wording, captures, the bench numbers, and the browser check.
  The findings it was fixing, each with its probe input, are in
  `round3/review2/` beside that patch and in this file's history
  (`1b9de5e077`). Then: a probing code review, `jb-test` with `--types` and
  eslint on ada, land. The rule: a piece steps down a row when it overlaps, by
  50 bp or more, a piece of the same read on the opposite mapping strand; no
  blank row under a stacked molecule (a cold reader preferred one, at 11
  molecules on screen against 18; Colin's "never trade pileup rows" decides).
- **Aggregate-arc counts that overprint: review, then land or shrink.** The
  rework is `4b53bfa01f` (five commits on main as of `01d0f3032e`;
  `features/junctions/labelLayout.ts`, 318 lines): colliding counts sit side
  by side in the text colour, each with a 2 px underline in its arc's colour;
  a lighter count drops only under a heavier one of the same colour and
  class; counts keep clear of region dividers. Its author's captures show
  "33 54", "16 19" and "32" for the old "326", with RNA-seq labels unchanged.
  The probing review was stopped before it reported; its brief is the last
  Agent call for "Review count-label rework" in the session transcript and
  asks, besides breaking it, whether a version half the size would do. The
  first attempt landed without that review and had to be reverted.
- **Reshoot and publish the figures** once both are in (lists below).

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

- **The primary of a split read whose other piece is off screen paints
  "Normal"**: a piece counts as split only when a supplementary record of its
  chain is loaded (HG008-T chr7:361,636, read `213517641`). Decide "split" from
  the SA tag.
- **Paired short reads in the linked view** put the discordant pairs below a 500
  px track unless the `svSignal` filter is on.
- **An interchromosomal join has no mark in the default track**; only the linked
  view connects the windows.

## Follow-ups from what landed

- Published figures still show the old chips, legend titles and menu rows (the
  `rnaseq/*`, `circrna/*`, SV and `cancer_sv/*` figures, and the menu figures
  `alignments/select_arc_display`, `alignments/filter_dialog`,
  `alignments_soft_clipped_menu`, `alignments/read_cloud`), and the long-read
  linked-view figures show the old colours (`inversion_long_read`,
  `pangenome/long_reads`, `cancer_sv/k562_fusion_inspector_reads`,
  `paper/sv_read_evidence*`, `sv_cgiab/translocation_breakpoint_split`,
  `grant/sv_translocation_*`, jbrowse-img `sv_read_arcs`). Reshoot once the two
  fix rounds land, since the same figures change again.
- ggjbrowse: `test-connections.R` asserts "Arc colors" (still true), the old
  "same strand"/"inverted" labels and the `unpairedSplitInverted` /
  `unpairedSplitSameStrand` levels; `test-alignments.R` and `test-grammar.R`
  assert "Junctions"; the gallery's inversion image and its alt text describe
  the single blue band. All change at its next bundle rebuild.

## Leftover worktrees and branches

The removal guard refuses a worktree whose commits landed by cherry-pick, so
these stay until someone clears them by hand: `agent-a99e52b52eb2f64a8` (band
rename), `agent-a7d560d3c71505c14` (first count-label layout and the declined
`arcdodge-class-offset`), `agent-a6bfe7401e5b098e1` (own strand), the
`band-names` spike, the `sv-combined` picture branch, and the earlier prototypes
`agent-acad3c8820d6fa730`, `agent-a5efb71446e512276`, `agent-a853172b43b1339f7`,
`agent-a947742b0696d93b6`.

## Captures

- Specs, capture scripts, the page builder, review inputs and pictures are in
  `~/jb-sv-panel-2026-11-28/` on the laptop: `round3/` is this round
  (`context.md` is the agent brief; `tools/cap.sh` shoots a build already on
  ada, `tools/shoot.sh` a new commit; `specs-all/` holds both panels' specs),
  `earlier/` the first two panels and the breakpoint-scatter study. The copy
  under `~/.cache` was wiped mid-session by something unknown, so keep it
  out of `~/.cache`.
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
