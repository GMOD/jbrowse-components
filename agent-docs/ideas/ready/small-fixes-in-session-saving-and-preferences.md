---
name: small-fixes-in-session-saving-and-preferences
description: "Undo, save and share miss a track setting changed in the last 400 ms."
---

# Small fixes in session saving and preferences

## A setting changed within 400 ms is missed

Rename the session, set a display's height, and press undo at once: the rename
is reverted, the height stays, and redo is gone. Reproduced with a test for undo
and for the snapshot; that closing Desktop, switching web sessions or sharing
inside that window drops the edit is from reading. The saver in
`SessionTracks.ts` waits on a timer that `TimeTraveller` and
`getShareableSessionSnapshot` do not flush, and ADR-157 works around it per
action with `persistTrackConfigNow`. Add one session action that writes pending
edits and call it from undo, redo, `record`, both flush paths and the shareable
snapshot, keeping the calls that group writes into one undo step.

## Ruled out

- Undo emptying loaded hubs, and an edit landing on the wrong track when a hub
  and the config share a `trackId`, are recorded in ADR-280.
- Embedded `restoreSession` not detaching the old session first is deliberate
  and commented.
- `createConfigModel` and `JBrowseModelF` overlap but differ on purpose.
