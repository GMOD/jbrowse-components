---
name: linked-view-foldbacks
description:
  "Long-read SVs drawn straight from a BAM: band names, own-strand colours,
  split-from-SA-tag colour, the count-label layout, two rows for a foldback
  placed in strand blocks and the linked view's derived colour are landed;
  three wider fixes wait on spikes and a call."
---

# Long-read SVs in the alignments track

Started 2026-11-28 from Colin comparing JBrowse with kero-browse's "read
rotation" track (https://kero.hgc.jp/examples/CLCL/hg38/index.html, BAM
`https://kero.hgc.jp/cgi-bin/download/CLCL/bam/RERF-LC-KJ/minimap2/1d.sorted.mod.bam`,
chr19:1,201,271-1,232,962). His aim: the default track, or the default plus one
Read connections switch, draws an SV well with nothing hand-tuned, and "i need
users to really intuitively understand our visuals".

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
- **Aggregate-arc counts that would overprint are set apart**
  (`features/junctions/labelLayout.ts`): one left-to-right pass pushes a count
  right of the counts before it on its level, a count closer than the gap
  counts as overprinting, a count past its reach is dropped, and only arcs
  within a flat 2 px of each other share one count. A pushed count and the one
  it was pushed off carry an underline in their arc's colour. HG008-T
  chr7:361,636 reads "3 33 2 54", COLO829 chr7:126,527,390 "16 19", the PTEN
  deletion "32 6" (ADR-288 keeps a split and a gapped deletion as two
  junctions).
- **A read that folds back over itself takes two rows, one strand each, joined
  by an elbow** (ADR-290). Four probing reviews; the last compared the path a
  host draws from the tables' `elbowAlongRow` / `elbowAlongEndRow` columns with
  the display's at 68 elbows (flipped regions, seams, a three-piece molecule, a
  mate link across a fold's rows) and found them the same. Its probes are in
  `round4/rows-final/`.
- **The linked view paints a plain fill by insert size and orientation**
  (ADR-292), so a config writing `unit: chain` alone colours a fold's two rows
  by strand; the specs that wrote the colour beside the unit for that reason
  dropped it. Round 6's reviews are in `round6-review/`.
- **Folded molecules are placed first, in two blocks by the strand on their top
  row** (ADR-290, amended): Colin found the alternating red-over-blue and
  blue-over-red pile messy and picked the blocks over "forward strand always
  on top" from captures of both. The picks page, with its captures, is
  `round6-review/picks-page/`.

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
- **Two more for a fold, both in ADR-290's Rejected table**: a thin bar in
  the overlap colour on the seam between its rows (mocked, never built; Colin
  dropped it for now), and going back to one row under the yellow bar.
- **Count labels, each tried and declined**: a group recentred on its arcs (318
  lines, cubic cost, and no picture needed it); a twin tolerance scaled to the
  arc's span (it hid an alternative acceptor's 40 under an 812 with feet 21 px
  apart); hiding the PTEN gap deletion's 6.

## Next

- **A seam-crossing elbow in the tables API**: `alignmentConnectorCurves`
  takes one `reversed` and says both ends lie in one region, so a host drawing
  an `elbowAlongRow` across a seam has to map the corner through `endRegion`
  itself. The last review's probe did that and agreed with the display; the
  function's doc does not say how.
- **ggjbrowse follows each push that changes the tables**: run its
  check-against-jbrowse script against the pushed main, then commit the bundle.
  A fold no longer reports an overlap span, so ggjbrowse's overlap test reads a
  hand-built tandem duplication (`volvox-tandem-dup.bam`).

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
- **The tables parity helper's linked-view case** compares only reads that
  overlap the window, where the tables also list the mates a connector joins
  from left of it, so `unit: 'chain'` cannot run as an ordinary parity case.
  Filtering the helper's export side to the window would let it.
- **A count under a band chip.** At `circrna/zkscan1_backsplice` the count of an
  arc whose apex is off screen to the left sits under the "Aggregate arcs" chip.
  The count layout keeps off the divider between regions and could keep off the
  chip row (`bandChipRowWidth`) the same way.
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

## Figures

- **Republished on 2026-11-29**: 49 figures, among them every `rnaseq/*` but
  `junction_track`, the menu figures, the long-read linked-view figures and
  `cancer_sv/derivative_inserts` and `derivative_synteny`, whose frames grew
  with a fold's second row. The per-figure comparison against the published
  copies, with pixel counts, is in `round5-figures/` (`cmp*.txt`, `diffs/`).
- **Republished again after the fold order and the derived colour**:
  `cancer_sv/derivative_inserts`, `derivative_synteny`,
  `k562_fusion_inspector_reads`, `k562_bcr_abl_split` and
  `inversion_long_read`. Twenty other linked-view and split-read figures were
  reshot and came back identical to the pixel (`round6-review/figs/`).
- **Reshot and not published, each for a reason outside this thread**:
  - `rnaseq/junction_track`: a feature-track count "21" prints under the 1161
    arc.
  - `gene_track_collapse_introns`: three isoforms draw under a "One isoform"
    chip, and the axis's "800" sits under the chip.
  - `cancer_sv/k562_fusion_inspector_all` and `_pair`: 12 css px clipped below
    the fold after an SV inspector restyle.
  - `alignment_clipping_indicators`: the bottom pileup rows are cut.
- **Not in the figure store, so not shot**: `grant/sv_translocation_*`,
  `grant/sv_row_*`, and the hand-made `pag2026/linked_reads`,
  `pag2026/read_arcs` and `inversion_pair_orientation`.

## Leftover worktrees and branches

The removal guard refuses a worktree whose commits landed by cherry-pick, so
these stay until someone clears them by hand.

- From 2026-11-28: `agent-a99e52b52eb2f64a8` (band rename),
  `agent-a7d560d3c71505c14` (first count-label layout and the declined
  `arcdodge-class-offset`), `agent-a6bfe7401e5b098e1` (own strand), the
  `band-names` spike, the `sv-combined` picture branch, and the earlier
  prototypes `agent-acad3c8820d6fa730`, `agent-a5efb71446e512276`,
  `agent-a853172b43b1339f7`, `agent-a947742b0696d93b6`.
- From 2026-11-29, all superseded or landed: `agent-a684a646cd05ab8ec` and
  `agent-a96f8b4fc38535efc` (two rows, earlier rounds),
  `agent-a5360d789777ad853`, `agent-ad59959130804f757` and
  `agent-a1dfeff38b9f541db` (count labels), `agent-aa8f44a649b845772` (SA
  tag), and the reviewers' detached worktrees `agent-ac4a7eb5009c6f9fd`,
  `agent-a534ad6977eff6af3`, `agent-a48bc154bc56aabfe`,
  `agent-a7cba23b9472d5715`, `agent-afcf60b7af4a3a7bb` and
  `agent-a70bcae358fbcce42` (the last holds untracked `zzprobe-*` files).
- From round 6: `agent-aefe573713defd8ed` (derived colour, landed by
  cherry-pick), `agent-af767be242c748efc` on `spike-fold-forward-on-top`
  (declined), and `spike-fold-strand-blocks` (landed by cherry-pick).
- Outside the repo: `~/src/jbrowse-components-cifix` (an installed worktree
  used as `JBROWSE_COMPONENTS` for the ggjbrowse check, detached at
  `2c1cbc2929`) and `~/src/ggjbrowse-canary` (ggjbrowse branch `engine-check`,
  pushed as ggjbrowse main `d35c224`, which carries that engine).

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
  two panels.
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
