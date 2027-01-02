---
name: tours
description: How does the in-app guided tour (`&tour=`) work, where do its routes come from, and what drops one without an error? Read before changing the player, adding a step type, or when a video has no Try it live link.
audience: internal
kind: spec
---

# In-app tours

A tour walks a reader through the running app: it rings a control, says what to
do there, and moves on when the reader has done it. jbrowse-web plays one from
the `&tour=` URL param, whose JSON format is in
[urlparams.md](../../website/docs/urlparams.md) §"&tour=".

"Tour" also means the filmed clip in much of `website/scripts/`. The two share a
source: an in-app tour is generated from a video spec, or from a spec in
[tour-specs.ts](../../website/scripts/tour-specs.ts) for a route with no clip.
Filming is covered in
[videos/CLAUDE.md](../../website/scripts/videos/CLAUDE.md).

## From video spec to app

1. `tourOf` ([video-tour.ts](../../website/scripts/video-tour.ts)) keeps the
   steps of a video spec that act on the app and drops the waits and holds. A
   dropped step's `say` moves to the next kept step that has none of its own, or
   to `done` at the end.
2. [gen-live-links.ts](../../website/scripts/gen-live-links.ts) writes the
   result to `videoTours` in `liveLinks.generated.ts`.
3. [remark-video.ts](../../website/src/lib/remark-video.ts) adds the **Try it
   live** link under the video: the session it starts in, plus `&tour=`. A tour
   with no clip is embedded as `<Tour name="..." caption="..." />`, which
   renders that link and the steps dialog alone.
4. [JBrowse.tsx](../../products/jbrowse-web/src/components/JBrowse.tsx) reads the
   param once and removes it from the address bar, so a reload ends the tour.
5. [TourPlayer.tsx](../../products/jbrowse-web/src/tour/TourPlayer.tsx) draws the
   rings and the card, and [spots.ts](../../products/jbrowse-web/src/tour/spots.ts)
   finds each target on screen. Loci and track anchors go through the same
   resolver as figure callouts.

## What counts as taking a step

The player listens on `document` in the capture phase and never acts for the
reader.

| Step | Moves on when |
| --- | --- |
| `click`, `rightclick` | the button went down inside the ring |
| `hover` | the pointer moves inside the ring |
| `type` | the field's whole text equals `value`, ignoring case and outer spaces |
| `press` | that key goes down |
| `drag` | the button comes up, having gone down level with the start marker |

- A click on the next step's target completes both steps, for a reader who got
  there another way.
- A `drag` checks only the height it started at, not where it began along the
  strip or where it ended.

## What fails without an error

- **The app ignores a tour it cannot fully parse.** One unknown step type drops
  the whole tour, and the session opens without it.
- **No tour plays in admin mode**, so one beside `&adminKey=` is dropped.
- **The tour hides while a login dialog is open** (`data-login-destination`), so
  no link's text covers where the login goes.
- **A target that is not on screen gets no ring.** The card stays up, and the
  reader can press Skip.
- **A video whose route the app cannot play gets no tour link.** This happens
  when a step anchors on something the player cannot ring (a feature, a row, a
  chord, a graph node), or when the spec's `url` is not this site's own build
  (does not start with `?`). To check, look for the video's name in `videoTours`.
- **A video step type that `project` does not name is treated as camera work**,
  so the tour is generated with that step missing.
- **`anchorOf` drops an anchor key it does not name**, so the target resolves
  without it.

## Adding a step type or an anchor key

- **Step type**: `TourStep` and `stepOf` in
  [tour.ts](../../products/jbrowse-web/src/tour/tour.ts), `stepSpots` and
  `instructionFor` in `spots.ts`, a listener in `TourPlayer.tsx`, `project` in
  `video-tour.ts`, and `act` in
  [rehearse-tours.ts](../../website/scripts/rehearse-tours.ts).
- **Anchor key**: `TourAnchor` and `anchorOf` in `tour.ts`, then `ANCHOR_KEYS`
  and `tourAnchor` in `video-tour.ts`.

Update `urlparams.md` in the same change.

## Testing

`products/jbrowse-web/src/tour/TourPlayer.test.tsx` covers the player and
`website/scripts/videoTour.test.ts` the generator. The rehearsal walks the real tours in a browser
against the local jbrowse-web build, acting where the ring is; from `website/`:

```sh
pnpm rehearse-tours --filter ui/ --shots /tmp/tours
```

CI runs all of them in the `tour_rehearsal` job and fails on a tour that stalls,
unless that tour fetched from a server we do not run. A renamed menu item is the
usual cause: fix the video spec, then run `pnpm gen:live-links`.
