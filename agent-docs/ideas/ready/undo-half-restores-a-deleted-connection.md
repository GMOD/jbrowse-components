---
name: undo-half-restores-a-deleted-connection
description: Ctrl+Z after deleting a connection held in the config reopens its track with no hub behind it, on Desktop and for web admins, because the delete records no history step; about 25 lines with the step track and genome deletion use.
---

# Undo half restores a deleted connection

The undo snapshot covers the session, not the config. `deleteTrackConfsWithUndo`
(`SessionTracks.ts`) and `removeAssembly` (`AssembliesMixin.ts`) record a
`HistoryStep` for that reason; `deleteConnection` (`Connections.ts`) does not.

Run on the web admin model: undo reopens the hub's track with no hub behind it,
and the track selector lists only the config's own tracks. A non-admin's session
connections come back whole.

**Fix**: `recordStep` in `deleteConnection`, only when the entry lives in
`jbrowse`, putting the snapshot back at its old index. `AddConnectionWidget`
calls `deleteConnection` to clean up a failed first connect, which must not
become a step. A restored connection comes back collapsed, as ADR-280 accepts.
