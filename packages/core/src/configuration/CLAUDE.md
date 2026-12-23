# Configuration

- **Read a setting with `getConf`/`readConfObject`**; a typed prop is the stored
  value, before `jexl:` evaluation and the default. Read a track's assemblies
  with `getTrackAssemblyNames`: `ReferenceSequenceTrack` has no `assemblyNames`
  slot.
- **A `null` write resets a slot to its default**, because JSON cannot spell
  `undefined`.
- **A write that drops one setting because another changed goes back to
  `baseDisplayConfig`**, never to `undefined`, which saves a reset of the
  author's value.
- **Send a worker `fullConfSnapshot`, not `getSnapshot`** — a worker has no
  schema to refill omitted defaults.
- **Write a settings bag (session spec, share link, agent call) through
  `applyConfSettings`**, which writes namespaces member by member and reports
  undeclared keys.
- **Lift both sides' shorthands and retired spellings before combining two raw
  bags** — `canonicalSpelling`, or member by member as `mergeConfSettings` does.
  Merged raw, a bare `mark: "line"` replaces the whole `mark` object instead of
  its `type`. Add a new merge path to
  `products/jbrowse-web/src/schemaTests/ShorthandMerges.test.ts`.
- **Wrap a new write path's `create` in `refusingUndeclaredKeys`**, or a typo
  becomes a console line.
- **Type a config snapshot as `ConfigurationSnapshot<SCHEMA>`**, which checks an
  object literal; `SnapshotIn` of a config schema checks nothing.
- **Read off the live node, never a snapshot.** A snapshot omits every slot at
  its default; snapshots are for re-creating and diffing.
- **Forward a callback slot raw** (`self.conf.rows.field`), so the worker binds
  the feature: `readConfObject` evaluates it with no feature (ADR-066).
- **Whoever declares a `frozen` slot validates it at load**, by the rules of
  whatever finally reads it.
- **A subclass adding config slots redeclares
  `configuration: ConfigurationReference(configSchema)`**, or `getConf` types
  against the base schema.
- **A slot kit spread into other schemas stays an object**; a function spreads
  as `{}` with no error. A whole-schema factory changes the generated docs,
  which read a literal `ConfigurationSchema(`. Redeclare only `{ defaultValue }`
  to change a shared slot on one display.
- A slot whose type changed needs converting, not just lifting. A value that
  swings with zoom is `zoomFetchArgs()`, never `rpcProps()`.
