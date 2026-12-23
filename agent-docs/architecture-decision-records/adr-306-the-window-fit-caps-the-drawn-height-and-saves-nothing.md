---
status: Proposed
summary: "Tracks draw shorter to keep a scroll port's views in the window, through an unsaved `fitHeight` on each display that caps the height its slot asks for; a height set by hand is held, and `grow` lays out as if uncut"
---

# ADR-306: The window fit caps the drawn height and saves nothing

## Status

Proposed (2026-12-22).

## Context

`fitTracksToWindow` and `jb.fitToWindow` write fitted heights into the `height`
slots, once. The next track or a shorter window overflowed again, the heights
the tracks had were gone, and a second view of the same tracks moved with them.

## Decision

- **`useFitTracks` runs per scroll port**, so stacked views share one window and
  each workspace panel fits its own. The room is the port less all that is not a
  display, measured off the DOM: only it knows labels, headers and plugin views.
- **`fitHeight` caps the height and is volatile.** The slot keeps what was asked
  for, and the track draws at it when there is room.
- **`unfittedHeight` is what the split reads, and it must not move with
  `fitHeight`**, or each cut lowers the next. In `grow` the rows lay out uncut
  and scroll inside the cut height, while a reads track binds the bands it draws
  within it: left uncut, they ran off the track's foot, taking the coverage's
  zero line and every read. A display that sizes itself answers undefined and is
  left alone.
- **`setHeight` and `resizeHeight` hold the height** until the menu's fit
  releases it, so a drag stays under the pointer and a script gets the height it
  sets.
- **40 px is the floor**, `jb.fitToWindow`'s. Past it the page scrolls under the
  sticky headers.
- **The `fitTracksToWindow` preference is on by default.**

## Consequences

- A `height` in a config or session is the height a track draws at where there
  is room, no longer a promise.
- A deep pileup gives the most and scrolls inside its track.
- `jbrowse-capture --fullPage` turns the preference off, since the image grows.

## Rejected

| Alternative | Why not |
| --- | --- |
| `hostHeight` as the channel | Variant and LD displays read it as sitting in a circular view's ring |
| Rewriting the slots on every change | Loses the heights asked for, and a fit would land in saved sessions |
| Squeezing held tracks last | A lone track could not be dragged past the window |
