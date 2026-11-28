---
name: linked-view-foldbacks
description: "Drawing a long-read foldback (kero-browse's STK11 'read rotation', COLO829 chr3) in the alignments track: three unlanded prototype branches (own-strand colours in the linked view, chain sub-rows, split joins drawn once), what each showed, and what Colin ruled. Start with the own-strand branch."
---

# Drawing a long-read foldback in the linked view

Started 2026-11-28 from Colin comparing JBrowse with kero-browse's "read
rotation" track (https://kero.hgc.jp/examples/CLCL/hg38/index.html, BAM
`https://kero.hgc.jp/cgi-bin/download/CLCL/bam/RERF-LC-KJ/minimap2/1d.sorted.mod.bam`,
chr19:1,201,271-1,232,962). His aim: the default track, or the default plus
the Read connections menu, should draw the event well with nothing
hand-tuned. Nothing below is landed; the before/after page is
https://claude.ai/artifact/Q6s7EYm9uxAdnf1ed28ecW (private).

## The event

Kero's support counts (I 9, II 7, III 9, IV 7) and a 212 bp depth spike pair
the breakpoints II–IV (LL, green, 7 reads) and I–III (RR, blue, 9 reads): one
molecule reads forward to II (1,216,572), jumps to IV (1,228,569), reverse back
to I (1,216,360), jumps to III (1,219,538), forward. III–IV is in it twice.

## "Read connections enabled" means two switches

The Read connections submenu holds both **Read arcs** (a band of arcs under
coverage) and **View as pairs/link supplementary alignments** (`unit: chain`,
one row per molecule). Kero's read rotation can only come from the second.
Confusing the two cost this session most of its time.

## Branches, in the order to pick them up

- **`worktree-agent-acad3c8820d6fa730` (start here): own-strand colours.**
  Colin: "it doesnt make intuitive sense to me why blue is forward". In the
  linked view an unpaired split segment painted pink/blue against its
  molecule's voted frame (`chainStrandConsensus.ts`, since 216937f8d3 and
  4b79318214), so a forward piece could be blue. Three commits paint each
  piece by its own strand (red forward, blue reverse), delete the consensus
  pass (about 1,000 lines with tests), and add
  `adr-289-an-unpaired-split-segment-paints-its-own-strand.md`. The agent was
  stopped mid-capture: **its jest, typecheck and lint results were never
  reported**, and no before/after exists. Next: run the touched suites,
  `pnpm typecheck`, eslint on changed files, then capture STK11, the COLO829
  foldback and a short-read paired SV locus against main. Its cost, to show
  Colin: the flipped piece of an inversion is no longer blue in every row.
- **`worktree-agent-a5efb71446e512276`: chain sub-rows** (`720c31a7e1`, head
  of a prototype with two reverted TEMP commits). Pieces of one chain that
  overlap on the reference by `SV_INDEL_MIN_BP` or more stack on consecutive
  sub-rows instead of overlapping under the yellow overlap mark. Counts: STK11
  13/85 chains stack, 26 → 35 rows; COLO829 chr3:26,621,800-26,623,600 57/134,
  124 → 181; HG002 RNU2 0/992 (CIGAR gaps, no splits); gene-dense window 2/283.
  A cold Fable read found it clearer at all three loci only if a molecule's
  sub-rows are visibly grouped; Colin found it "very messy". Paused. The
  worktree `agent-a853172b43b1339f7` is a duplicate of this branch (the hook
  refused its removal); delete both together if the idea is dropped. Revisit
  only after own-strand colours land, since the pictures used framed colours.
- **`split-join-draws-once`: split joins drawn once** (`67ef94bb53`). With
  Read arcs on, each split junction draws twice (junctions dome over coverage
  and read-connections arc below, both footed per ADR-286), closing into an
  ellipse across coverage; Colin flagged it. The spike drops from the arcs the
  same-reference joins the junctions band draws. It reverses ADR-231's "split
  reads draw in both bands" and hides one-read split joins (the junctions
  floor is 2). A narrower option, unbuilt: drop only unpaired reads' joins.
  Not ruled.

## Traps met

- **ada port 3917 is a long-running beta.21 demo server** (`~/panagram/demo`).
  A capture pointed there silently shoots the wrong build. The session's
  `scratchpad/shoot.sh` now refuses a busy port and checks
  `build-info.json`'s commit; build any new capture script the same way.
- **A config writing `unit: chain` stays grey**; only the menu action
  (`setUnit`) switches the colour to insert size and orientation. Specs must
  set `encoding.color` to show what a user sees.
- `junctions.labels.show` and `junctions.placement` in a capture spec's
  `displayDefaults` were never verified to apply (first tried against the
  wrong build).
