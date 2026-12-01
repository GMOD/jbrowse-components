---
name: a-counted-arc-per-cluster-of-discordant-pairs
description: The Aggregate arcs band never counts pairs, so a short-read deletion hides most of its support. A spike draws an "N pairs" arc per cluster, but a fixed three-pair floor is noise on one deep sample; it waits on a depth-relative floor.
---

# A counted arc per cluster of discordant pairs

Colin asked 2026-11-29 at a short-read deletion whose paired evidence the
Aggregate arcs hide. Ruled: not as built, since a fixed pair floor is noise on
some deep libraries.

**The spike** (branch `worktree-agent-aea8b8b06621f22b2`: `3e4dc37b14` clusters,
`2138a185f5` draws; ~390 lines, no shader change) joins `svSignal` pairs of one
class whose 3' ends lie within the insert band's upper bound, by
`linkWithinWindow`, and draws feet at the innermost 3' ends with "N pairs". At
HG008-T chr9:21,930,000-21,990,000 it reads well (80 pairs under 59 split reads).
At an HG02768 inversion (chr1:39,658,200-39,661,800) pairs and splits share colors,
the key repeats rows and split counts lose their labels.

**Against it**: floor-3 arcs per ordinary 60 kb window, 25 windows: HG02768 36x
mean 0.08, HG008-N 173x 0.52, HG002 63x 2.8, HG002 294x 21.0 (max 30). HG002's are
the library tail (203 of 211 long-insert pairs at 1.0-1.5 kb against a W of 1138).

**What would bring it back**: a depth-relative floor. Pairs over depth is 0.02-0.05
for ordinary clusters and 0.31 for known events; at 0.1 the 294x sample keeps 9 and
11 of 13 known events stay, computed offline. Get arcs per ordinary window with the
floor on the depth at the feet, as `junction.splitFraction` (ADR-296). Also: one
key row per color, split counts kept, and whether it is a default at all (IGV draws
none; Per-read arcs show the pairs twice).
