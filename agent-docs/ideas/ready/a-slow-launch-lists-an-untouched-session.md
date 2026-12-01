---
name: a-slow-launch-lists-an-untouched-session
description: Web autosave counts any snapshot change after the first 400ms tick as an edit, so a late-landing launch (a loc= link on a remote genome, a hub) lists an untouched session in Recent sessions; a views-settled gate was backed out.
---

# A slow launch lists an untouched session

**Ruling**: a write is not an edit when the only views whose snapshot changed are
ones whose `launch` was cleared in it. The one exception counted unedited: a user
edit to the same view inside that write.

`saveSessionSnapshot` (`rootModel/persistence.ts`) treats any change after the
first 400 ms autosave tick as an edit, so a `loc=` launch on a slow assembly, or a
hub or spec load, puts an untouched session in Recent sessions. The browser test
passes because volvox loads inside the window.

A false "edited" is clutter; a false "unedited" deletes work after a day. A gate
on "every view settled" was backed out: a view in a workspace tab never opened is
never measured, stays "loading" for the page's life, and no edit anywhere counts;
`pendingLaunch` has the same hole, and a session with no views reads as settled.
