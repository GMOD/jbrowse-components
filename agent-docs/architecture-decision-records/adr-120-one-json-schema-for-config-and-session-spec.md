---
status: Accepted
summary: "The manifest generator also emits one JSON Schema for `config.json` and the session spec, published at jbrowse.org and bundled in the CLI. `jbrowse validate` runs ajv against it first and keeps only the cross-reference checks a schema cannot express"
---

# ADR-120: One JSON Schema for config.json and the session spec

## Status

Accepted (2026-09-10).

## Context

`configManifest.generated.ts` was a schema in everything but format, read out of
the live `ConfigurationSchema` objects, and `jbrowse validate` walked a config
against it in hand-written checks that restated the schema. An editor could use
none of it. The manifest stores MST type names as strings, so a JSON Schema is a
second walk of the same objects.

## Decision

- **One generator, four outputs** (`scripts/generateConfigManifest.ts`): the
  manifest, the skill's type index, and the schema for the CLI and for editors.
- **The shape.** Every type gets an open `<Name>Slots` and a closed `<Name>`
  (`unevaluatedProperties: false`). A group is dispatched by `if`/`then`, so a
  plugin's type passes unchecked. A slot is its value or `jexl:`; a `frozen` slot
  is open unless it declares `holds: 'adapter'`. A lift is probed, not listed, and
  a legacy key is a `deprecated` property.
- **A versioned URL**, `schema/v<major>/config.json`. A stable release freezes
  slot paths and enum members into `scripts/configSlotPaths.v<major>.txt`, so
  within a major a slot leaves only through `retired`
  (`check-config-slot-paths.ts`). Of the session half it freezes what an author
  writes by hand; view and display state changed 96 times in four weeks. At a
  major bump the old file stays committed, since the deploy deletes what `dist/`
  does not carry.
- **`jbrowse validate` runs ajv first** and keeps what a schema cannot say:
  cross-references, and the warnings.
- **The checks are `@jbrowse/config-validator`**, which the CLI and the add-track
  form's pasted JSON share. The form loads it on Submit, and
  `plugins/data-management/src/index.eager.test.ts` holds it out of startup.

## Consequences

- The schema is 501 KB (37 KB gzip) and takes a quiet `jbrowse validate` from
  50 ms to 430 ms.
- Launch keys are typed by name, not from each launcher's interface.
- `validateSchema: false` makes the schema's own well-formedness a test's job.

## Rejected alternatives

- **A transform of the manifest.** MST type names would be parsed back, and
  descriptions are not in it.
- **`oneOf` with a `type` const.** Every branch's errors, and a plugin's type
  fails them all. ajv's `discriminator` is not draft 2020-12.
- **`additionalProperties: false` with slots restated.** 1.25 MB.
- **ajv standalone code.** 4.1 MB of JS to save about 200 ms.
- **`@cfworker/json-schema`.** ajv is in the tree, and its `verbose` errors carry
  what the messages need.
- **A bare string for every `fileLocation` slot.** About six slots would gain,
  against widening 85.
- **The checks in `@jbrowse/add-track-core`.** No new package to publish, but it
  carries no dependencies on purpose and core depends on it.
- **Dropping the manifest.** `add-track` and the warnings read tables no schema
  states.
