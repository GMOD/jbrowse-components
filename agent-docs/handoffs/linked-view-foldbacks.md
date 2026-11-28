---
name: linked-view-foldbacks
description: "Long-read SVs drawn straight from a BAM (kero-browse's STK11 'read rotation', COLO829 foldback, a ten-example panel): four questions waiting on Colin's picks with a prototype commit each (split-junction counts within 50 bp, linked-view piece colours, sub-rows for overlapping pieces, split joins drawn once), what each showed, and what to do after each pick."
---

# Long-read SVs in the alignments track

Started 2026-11-28 from Colin comparing JBrowse with kero-browse's "read
rotation" track (https://kero.hgc.jp/examples/CLCL/hg38/index.html, BAM
`https://kero.hgc.jp/cgi-bin/download/CLCL/bam/RERF-LC-KJ/minimap2/1d.sorted.mod.bam`,
chr19:1,201,271-1,232,962). His aim: the default track, or the default plus
one Read connections switch, draws an SV well with nothing hand-tuned. He also
said "do nothing" or a small adjustment is an acceptable outcome.

**Nothing is landed.** Four questions wait on his picks at
https://claude.ai/artifact/P2PuUioGHSfut3GkpqEtRd (private; today on the left,
a prototype on the right, twenty real examples over two panels). The earlier
page (https://claude.ai/artifact/Q6s7EYm9uxAdnf1ed28ecW) is superseded. The
recommendations below are the ones left after a second panel, a breakpoint
scatter measurement and an independent cold read overturned two of the first
four.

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

## What the ten-example panel showed on main

- **The default track is mostly right**: deletions (gapped and paired), the
  HG00151 inversion, the COLO829 foldback and a tandem duplication each show an
  arc of the right class and a depth change.
- **The linked view is good at the inversion and the duplication** and breaks
  down where a molecule covers the same reference twice (foldback, STK11, the
  der(3) and chr3–chr10 molecules): the yellow overlap bar hides one piece.
- **Paired short reads in the linked view** put the discordant pairs below a
  500 px track unless the `svSignal` filter is on. Not acted on.
- **An interchromosomal join has no mark in the default track**; only the
  linked view connects the windows. Not acted on.
- **"Linear read vs ref"** of the three-piece read draws three overlapping
  ribbons in one colour; it does not stand in for kero's picture.

## The four questions, each with its prototype

- **Split-junction counts, `e57b13b61b`.** At STK11 the arcs say 2 and 2 where
  9 and 7 reads support them: the band counts per exact (start, end), these ONT
  reads place a breakpoint up to about 50 bp apart, and the floor of 2 hides
  the singletons. The prototype groups split-source junctions of one kind
  whose two ends are both within `SV_INDEL_MIN_BP` of the best-supported one,
  measured to that seed only, and draws one arc at the seed's coordinates with
  the group total. Gap deletions and splices stay exact. It reverses the
  exact-coordinate line of ADR-288 and ARC_BAND.md, so it is Colin's call.
  Recommended: leave the counts exact. Measured on 222 truth junctions (COLO829
  ONT R10 2024, HG008-T ONT R10, HG008-T HiFi), the largest exact junction
  holds a median 95 to 98% of the reads within 100 bp, 3 fall under 80% and
  none is hidden; on 2019 R9 reads the median is 50%, and at STK11 20%. Over
  whole normal chromosomes 50 bp grouping folds about 10% of today's arcs into
  a neighbour, mostly in satellites and segmental duplications. Worth fixing
  either way: two junction kinds on the same coordinates hide one another and
  their labels overprint ("33:54" at HG008-T chr7:361,636). Open in the prototype: `tables.ts` also calls
  `mergeJunctions`; with `above`/`below`/`auto` placement the seed can differ
  between layout and draw; hover and click were never tried in a browser. At
  the inversion the two junction kinds share coordinates and one hides the
  other, on main too.
- **Linked-view piece colours.** Today an unpaired split piece is pink when it
  runs with its molecule's frame and blue when flipped, while the arrowhead
  shows the mapping strand, so a blue piece can point right (Colin: "it doesnt
  make intuitive sense to me why blue is forward"). The frame is v4.3.0's
  `flipStrandLongReadChains: true` (#5194), which flipped the arrowhead too.
  Three variants:
  - Recommended: leave the colours, and reword the legend and hover to say the
    colour is relative to the molecule (unbuilt). Today's colours read best at
    small inversions, split-read deletions, duplications and a dense cluster.
    They mislead in a two-region view of a large inversion (HG008-T chr7
    361,636 ↔ 35,959,031): every piece in one window is "inverted", the
    reference-collinear flank included, and a piece changes colour with what
    else is on screen.
  - `2f10b16d4f`: today's colours, arrowhead follows the frame as in v4.
    Declined after review: its arrows disagree with the grey reads beside
    them and the change is barely visible.
  - `d06f0d1be2`: each piece its own strand, frame and consensus deleted
    (about 1,000 lines), ADR-289 drafted as Proposed. Touched suites,
    typecheck, eslint and oxlint pass. At the inversion the pink–blue–pink
    band down the pile becomes two alternating patterns.
    Never wrong, noisy everywhere; a duplication mapped reverse reads as
    inverted. The alternative if strand honesty outranks a tidy pile.
  - `2d023298cb` (on the previous one): own strand only when the molecule
    changes strand, grey otherwise. Declined: it hides split reads and greyed
    one flank misleadingly (HG008-T chr11:68,232,232).
- **Sub-rows for overlapping pieces, `a7a737d29d`** (on own-strand colours).
  An overlapping piece steps down a row in a geometry-only walk order, steps
  join by an elbow, and a blank row follows each stacked molecule. Clear gain
  at the foldback, partial at STK11 (single-junction molecules keep today's
  loops), arguably worse at the tandem duplication, and 124 → 238 rows at the
  foldback. Clearly better at all three real foldbacks over both panels,
  worse at both tandem duplications, the same elsewhere. Recommended: a
  narrower form, unbuilt: step down only a piece overlapping one on the
  opposite strand, and keep the yellow bar for a same-strand overlap. The
  lanes-inside-one-row idea drawn on the page is declined: a lane is 3 to 5 px
  at real row heights.
- **Split joins drawn once, `67ef94bb53`** (spike). With Read arcs on, each
  long-read junction draws above and below coverage and closes into an
  ellipse. Recommended: leave both. The spike loses one-read joins that have
  no arc over coverage (STK11, a COLO829 duplication, HG008-T Illumina). The
  form to build if the ellipse still matters leaves out only the joins the
  junctions band is really drawing.

## After each pick

- **Narrow sub-rows taken**: on `a7a737d29d`, change which chains stack to
  opposite-strand overlaps, reshoot both panels' foldbacks and duplications.
- **Counts taken**: rebase `e57b13b61b`, fix the three open items above, amend
  ADR-288 and ARC_BAND.md, reshoot figures with junction labels.
- **Arrowhead variant taken**: rebase `2f10b16d4f`, add a hover test, check
  sort and group by strand in the linked view, record it as an ADR. ADR-289
  and `d06f0d1be2` are then dropped.
- **Own strand taken**: `d06f0d1be2` still needs the review's fixes: the
  frame wording in `configSchema.ts` (it generates the public config page),
  `colorFieldDefs.ts`, `paper-sv-reads.ts` and a `tables.test.ts` title; the
  ADR's sentence on `scale.names` (a `range` with no `domain` silently swaps
  forward and reverse); a test running a reverse primary through
  `attachChainFields` to the colour; ggjbrowse's `test-connections.R` checks
  the old labels and levels; every figure with `unit: 'chain'` under
  `insertSizeAndOrientation` reshoots.
- **Any pick**: run `jb-test`, `--types` and `pnpm lint:eslint` on ada before
  landing; no wide suite has run on any of these commits.

## Leftover worktrees

`agent-acad3c8820d6fa730` (`1cb8b0954d`) is superseded by `d06f0d1be2`;
`agent-a5efb71446e512276` and its duplicate `agent-a853172b43b1339f7`
(`720c31a7e1`) by `a7a737d29d`. Remove them, and the prototypes not picked,
once Colin has picked.

## Captures

- The panel's specs, the capture script and the page builder are in
  `~/.cache/jb-sv-panel-2026-11-28/` on the laptop (`specs/spec_<name>.json`,
  `shoot.sh <slug> <port> <outdir> <variant...>` with `SPECS=` and `SHA=`).
  The second panel's specs are under `panel2/` and the scatter study's
  scripts and result tables under `scatter/`. The pictures themselves are in
  the session scratchpad under `/tmp` and on the page.
- **ada port 3917 is a long-running beta.21 demo server**; a capture pointed
  there shoots the wrong build. `shoot.sh` refuses a busy port and checks
  `build-info.json`'s commit.
- **`npx serve` outlives its parent on ada**; kill by port after a shoot.
- **A config writing `unit: chain` stays grey**; only the menu action sets the
  colour field, so a spec sets `encoding.color: 'insertSizeAndOrientation'`.
- `junctions: { labels: { show: true } }` and `junctions: { placement:
  'above' }` in `displayDefaults` both work.
- The kero server sends no Content-Length, so `samtools` cannot seek in that
  BAM; read it with `@gmod/bam`.
