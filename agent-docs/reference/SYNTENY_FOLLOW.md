---
name: synteny-follow
description: How does the synteny follow keep every row on the anchor row's window, and what breaks it silently? The two passes, the rungs, the anchor handoff, convergence and canonical refNames. Read before touching SyntenyFollow.
kind: spec
---

# SyntenyFollow

## Two passes, because the exact answer costs an RPC

- The exact pass wakes on the throttled coarse blocks, asks the worker for a
  CIGAR walk and navigates. The frame pass replans on the live blocks and
  positions through `Base1DUtils.moveTo`; the view action flushes the coarse
  blocks, an RPC per frame.
- Build a cached transform from a single-block answer alone. One built from an
  envelope has no strand and mirrors the row inside an inversion.
- Refuse a `CigarMap` that does not name the block by track, id and the
  payload's own tier: a PIF gives an alignment's coarse and fine rows one id.
  Keep a miss, or a block without a CIGAR is asked about every settle.
- Assert a row's motion in bp, not `offsetPx`; its scale changes through a pan.

## Three rungs, coarsening as the anchor's window widens

- Inside one alignment the CIGAR walk, inside one contig `followWindowMapping`'s
  envelope, wider `followSpreadSpans`. Both clocks read `followRung`.
- The envelope maps through one piece of the target contig. Through the whole
  contig, 499 of 5,737 2 Mb hg38-to-mm39 windows answered over 10x their width.
- The contig and piece votes carry `preferIncumbent`, or a fusion flips the row
  between chromosomes every frame.
- Scan the blocks once per pass; a second and third cost 3x at 500k blocks.

## The third rung is offered, not taken automatically

- `decideSpread` refuses a union that is mostly filler. Coverage alone cannot
  decide it, since an honest overview covers as little as 22%; `partialShare`
  gates it.
- Decide once and carry it; per frame flips between the two furthest placements.
  Clear it when the anchor is down to one window. Never re-judge a carried
  spread, whose windows are partial by construction.
- `partial` only reports. A control that navigated would move a row the follow
  moves.

## Reads and ordering

- Levels run outward from the anchor. A level reads the row before it as the
  answer it was placed on (`PlacedWindows`), since at rung 3 a row also shows
  the contigs between its spans
  ([mechanism](../mechanisms/carry-the-decision-not-the-rendered-state.md)).
- `planLevel` alone reads observables, as `execute` tracks nothing past its
  first `await`. A value missing from `FollowStep` gives a follow that works
  once. The placements run `untracked`, and so does reading a row this run
  wrote.
- `seq` is bumped per pass, a pass that found nothing included, or the previous
  window's answer lands underneath. It cannot see the staying row move, so
  `execute` compares live windows before navigating.
- Key `levelStates` by the level node, or a re-added row inherits a dead pick.

## Convergence is load-bearing

- Navigating wakes the pass that asked, so anything `alreadyShowing` never
  accepts is a loop that starves jest's own timeout. It accepts containment in
  the narrowest window the row can show.
- `navToResolvedSpan` takes `navTo` first. Replacing `displayedRegions` wakes
  everything and collapses a whole-genome row for good, since the fetch keeps a
  block only when both ends are in view.
- The backstop refuses the same span from the same observed window twice, and a
  rejected navigation keeps its record.
- A zero-width answer is not a place: hold the row, drop the pick, report
  `unaligned`.
- Report a failed resolve once per message per level; `notifyError` bypasses the
  snackbar's dedup.

## Touching a followed row takes the anchor

- The trigger is the input (`RowTouchArea`), never the action. A script that
  wants a row to lead calls `setFollowAnchorIndex`.
- Anything else that navigates a followed row opens with `beginStackMove`, or
  the anchor's next move undoes it. A mark anchors the row it sends; a "move
  other panel" anchors the row it leaves. A take that moved nothing is given
  back.

## Names and reported states

- Nothing here canonicalizes. `featureData`'s dictionaries are renamed in the
  fetch and `ResolvedSpan.refName` on receipt; renaming one alone makes
  `alreadyShowing` never match ([REFNAME_NAMESPACES.md](REFNAME_NAMESPACES.md)).
- Interpolating is a reported state, not a failure. The plan clears
  `approximate`; the late half may only raise it.
- The follow never flips a row (`navigation.matchOrientation` was dropped): a
  flip hides half of an inversion.
