---
status: Accepted
summary: "An MST node React may still be rendering is detached, never destroyed in place. Destroying it is what turned a plugin install into a white page, and no deferral is provably long enough"
---

# ADR-069: detach, do not destroy, a tree React may still hold

## Status

Accepted (2026-08-13).

## Context

A plugin install rebuilds jbrowse-web in place, and the old tree was destroyed in
a React effect cleanup. React is not finished with the outgoing props there: its
dev-mode render logging diffs previous props and recurses into the rootModel.
Reading a destroyed MST node warns, and reading a child never materialized threw
through an error boundary and took the page down (#5616, #5618). MST has since
dropped that throw; the rule stands, because `getContainingView` still throws,
and because replacing an MST property destroys the old subtree **inside the
action**, so every observer's final run reads a node that died mid-action.

## Decision

**A tree React may still be rendering is detached, then destroyed on a later
task** (`scheduleDetachedDestroy`).

- `disposePluginManager` and desktop's `destroyPluginManager` call
  `rootModel.detach()`, which runs what reaches outside the tree through
  `addDetachDisposer`, and then destroy it. `setSession`, `removeView` and
  `replaceView` do the same.
- **The destroy is not optional.** `beforeDestroy` is a plugin-facing contract
  (jbrowse-plugin-apollo closes its websocket and aborts its fetches there), and
  core releases `rpcSessionId` claims and every `addDisposer` in it.
- **A view that reaches outside its own tree does that work in `beforeDetach`**,
  while it is still attached.
- **A whole-session `applySnapshot` is a door too.** Undo destroys what the
  target snapshot lacks, so `TimeTraveller` first asks its target to take those
  views out (`takeOutViewsMissingFrom`, duck-typed), inside the
  `skipNextUndoState` bracket.
- **The rule stops at the view.** Tracks and displays are destroyed in place.
- **A display in a detached view sees the settings undo put back**, and its
  autoruns run once more before the destroy, so what a display writes or asks by
  itself checks `isInSession` first (`amendStep` does). Without that, undoing the
  opening of a view on a Marks display wrote its plot back as a new step, and
  Redo was gone; on a multi-row display it opened a dialog over a dead model.
- **A React subtree over a display is keyed on `display.id`.**
- **`takeOut` empties every widget reference into the detached view**, by
  containment (`isWithin`) rather than view id, and over every widget rather
  than the active ones. Such a reference throws where destroy-in-place resolved
  to undefined. Hiding the widget leaves its autoruns running; deleting it
  destroys it under React.

## Rejected

- **Defer the destroy.** No delay is provably long enough: a microtask takes the
  dead reads from 16 to 4. `setSession`'s timer waits for its action's
  `endBatch`, a bounded flush; 250 ms instead of 0 changed nothing.
- **Never destroy anything.** It zeroes the warning count and leaks the plugin
  contract; Apollo reported its websockets. Only the `SessionLoader` node, a
  boot record with no hooks, is left undestroyed.
- **`scheduleDetachedDestroy` for an embedded `destroyViewState`.** The engine
  is the root, and hosts rely on it being dead when `destroy()` returns. It took
  the reads from 5 to 4.
- **A longer deferral, for quiet.** 48 dead reads at 0 ms and 49 at 5 s.
- **Detach a track or a display too.** A detached node is a live root, and a
  display reads through `getContainingView`, which throws when the walk finds no
  view. It turns the warning into the throw this rule prevents. Built in December
  2026 for undo and redo alone, it quieted a track's opening and a display switch,
  up to 9 warnings each, and cost more: a display outlived the config undo took
  back, so undoing an added track threw 9 to 15 uncaught errors, a multi-row
  display opened its dialog on a dead model, and a widget pointing into the track
  came back in front of the one the user had open.
- **`untracked` around `cachedParent`'s `isAlive`**, so that a dying track stales
  nothing. It leaves up to 8 warnings for a display switch, whose settings change
  in the same action.
- **Guard the getters with `isAlive`.** A model defending itself against its own
  death is a band-aid, and the next getter along has the same exposure.
- **Cancel every fetch under a view on detach.** It moves teardown work back
  into the action. The cost it would save is a console line: for one task a
  display in a closed view is still the current fetch, since a detached node is
  alive.

## Consequences

- While components are mounted over a tree nothing reads a dead node. The
  console is not silent: a session switch logs about 14 reads and a plugin reload
  about 48, of scalars and references on a detached tree. **The count is not the
  measure of this rule**; zero is also what never destroying gives.
- **`isSessionModel` and the other `isX` predicates cannot stand in for
  `isAlive`.** They are chains of `in` tests, which answer true for a destroyed
  node, and `getParent` on a dead node throws before they run.
- `enableReactRenderLogging.ts` is what makes this observable under jest. The
  suites are `rootModelTeardown`, `pluginLifecycleHooks`,
  `sessionSwitchTeardown`, `viewTeardown`, `undoTeardown` and
  `destroyPluginManager`, with `plugin-reload.ts` in a browser.
