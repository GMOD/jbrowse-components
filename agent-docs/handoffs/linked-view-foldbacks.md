---
name: linked-view-foldbacks
description:
  "Long-read SVs drawn straight from a BAM (kero-browse's STK11 'read rotation',
  COLO829 foldback, a twenty-example panel): three questions waiting on Colin's
  picks, each with a built prototype (linked-view piece colours by own strand,
  two rows for a foldback, a class offset for aggregate arcs on one line), what
  each showed, and what to do after each pick."
---

# Long-read SVs in the alignments track

Started 2026-11-28 from Colin comparing JBrowse with kero-browse's "read
rotation" track (https://kero.hgc.jp/examples/CLCL/hg38/index.html, BAM
`https://kero.hgc.jp/cgi-bin/download/CLCL/bam/RERF-LC-KJ/minimap2/1d.sorted.mod.bam`,
chr19:1,201,271-1,232,962). His aim: the default track, or the default plus one
Read connections switch, draws an SV well with nothing hand-tuned, and "i need
users to really intuitively understand our visuals". He also said "do nothing"
or a small adjustment is an acceptable outcome.

**Three questions wait on his picks** at
https://claude.ai/artifact/VuSyzXK2mDF44KN8dCrmWE (private; today on the left, a
built prototype on the right). The two earlier pages (`P2PuUioGHSfut3GkpqEtRd`,
`Q6s7EYm9uxAdnf1ed28ecW`) are superseded.

## Settled

- **The two arc bands are named Aggregate arcs and Per-read arcs** (Colin's
  pick), in menus, chips, legend and docs. Config slots keep their names.
- **Aggregate arc counts stay exact.** On 222 truth junctions (COLO829 ONT R10
  2024, HG008-T ONT R10, HG008-T HiFi) the largest exact junction holds a median
  95 to 98% of the reads within 100 bp; grouping within 50 bp (`e57b13b61b`)
  would fold about 10% of arcs into a neighbour in repeats. The STK11 undercount
  (2 and 2 where 9 and 7 reads support) is 2019 R9 chemistry.
- **Per-read arcs keep drawing a split join the aggregate band also draws.**
  Drawing it once (`67ef94bb53`) lost one-read joins at three loci.
- **"Arrowhead follows the colour" (`2f10b16d4f`) is declined.** At a split-read
  deletion it points all seven supporting reads right when three map reverse,
  and a piece's arrow flips when a second region is opened.

## Reviews of the three picks (2026-11-28)

Colin answered the page with "get subagent review". Three Opus reviews followed
the earlier Fable one: a cold reader given only anonymised pictures, an
adversarial design review against the code and ADRs, and a code review of what
had landed.

- **Colours: own strand.** The Fable and design reviews both rule for
  `d06f0d1be2` (75% and 80%); nothing but the colour bake, legend wording,
  tooltip line and pass-through layout getters reads the frame. The cold reader
  read the arrowhead variant fastest at inversions but named its arrows as
  false, and called own strand "the honest fallback". All three rank today's
  colours last.
- **Two rows: yes, without the blank row, after one fix.** The design review
  found `foldsOnto` excludes only primary mates, so a paired chain whose mate's
  supplementary overlaps the other mate on the opposite strand steps down as a
  false foldback. The cold reader preferred the blank row (pairs read at a
  glance; about 11 molecules on screen against 18 without and 25 today); Colin's
  "never trade pileup rows" rule decides against it.
- **Arc offset: declined** by the design review (85%); the cold reader only
  slightly preferred it.
- **The count-label layout that landed was backed out.** The code review found
  that a row is laid out against the anchors and never against where labels end
  up, so it can create an overprint that was not there (green 54 at x 1000, blue
  33 at 1005, blue 20 at 1016); a count can drop because it overprints a count
  of another colour; a row can run off the canvas; and a count drawn in its
  arc's colour at 9 px fails contrast on the light theme (unstranded grey about
  1.5:1, forward-strand pink about 2.4:1). Both reviewers found the coloured
  digits faint. The rework keeps the text colour.
- **"Per-read arcs" is not literally true where reads agree to the base**: those
  share one thicker arc (`arcClustering.ts`). Colin picked the name knowing
  that; the docs now say it. The legend heading stays "Arc colors" because
  `keyJunctionSplitsWithArcs` keys aggregate split classes there too.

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

## The three open questions

- **Linked-view piece colours.** Today an unpaired split piece is pink when it
  runs with its molecule's frame and blue when flipped, while the arrowhead
  shows the mapping strand, so a blue piece can point right (Colin: "it doesnt
  make intuitive sense to me why blue is forward"). Recommended: `d06f0d1be2`,
  each piece its own mapping strand, frame and consensus deleted (about 1,000
  lines), ADR-289 drafted as Proposed. A row-by-row review at 14 px rows found
  it the only variant where colour, arrowhead, hover and legend never disagree
  and nothing changes with the view. Its cost: a small inversion's single blue
  band becomes two mirror-image row patterns, one per sequencing strand (HG008-T
  chr3:184,711,500). What today's colours get wrong:
  - STK11's two forward flanks are "inverted" and the reverse middle "same
    strand", because the middle is the primary.
  - Two-piece reads of one structure and strand colour opposite ways (HG00151
    chr1:197,785,500, reads `7f08dafa` and `6b289bcf`).
  - A chain's primary strand is read only from a loaded primary record
    (`chainFields.ts`), else the frame is forward, so with the far end off
    screen the colours are plain mapping strand under labels saying "same
    strand" and "inverted".
  - The fallback if the single band matters more: frame = the sign of forward
    minus reverse aligned length over the molecule's pieces, read from the SA
    tag, no consensus pass, labels "Split segment (molecule's main direction)"
    and "Split segment (flipped within its molecule)". Unbuilt.
- **Two rows for a foldback**, branch `worktree-agent-a947742b0696d93b6`
  (`424e71b596`; the rule is `c792f5fa1a`). A piece steps down a row only when
  it overlaps, by 50 bp or more, a piece of its molecule on the opposite mapping
  strand; a same-strand overlap keeps one row and the yellow bar. Better at
  every foldback and at STK11, pixel-identical at two of three tandem
  duplications. Rows at the COLO829 foldback: 124 today, 181, or 238 with a
  blank row under each stacked molecule (drop `424e71b596` to restore it).
  Recommended: take it without the blank row. `sv-combined` (`df6876c5b9`)
  stacks it on `d06f0d1be2` for the picture of both taken.
- **A class offset for aggregate arcs on one line**, `arcdodge-class-offset`
  (`f805bb5e71`): Colin's vertical-jitter idea as a fixed drop for RR-type arcs.
  Recommended: leave the arcs. It shows the hidden arc only when both ends are
  on screen, does nothing to arcs flat along the floor, and puts the wider arc
  below the narrower at a small inversion.

## After each pick

- **Own strand taken**: `d06f0d1be2` needs the review's fixes: the frame wording
  in `configSchema.ts` (it generates the public config page),
  `colorFieldDefs.ts`, `paper-sv-reads.ts` and a `tables.test.ts` title; the
  ADR's sentence on `scale.names` (a `range` with no `domain` silently swaps
  forward and reverse); a test running a reverse primary through
  `attachChainFields` to the colour; ggjbrowse's `test-connections.R` checks the
  old labels and levels; every figure with `unit: 'chain'` under
  `insertSizeAndOrientation` reshoots.
- **Today's colours kept**: fix what the review found in them: read the
  primary's strand from the SA tag when the primary is not loaded, and check
  whether `assignBuckets` merging pieces that overlap by 1 bp is what froze the
  consensus at the HG00151 inversion (inferred from code, not instrumented).
- **Two rows taken**: rebase the branch, try hover and click on a stacked
  molecule in a browser, try paired short reads, write the ADR.
- **Any pick**: run `jb-test`, `--types` and `pnpm lint:eslint` on ada before
  landing; no wide suite has run on any of these commits.

## Worth fixing whatever is picked

- **The primary of a split read whose other piece is off screen paints
  "Normal"**: a piece counts as split only when a supplementary record of its
  chain is loaded (HG008-T chr7:361,636, read `213517641`). Decide "split" from
  the SA tag.
- **Paired short reads in the linked view** put the discordant pairs below a 500
  px track unless the `svSignal` filter is on.
- **An interchromosomal join has no mark in the default track**; only the linked
  view connects the windows.

## Follow-ups from the band rename

- Published figures still show the old chips, legend titles and menu rows: the
  `rnaseq/*`, `circrna/*`, SV and `cancer_sv/*` figures, and the menu figures
  `alignments/select_arc_display`, `alignments/filter_dialog`,
  `alignments_soft_clipped_menu`, `alignments/read_cloud`. Reshoot and publish
  before the next docs deploy.
- ggjbrowse asserts the old labels (`test-connections.R` "Arc colors",
  `test-alignments.R` and `test-grammar.R` "Junctions"); they change with its
  next bundle rebuild.

## Leftover worktrees and branches

- Landed by cherry-pick, so the removal guard still sees commits main lacks:
  `agent-a99e52b52eb2f64a8` (the band rename) and the count-label commit in
  `agent-a7d560d3c71505c14` (that worktree also holds `arcdodge-class-offset`,
  an open pick).
- Superseded: `agent-acad3c8820d6fa730`, `agent-a5efb71446e512276`,
  `agent-a853172b43b1339f7`, and the `band-names` naming spike
  (`../jbrowse-components-band-names`).
- Remove the prototypes Colin does not pick once he has picked.

## Captures

- This round's specs, capture scripts, page builder and pictures are in
  `~/.cache/jb-sv-panel-2026-11-28/round3/` on the laptop (`context.md` is the
  agent brief; `tools/cap.sh` shoots a build already on ada, `tools/shoot.sh` a
  new commit). The earlier panels are one level up.
- **ada ports 3917, 3961 and 3962 hold long-running servers**; a capture pointed
  there shoots the wrong build. Both scripts refuse a busy port and check
  `build-info.json`'s commit.
- **`npx serve` outlives its parent on ada**; kill by port after a shoot.
- **A config writing `unit: chain` stays grey**; only the menu action sets the
  colour field, so a spec sets `encoding.color: 'insertSizeAndOrientation'`.
- Arrowheads are legible at `pileup: { mark: { height: 14 } }` and dpr 2; at the
  default row height the arrowhead variant changes under 0.2% of pixels.
  `filter: [{ field: 'split', equal: true }]` keeps the split reads only.
- The kero server sends no Content-Length, so `samtools` cannot seek in that
  BAM; read it with `@gmod/bam`.
