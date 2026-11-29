---
name: a-counted-arc-per-cluster-of-discordant-pairs
description: The Aggregate arcs band counts split reads and never pairs, so a short-read deletion's default view hides most of its support. A spike draws one "N pairs" arc per cluster; a fixed floor of 3 pairs gives 21 arcs per ordinary 60 kb window on one 294x sample, so it waits on a depth-relative floor measured in the display.
---

# A counted arc per cluster of discordant pairs

Colin asked for it on 2026-11-29 at a short-read deletion ("seeing a 'reddish
arc' i think would help too...just the orange arc is not showing the paired
evidence?", then "for paired ends i think it needs a small sliding window
perhaps") and left whether to continue to judgment. The ruling: not as built,
since a fixed pair floor is noise on some deep libraries; one measurement
decides whether it comes back.

## The spike

Branch `worktree-agent-aea8b8b06621f22b2`: `3e4dc37b14` is the clustering with
its tests, `2138a185f5` draws it. About 390 source lines net, no shader change.

- **Which pairs count**: the `svSignal` discordant pairs (`READ_DISCORDANT`,
  tier above 0, mate placed), on one chromosome, classed by `pairCategory`
  (long insert, RL, LL, RR). Each pair counts once.
- **The window**: two pairs of one class join when their left 3' ends lie
  within W of each other and their right 3' ends do too, transitively, W being
  the insert-size band's upper bound. It reuses `linkWithinWindow`, the
  single-linkage pass under the interchromosomal clusters.
- **The arc**: feet at the cluster's innermost 3' ends, the pair class's
  color, an apex at 0.7 of a junction's for the same span so it nests under a
  split arc there, a count reading "N pairs", `junction.source: pair`.

At HG008-T Illumina chr9:21,930,000-21,990,000 (a 20 kb deletion) it draws 80
pairs under the split arc's 59 reads, and reads well. At an HG02768 inversion
(chr1:39,658,200-39,661,800) pairs and split reads share the LL green and RR
blue, so four arcs draw as two doubled lines, the key gains two rows of colors
it already lists, and the split counts lose their labels to the pair counts.

## The number against it

Floor-3 arcs per ordinary 60 kb window, 25 windows fixed before fetching
(`~/jb-sv-panel-2026-11-28/round7-widest/measure/pairarc-measure/`):

| Sample | Depth | Median | Mean | Max |
| --- | --- | --- | --- | --- |
| HG02768, bwa | 36 | 0 | 0.08 | 1 |
| HG008-N, bwa | 173 | 0 | 0.52 | 4 |
| HG002, novoalign | 63 | 3 | 2.8 | 8 |
| HG002, novoalign | 294 | 21 | 21.0 | 30 |

HG002's are the library's own tail: in one window 203 of 211 long-insert pairs
have a |TLEN| of 1.0 to 1.5 kb against a W of 1138, and single linkage chains
them over as much as 14.5 W. The bwa samples' few arcs include a deletion both
carry (chr4:40,023,341-40,024,661).

## What would bring it back

- **A floor relative to depth.** Pairs over depth: ordinary clusters have a
  median of 0.02 to 0.05, the known HG008-T events 0.31, and at 0.1 the 294x
  sample keeps 9 clusters in 25 windows while 11 of 13 known events stay. That
  was computed offline against window depth. The number to get is arcs per
  ordinary window with the floor on the depth at the feet, as
  `junction.splitFraction` takes it (ADR-296), on the four samples above.
- **The inversion picture**: one key row per color, and the split counts kept.
- Whether it is a default mark at all: IGV draws none, and with Per-read arcs
  on the pairs show twice.
