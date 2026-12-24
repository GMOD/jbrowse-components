---
name: undo-half-restores-a-deleted-connection-or-genome
description: Ctrl+Z after deleting a connection or genome held in the config restores part of it or undoes the step before, on Desktop and for web admins, because neither delete records a history step; about 40 lines with the step track deletion uses.
---

# Undo half restores a deleted connection or genome

The undo snapshot covers the session, not the config. `deleteTrackConfsWithUndo`
(`SessionTracks.ts`) records a `HistoryStep` for that reason; `deleteConnection`
(`Connections.ts`) and `removeAssembly` (`AssembliesMixin.ts`) do not.

Run on the web admin model:

- **Connection**: undo reopens the hub's track with no hub behind it, and the
  track selector lists only the config's own tracks.
- **Genome**: the genome stays deleted and the step before it is undone instead,
  so a track opened earlier closes.

A non-admin's session connections and session genomes come back whole.

**Fix**: `recordStep` in both actions, only when the entry lives in `jbrowse`,
putting the snapshot back at its old index as `addTrackConf` can.
`AddConnectionWidget` calls `deleteConnection` to clean up a failed first
connect, which must not become a step. A restored connection comes back
collapsed, as ADR-280 accepts.
