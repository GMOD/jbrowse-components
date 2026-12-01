# SyntenyFollow

- **Navigating wakes the pass that asked.** Anything `alreadyShowing` never
  accepts is a loop that starves jest's own timeout.
- **`planLevel` alone reads observables**: `execute` tracks nothing past its
  first `await`, so a value missing from `FollowStep` gives a follow that works
  once.
- **Whatever navigates a followed row opens with `beginStackMove`**, or the
  anchor's next move undoes it. A mark anchors the row it sends; a "move other
  panel" anchors the row it leaves. The trigger for a touch is the input
  (`RowTouchArea`), never the action; a script that wants a row to lead calls
  `setFollowAnchorIndex`.
- **Nothing here canonicalizes a refName.** `featureData`'s dictionaries are
  renamed in the fetch and `ResolvedSpan.refName` on receipt; renaming one alone
  makes `alreadyShowing` never match.
- **Scan the blocks once per pass** (`followWindowMapping`'s `scan`).
- **Assert a row's motion in bp**, not `offsetPx`: its scale changes through a
  pan.
- Declined: mapping a window through the whole target contig rather than one
  piece of it (499 of 5,737 2 Mb hg38-to-mm39 windows answered over 10x their
  width); a `partial` report that navigates, since a control that moved a
  followed row would fight the follow; and flipping a row to match orientation,
  which hides half of an inversion.
