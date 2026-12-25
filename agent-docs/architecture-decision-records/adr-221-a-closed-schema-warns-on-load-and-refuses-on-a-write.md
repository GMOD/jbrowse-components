---
status: Accepted
summary: "`closed` is a boolean: a config load names an undeclared key on the console once and drops it, while a write refuses it at any depth (`refusingUndeclaredKeys`); displays, tracks, and in-tree adapters, connections and internet accounts are closed. Supersedes ADR-217's `'warn'` value"
---

# ADR-221: A closed schema warns on load and refuses on a write

## Status

Accepted (2026-10-07). Supersedes parts of ADR-217 and ADR-133. Amended by
[ADR-257](adr-257-the-row-axis-owns-its-settings.md).

## Context

ADR-217 left three answers to one question. A channel object refused an
undeclared key on every door, a display named it and drew, and a track or an
adapter dropped it in silence. Three reviews of that state found:

- **The version argument ADR-217 made for displays holds for the objects under
  them.** A member a 5.x minor adds to `color`, `rows`, `facet` or `scales.y`
  threw on a 5.0 app and cost the whole track. ADR-151 had already added
  `scheme` and `range` to the color objects.
- **The refusal does its work on a write.** The Edit plot dialog parses a draft
  by creating the display's schema, the `displayDefaults` router picks a
  display by whether its sub-schema takes the value, and a settings bag checks
  a namespace whole before any member lands. Each leans on the throw, so
  `'warn'` on the channel objects would have turned a typo in an edit into a
  console line and a write of nothing.
- **Adapters stayed open for a reason that was not the stated one.** The first
  closed-schema build blamed the pluggable union's snapshot processor. The adapter `uri` shorthand
  already ran in each adapter's own `preProcessSnapshot`; `fillLocations` put
  the shorthand's keys back on the snapshot, so a closed adapter met `uri`.
  With every track schema closed and adapters open, the loose track form,
  shorthand adapters and `displayDefaults` all loaded.

## Decision

- **`closed` is a boolean, and the door decides.** `create` on a load names the
  undeclared key on the console, once per schema and key set, and loads without
  it. A write runs inside `refusingUndeclaredKeys`, where every closed schema
  created under it throws: `setSubschema`, `liftPlot`, `slotValueRefusal`,
  a settings bag's namespace check and `preProcessConfigSnapshot`.
- **A bare value no shorthand lifts is refused on every door**, by an open
  schema as by a closed one, after the schema's own `preProcessSnapshot`, whose
  words for one name the fix. MST's own type check was off in a production
  build, where `scales: "linear"` loaded the defaults in silence.
- **The warning prints the snapshot's own identifier**, so a display's names
  its track through the default `displayId`. A channel object and an adapter
  have none.
- **A display is closed by construction**: an `explicitlyTyped` schema
  identified by `displayId`, unless it says `closed: false`. A standalone
  plugin display gets the console line without opting in.
- **Tracks and in-tree adapters declare `closed: true`**, tracks through the
  base track schema. `fillLocations` strips `uri`, `baseUri` and whichever keys
  its caller consumed. The config manifest generator fails on an in-tree
  adapter that is open or whose normalizer leaves a shorthand key behind.
- **The sub-schemas a track, an adapter and the root config hold are closed
  too** (2026-12-22): `index`, `textSearch`, `formatDetails`, `formatAbout`,
  `preferences`, `hierarchical` and `rpc`. Open, a misspelt `index.location` loaded the
  placeholder path in silence. `ClosedSubSchemas.test.ts` walks every registered
  display, track and adapter.
- **An assembly and its `refNameAliases` and `cytobands` are closed**
  (2026-12-23). A misspelt `refNameAlias` loaded a genome whose tracks matched
  no sequence. No config in the repo, and none of eight releases sampled from
  v1.3 to v4.3, holds a key they do not declare, so nothing is `retired`.
- **The in-tree connections and internet accounts are closed** (2026-12-24).
  They stayed open for keys v4's `jbrowse text-index` wrote, which it writes
  only into text search adapters. Of 144 release tags, v4.3.0's schemas declare
  two keys these do not, `state` on the OAuth accounts and `validateWithHEAD` on
  the other two, both `retired`; the three account keys and a connection's
  `assemblyName` that only older ones declare load with a console line. The two
  base schemas stay open, so a plugin's connection or account does until it says
  `closed: true`.
- **An adapter naming no `type` is named on a load and refused on a write**
  (2026-12-22), in `canonicalizeAdapterSnapshot`. The adapter union takes one as
  its first member, so a track's `adapter: { uri: 'x.bed' }` read the file as a
  `CytobandAdapter`. It still loads as one: an untyped cytobands adapter works.
  A type no loaded plugin registers is named the same way, ahead of MST's list
  of every adapter schema.
- **A `MultiWiggleAdapter` subadapter hands its adapter the keys that adapter
  declares** (`declaredSnapshot`), so a row's `name`, `group` and `color` stay
  metadata on the entry.
- **The keys an older release wrote and no slot takes are `retired`**:
  `rpcDriverName` on a track and `resolutionMultiplier` on `HicAdapter`, which
  a diff of v4.3.0's documented slots against the manifest found, and
  `sequenceAdapter` on the BAM, CRAM and htsget adapters, which declared it
  and had `jbrowse add-track` fill it until v4.0.0. Those load without a
  console line, and `jbrowse validate` warns that the key is never read. On an
  adapter that never declared one, a `sequenceAdapter` is named like any other
  undeclared key, and the validator reports it as an error. A sweep of 39
  release tags' slot lists, CLI output, docs and test data then found about
  forty more such keys over sixteen schemas, each now `retired` on its schema,
  lifted where a current slot takes the value (`fitToHeight` to
  `squashToHeight`, a v4 coverage display's `minScore` to `scales.y.domainMin`)
  and dropped otherwise; `LegacyConfigKeysLoadSilently.test.ts` loads one
  config per schema and is the list. The v1-v4 base display's keys are one
  shared map, declared on the base and spread by the displays standing apart
  from it, which is why a retired name a schema still declares is left alone.

ADR-133's rule that a channel object refuses no combination of its slots stands,
with the one exception below.

The same two doors take two more checks. A schema's `misnamed` names the words a
reader reaches for in place of a member (`rowHeight` for `rows.step`), and the
load notice and the write refusal both add the pointer; it never applies a
value, so a key `retired` lifts cannot also be misnamed. A numeric slot's
`exclusiveMinimum` meets a value at or below it as a key: a load names it once
and takes the default, a write refuses it.

A schema's `refuses`, the converse of `requires` (`{ id, when, slots, message
}`), meets a member held under the values `when` names as a key too: a load
names it once and loads without it, a write refuses it, from a whole object, a
bag, `displayDefaults` routing or a member `setConf` on either side of the
condition, and the generated JSON Schema carries it as `if`/`then`. `rows.color`
declares the one: no `scale.domain` under `field: 'name'`, since a per-row pair
has a member of its own, `rows.colors`.

## Consequences

- A config written for a later minor draws on an earlier app at every level:
  track, adapter, display and channel object. `displayDefaults` is the
  exception below.
- A misspelt key in the config editor, a track's settings bag (a session spec's
  track entry, a share link, an agent call) or a plot draft is still an error
  naming the key and the slots the schema takes. A view's own entry in a
  session spec is a snapshot, so a stray key there is a console line.
- A `ConfigurationSchemaUnion` entry carrying another member's key warns on a
  load, where it threw.
- `jbrowse validate` words every closed schema one way, and its schema marks
  `x-closed: true`.
- A plugin adapter stays open until it opts in, since a hand-rolled `uri`
  spread would warn on its own documented shorthand, and so does a plugin's
  connection or internet account. Text-search adapters stay open too: v4's
  `jbrowse text-index` wrote `textSearchAdapterId` and `metaFilePath` into every
  indexed config.
- A `displayDefaults` value no display takes still fails the track's load
  (ADR-134).

## Rejected alternatives

- **`'warn'` on the channel objects.** It loses the parse error on every write
  door.
- **Every `explicitlyTyped` schema closed by rule.** Three hosted plugin
  adapters would warn on their own shorthand, and the rule takes in 98 schemas
  including the ones above that v4 wrote keys into.
- **Passing the door to `create`.** A nested schema's preprocessor receives the
  snapshot alone, so the write is a dynamic scope around a synchronous create.
- **A current-track context for the warning.** The track's preprocessor runs
  before its children's on a load and not at all on a write, where the context
  would be stale.
