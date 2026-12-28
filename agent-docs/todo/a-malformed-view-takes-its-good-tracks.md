---
name: a-malformed-view-takes-its-good-tracks
description: "One refused value in a saved session removes its whole view, good tracks included, and Web's autosave then writes the reduced session over the stored one. No release has this yet. Drop the refused track first, and the view only if it is still refused."
metadata:
  area: sessions
  category: ready
  order: 1
  first_move: "in `dropMalformedViews`, retry a refused view without its refused tracks before removing it, with a test of two linear views whose first holds a good track and one with `minimized: 'yes'`"
---

# A malformed view takes its good tracks

`dropMalformedViews` (`packages/product-core/src/dropMalformedViews.ts`, from
`d182e8d823`, in no release yet) removes a whole view when any value in it is
refused.

- Two linear views, the first holding a good track and one with
  `"minimized": "yes"`: the first view goes, good track included.
- Nothing holds the removed view. `replaceSession` assigns the reduced snapshot
  under the same id, and the first tick of Web's autosave (`saveSessionSnapshot`)
  writes the state a session booted in, so the stored copy is replaced. This is
  from reading the code. Desktop was not checked.
- Either drop the refused track first and the view only if it is still refused,
  or hold the view as `heldForMissingPlugins` does. The first is simpler.

## Done when

The session above opens with both views and the good track, and names the track
it dropped.
