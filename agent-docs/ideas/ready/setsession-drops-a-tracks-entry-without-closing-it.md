---
name: setsession-drops-a-tracks-entry-without-closing-it
description: jb.setSession closes a view dropped from views[] but leaves a track dropped from a view's tracks[] open, while the agent guide says any dropped entry is closed.
---

# `jb.setSession` drops a track entry without closing the track

**Ruling**: a track entry dropped from a view's `tracks[]` closes the track.
`agents_live_model.md` promises "one dropped is closed", which holds for `views[]`
(`takeOutViewsMissingFrom`) and not for `tracks[]`: the session keeps the track
and raises nothing. `view.hideTrack` works. The cost is a patch rule in the view
launcher; measure with the `edit-session-document` eval before and after.
