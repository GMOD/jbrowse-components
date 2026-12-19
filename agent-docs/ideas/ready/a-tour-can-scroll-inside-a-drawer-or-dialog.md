---
name: a-tour-can-scroll-inside-a-drawer-or-dialog
description: A video tour has no scroll step, so a tour whose subject is a drawer, a dialog or a scrollable field inside one cannot scroll it; a `scrollWithin` step naming a selector covers all three.
---

# A tour can scroll inside a drawer or dialog

A tour films one view at a time, so the page-level `scrollTo` step, which
scrolled the views' container down a launched stack, was removed with its
`scrollPage` helper. On a tour whose subject is a drawer or a dialog the only
lever today is a taller viewport, up to the 1080px cap.

One level in, a scrollable field inside a dialog moves only by clicking into it
and pressing PageDown, which works because a textarea has a real caret.
`config/settings_to_json`
([videos/config.ts](../../../website/scripts/videos/config.ts)) met this and
chose not to scroll its JSON panel at all, so no current tour is blocked; the
next tour whose subject is a drawer is.

## The change

A `scrollWithin` step taking a selector and a target (`number | 'bottom'`),
scrolling that element with an eased motion in
[video-overlay.ts](../../../website/scripts/video-overlay.ts), as the removed
`scrollPage` did (its ease-in-out is in git history).
