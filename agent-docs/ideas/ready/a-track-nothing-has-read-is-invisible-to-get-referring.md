---
name: a-track-nothing-has-read-is-invisible-to-get-referring
description: The MST fork's `walk` skips children not yet instantiated, so `getReferring` misses a track entry nothing has read, and deleting the track leaves it failing on `Could not resolve trackId`. ReferenceManagement reads track ids off snapshots instead.
---

# A track nothing has read is invisible to getReferring

**Ruling**: fix it in ReferenceManagement, reading track ids off snapshots, so
nothing is instantiated to find a referrer. The MST fork's `walk` stays.

`getReferringMultiple` calls MST's `walk`, which skips a child with no
`storedValue` yet, so a view's track entry nothing has read is missed.
`deleteTrackConf` then deletes the config that entry points at, and the first
read throws `Could not resolve trackId`. Rendering instantiates entries, so the
exposure is a track in a view not yet rendered (deleted from another view's menu
or the API) and a session driven by code with no render.

Repro in jest: launch a track in an admin session, delete it, click the
snackbar's Undo; `session.getReferring(trackId)` is `[]` while
`view.tracks.length` is 1. `DeleteTrackUndo.test.ts` ("the snackbar's Undo is a
history step too") reads every entry to stand in for the render.

Declined: `walk` instantiating children, or ReferenceManagement reading each
property; both cost what lazy instantiation saves on a large session.
