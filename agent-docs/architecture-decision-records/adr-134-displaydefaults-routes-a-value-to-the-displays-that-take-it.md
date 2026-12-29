---
status: Accepted
summary: "A track's `displayDefaults` sends each key only to the displays whose same-named slot takes the value (`slotValueRefusal`); a value no display takes fails the track's load with each display's reason."
---

# ADR-134: displayDefaults routes a value to the displays that take it

## Status

Accepted (2026-09-18). Makes the core fix
[ADR-120](adr-120-one-json-schema-for-config-and-session-spec.md) named. Amended
by ADR-257, and on 2026-12-29 by the lenient second pass below.

## Context

`collectDisplayOverrides` sent a `displayDefaults` key to every display of the
track declaring a slot by that name. Three of a FeatureTrack's five displays
declare `color` in different shapes: `LinearBasicDisplay`'s FeatureColor
object, `LinearManhattanDisplay`'s ManhattanColor object with a scale, and the
arc and multi-row displays' plain color. `color: { scale: 'ld' }` reached the
feature display, whose object has no `scale`, and `color: { field }` reached
the arc display's plain slot; either failed the track's load. ADR-120 had
found the same collision on `displayMode`, where the arc display's vocabulary
is `arcs | semicircles`. ADR-131 removed the `facet` collision by converging
the shapes, which the color objects cannot do: `ld` means nothing on a gene
track.

## Decision

**A key goes to the displays whose slot takes its value.**
`slotValueRefusal(schema, key, value)` (`@jbrowse/core/configuration`) runs
the display schema's own lift over `{ [key]: value }`, then checks a slot's
type or creates the sub-schema, and answers the reason or nothing.
`collectDisplayOverrides` routes a value to every display answering nothing.

**A value no declaring display takes fails the load**, naming the key and
each display's reason, where it used to fail on the first display's create.
A key no display declares still only warns.

**A value every display refuses is asked again as a config load asks**
(`slotValueRefusal`'s `loading`), so a misspelt member inside a channel,
`color: { field: 'type', scheem: 'tableau' }`, is named on the console and the
rest draws, as it does in a `displays` entry (ADR-221). The strict pass runs
first because its refusals are what route a value: asked leniently from the
start, `color: { field }` would reach displays that map no field. A value of the
wrong shape is refused by both and still fails the load.

**The validator agrees.** `displayDefaults` in the generated JSON schema is a
closed object whose each key is an `anyOf` of `$defs/<Display>Slots/properties/<key>`
over the displays declaring it, where it was the `allOf` of their slot tables.

A key merges only into the display entries the track has, so a setting never
adds a display, and a retired lift that throws refuses the value. A namespace
splits by member at any depth, so `rows.axis.grid` reaches the displays whose
row axis has a grid and `rows.axis.tree` every one with a tree; a member no
display declares is reported by its whole path, and a channel (`writes:
'whole'`) inside a namespace is taken or refused whole.

## Consequences

- `color: 'red'` still reaches every display with a color; `color: { field }`
  reaches the feature and Manhattan displays; `color: { scale: 'ld' }` the
  Manhattan display alone. `TrackConfigShorthand.test.ts` pins the two
  objects and the refusal on a FeatureTrack.
- `displayMode: 'compact'` on a FeatureTrack reached the feature display and
  skipped the arc display, whose `displayMode` was `arcs | semicircles`. The
  feature display's preset is `compactness` and `collapsed` since 2026-12-14.
- A value is checked once per declaring display at load. Only tracks writing
  `displayDefaults` pay it.

- A key whose every taker is a display the track's adapter cannot feed warns
  and writes nothing. Before the amendment it created that display's entry,
  and the display switcher offered a graph track on an rGFA adapter the lanes
  display its adapter cannot feed.

## Rejected alternatives

- **One color vocabulary across the four color objects**, so every display
  takes every value. `ld` is a GWAS scale and the ribbon schemes are synteny
  schemes; a shared vocabulary gives FeatureColor scales it cannot paint, and
  the arc display's plain `color` would still refuse an object. MarkColor and
  MarkGlyph do share the rules
  ([ADR-133](adr-133-a-channel-objects-slots-are-each-valid-alone.md)).
  Superseded by
  [ADR-135](adr-135-the-color-objects-share-one-shape-and-a-preset-is-a-field.md):
  `ld` and the ribbon schemes are fields, the four objects share one shape
  and one `scale` vocabulary, and each display declares the members it paints.
- **Routing only to slots built from shared definitions** (display-kit's
  color object, the base `height`), so a plugin display's own `color` never
  receives a shorthand value. Every key only one display declares (`mark`,
  `scales`, `labels`, `origin`) would need marking, against a plugin risk no
  live case shows: a value a display's schema refuses is already skipped.
- **A warning when a key reaches some displays and not others.** A display
  skips a key because it has no such setting (`height` never reaches a
  chord), which is normal config; ggplot drops an inherited aesthetic a geom
  does not use the same way. The router does warn where the display the track
  opens on has the setting and refuses the value, and one behind it takes it,
  since nothing on screen changes.
