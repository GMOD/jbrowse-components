---
status: Accepted
summary: "A config node's props are a mapped type over the schema's own definition, replacing MST's `Record<string, any>` rather than intersecting with it, so an undeclared member is a compile error"
---

# ADR-145: A config node's props come off the schema definition

## Status

Accepted (2026-09).

## Context

MST gets a `Record<string, any>` for a config node's props, since the slot table
is data, so `node.colorr` is `any`.
[ADR-052](adr-052-slot-name-safety-is-a-write-guard.md)'s checks cover a quoted
slot name and not a direct member read. `HtsgetBamAdapter` read `htsgetBase` off
a node typed as another adapter's config.

## Decision

**`ConfigurationSchemaType['Type']` names the props it derives, and nothing from
MST's own.** Replacing rather than intersecting is what makes an undeclared
member an error, and what types a nested read (`node.scales.y.domainMin`). Four
mechanisms, each of which fails quietly:

- **The brand is a type alias** carrying `this`. An interface constituent blocks
  the implicit index signature, and the brand is the only route from a node to
  its schema: substituting a fixed schema gives 72 errors in 15 files.
- **`MergeConfigDef` is a flat mapped type**, kept for clarity.
- **`NormalizeSlotDef` keeps `type`, `model` and a widened default.** Literal
  defaults made two schemas differing only there mutually unassignable.
- **The identifier folds into the definition**; as a type parameter it reads as
  invariant.

An adapter's class is checked against the schema it registers with
(`AdapterClassFor`). Whole-project typecheck stays at 0 errors, and emitted
`.d.ts` shrinks 1.8%.

## Rejected

- **Intersecting with MST's props.** Reads narrow, typos compile, and `.d.ts`
  grows 2.7%.
- **Typing `create()` off the definition.** Refusing an unknown key means
  refusing keys that work (shorthands, legacy keys a migration rewrites): 47
  test-tree errors, none a real typo. It would cover 21 non-test call sites, and
  `jbrowse validate` refuses the same typo in a config.json.
- **Walking the base chain for the identifier.** 111 excessively-deep errors.
- **`any` in the adapter registry's constructor.** The pairing goes unchecked.
- **Narrowing `AbstractTrackModel.configuration` all the way.** A pinned shared
  base unchecks each consumer's own slots.

## Consequences

- **Run `scripts/audit-config-read-types.ts` after touching the node type.** A
  degraded brand can typecheck clean.
- Nothing at the type level walks the base chain.
- `AbstractTrackModel.configuration` is optimistic for `ReferenceSequenceTrack`,
  whose schema is a subset.
