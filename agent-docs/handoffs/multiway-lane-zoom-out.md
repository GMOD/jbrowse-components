---
name: multiway-lane-zoom-out
description: "A MultiWaySyntenyDisplay lane drops the ribbons a reader was looking at when a zoom-out brings in a larger match. Two unlanded answers, both held by Colin (2026-12-03): hold the incumbent longer (a one-constant prototype) and a second region per genome lane (a reviewed branch with one open defect). The measured comparison, the pick page and what each needs before it lands"
---

# Multi-way lanes on a zoom-out

State as of 2026-12-03. Nothing here is on main. Colin saw the three versions
side by side and said "lets hold it".

## The problem

- A genome lane draws one contig and on it one block. A zoom-out that brings in
  a larger match elsewhere moves the lane to it, and the ribbons the reader was
  looking at go while their genes are still on screen. Colin's report: "the
  older synteny ribbons on the right side of screen disappear".
- To reproduce it, zoom the view (`view.zoomTo(view.bpPerPx * 2)`). A jump
  (`navToLocString`, the search box) empties the display's features for a tick,
  every lane's decision goes undefined, and the next frame is a fresh election.
  Whether a jump should drop the incumbents is unruled.

## The two branches

- **`worktree-lane-hold-longer`** (`e588024a34`, one commit): `SWITCH_MARGIN`
  in `syntenyHysteresis.ts` from 1.5 to 3. A prototype for captures only: the
  constant is shared with the synteny follow, so a landing scopes it to the
  lane's contig and block picks, adds tests, and reruns the
  `multiway-lane-stability` and `multiway-lane-fit` records.
- **`worktree-lane-second-stretch`** (`f9f9cb40a7`, 25 commits): a genome lane
  over a gene-pair source draws a second region beside its first, with a ruled
  seam, a chip naming the right-hand region, `rows.maxRegions` and **Lanes →
  One region per lane**. Its ADR-300 and the zoom-out probe with its record are
  on the branch. On that commit the changed-suites run, the typecheck, `pnpm
  verify --full` and eslint passed on ada.
- Both need a rebase, and ADR number 300 may be taken by then.

## Open on the two-region branch

- **An overlap drops genes main draws.** Where the two fitted blocks overlap by
  up to the pad, `sidesApart` (`laneStack.ts`) ends the elected side at the
  overlap's midpoint, and a gene at the end of the elected block goes undrawn
  or is cut. The elected side should end at its own block's edge and the second
  start there. Found by the last review, not fixed.
- **ADR-300 sentences the code contradicts**: drag moves both regions; touching
  blocks leave no pad; near an edge the chip is clamped off the rule; the gate
  is "any named record", so one named record in a chain source turns it on.
- **Left by choice**: the second region is not drawn while the elected one
  morphs; a lane's gene and group fetches rerun when its second comes or goes;
  pins and flip act on the elected region; an ordinary window gains narrow
  second regions at the row edges.

## What was measured

Drops are zoom-outs that leave undrawn over a quarter of what a lane drew one
step in, from the branch's `multiwayZoomOut.probe.ts`. The hold-longer column
came from scratch runs of the same walk with the margin swept, and is in no
record.

| source               | lane zoom-outs | today | hold longer | two regions |
| -------------------- | -------------: | ----: | ----------: | ----------: |
| grape gene pairs     |            441 |    32 |          16 |          21 |
| primate gene pairs   |            601 |     4 |     not run |           3 |
| hg38 liftOver chains |            736 |    45 |          37 |          72 |

- Two regions is gated off alignment sources for the last row. Three rules
  tried against it are in ADR-300's Rejected alternatives.
- Holding longer draws less at the loci where a lane would have moved: at grape
  chr1:17-21 Mb the six lanes draw 84 linked genes today, 56 held and 140 with
  two regions. Both together measured 17 drops on grape in one scratch run.
- On the pan walk (`multiwayLaneStability.probe.ts`) a margin of 3 changed
  contig no more often on any lane and oscillated on none; arabidopsis crossed
  on 48 steps against 35.

## Two outside reads

- A worth-landing review said not to land two regions: the gain sits at one
  zoom step of one demo and the surface is about 1,400 source lines. It is the
  review that proposed holding longer.
- A cold reader shown unlabelled captures wanted what they were looking at to
  stay and the newcomer to be added beside it, and found two regions busier on
  the ordinary window.

## Next

- **Colin's pick**: hold longer, two regions, both, or leave as is. The page is
  <https://claude.ai/artifact/4xTMwoFbndR46Wpj5hSLnU>; a pick saved there is the
  artifact's `picks/zoom-out` document, and none was saved.
- **Hold longer**: scope the margin, test, rerun the two records, review.
- **Two regions**: fix the overlap, correct ADR-300, rebase, rerun the gates,
  one more review of the fix.
- **Leave as is**: the probe and its one-region columns are still a yardstick
  worth landing on their own; delete both branches after.
- Whichever lands, say in `reference/DRIVING_THE_APP.md` that a zoom capture
  zooms and does not jump.

## Where things are

- Worktrees under `.claude/worktrees/`: `lane-second-stretch`,
  `lane-hold-longer`, and `lane-second-review`, a reviewer's copy at the
  two-region branch's commit that holds nothing of its own.
- `~/jb-lane-zoom-out-2026-12-03/` on the laptop: the six review reports, the
  capture and trace scripts (`capture/tmp-lane-second.ts` shoots two builds at
  six loci through a real zoom), the scratch experiments with their outputs,
  and the page's source and captures.
- ada: builds and captures in `~/jbshoot/lane-second-*` and
  `~/jbshoot/lane-zoom-*`, pruned once idle a week.
