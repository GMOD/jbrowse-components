---
status: Accepted
summary: "The workspace layout is one MST tree that React renders, and dockview is gone; a one-day spike replaced the cost estimate that had held the decision"
---

# ADR-068: the workspace layout is an MST tree, and dockview is gone

## Status

Accepted (2026-08-12).

## Context

Workspaces used [dockview](https://dockview.dev). dockview owned the grid as an
opaque blob and MST owned which views sit in which panel, so everything hard was
keeping two owners consistent. Of six real bugs at that seam, five were
ownership bugs and one a plugin-API regression; none was dockview doing the
wrong thing. Replacing it was declined four times on an unchecked estimate of
8–9k lines, which measured all of `dockview-core` rather than the subset a
workspace needs.

## Decision

**The layout is one MST tree, React renders it, and a gesture is an action.**
The shipped replacement is about 1,940 source lines against the 1,178-line seam
it deleted: about four times cheaper than the estimate and 60% more code, in
exchange for the dependency and its stylesheet going.

- **The grid engine is flexbox.** Sizes are `flex-grow`, so proportional
  relayout is the browser's job.
- **The drag geometry is one pure function** over a rect (`dropZoneAt`).
- **Normalisation replaces reconciliation.** `tree.ts` is pure functions over
  plain snapshots, checked by a 2000-step randomised operation sequence that
  asserts canonical form and no duplicated or stranded view after each step.

With one owner there is no layout echo (`layoutsEqual`), no suppression flag a
restructure could forget (`withSuppressedPanelRemoval`), and `size` works at any
depth.

## Rejected

- **Vendoring dockview.** One value import against 13,844 lines of `.d.ts`,
  none of the seam's bugs in its code, and a fast upstream absorbed over four
  majors for one commit.
- **An importer for `dockviewLayout` sessions.** MST ignores properties a model
  no longer declares, so an old session loses its arrangement and keeps its
  views. Accepted by the maintainer.

## Consequences

- Ids must not come from a module-level counter: it restarts at zero on a page
  load while the restored snapshot still holds `panel-1`. The test for it
  restarts the module graph.
- `@jbrowse/react-app2/styles.css` stays exported and empty, so no embedder's
  import broke.
- Two divergences from dockview are deliberate: a corner resolves to the
  proportionally deeper edge, and closing a tab falls to its left neighbour.
- The lesson is about the estimate: where a decision rests on a cost nobody has
  measured, measure it.
