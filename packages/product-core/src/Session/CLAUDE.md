# Session mixins

- **Merge or list a stored track-config delta through
  `displayForms(pluginManager)`**, which puts each delta display in canonical
  spelling. Without it a bare `mark: "line"` replaces the base's whole `mark`,
  and a retired spelling loses to the base's current one.
- **Hold a trackId in a config editor, never a working copy**
  (`getEditableTrackConfigById`); a held node goes stale on undo and saves the
  undone value back.
- **A track config lands in `jbrowse.tracks`, `sessionTracks` or
  `trackConfigDeltas`** (a diff against its base, ADR-158). `addToSession`
  returns an existing entry unchanged. `publishTrackConf` falls back to it for a
  non-admin, and for an admin whose config names an assembly the catalog lacks.
  The embedded products' `jbrowse` has no `updateTrackConf`, so editing a track
  with no base throws there.
- `isTrackOverride` counts changed slots through `flattenTrackConfigDelta`, not
  keys in `trackConfigDeltas`.
