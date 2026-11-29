---
name: a-lookup-step-joins-another-source-onto-the-rows
description: protein3d 2.0 ships a plugin-owned `lookup` transform step in the host's step shape, joining a track's features or session values onto each row. The mark display has no such step; reserve the name and shape so a host `lookup` is the plugin's.
---

# A `lookup` step joins another source onto the rows

jbrowse-plugin-protein3d 2.0 colors a structure through `encoding.color`, and
its residues are the rows. The columns it colors by come from a `lookup` step
it owns, written in the host's step shape (`type`, then the step's own members,
`ops` as an `aggregate` writes them). The mark display has no `lookup`, so a
JBrowse display does not read those steps today. This note reserves the name and
the shape, so that when the host builds one it is the plugin's step and the
config a user wrote for one reads in the other.

## The shape

A genome track under each row, reduced:

```json
{
  "type": "lookup",
  "from": {
    "trackId": "clinvar",
    "filter": [{ "field": "FILTER", "equal": "PASS" }]
  },
  "ops": [
    { "op": "max", "field": "INFO.AF", "as": "af" },
    { "op": "count", "as": "variants" }
  ]
}
```

Session values, one column from a map keyed by the row's position, or several
from rows:

```json
{ "type": "lookup", "from": { "values": { "248": -2.1 } }, "as": "dms", "default": 0 }
{
  "type": "lookup",
  "from": { "values": [{ "position": 248, "dms": -2.1 }], "key": "position" },
  "fields": ["dms", "abundance"],
  "default": 0
}
```

- `ops` is `aggregate`'s shape, but protein3d requires `as` on every op (as
  Vega-Lite's aggregate transform does), so no default column name is read.
- The map form's `as` names its one column, `value` when unset, as a
  `formula` names its output.
- `from.filter` is the field-predicate list `filter` already takes.
- A row with nothing joined has no value, or `default` where the step gives one.

## How it differs from Vega-Lite's `lookup`

Vega-Lite's `lookup` matches a key in the primary data against a key in a
secondary table and copies `from.fields` over, `as` naming a single copied
value, `default` filling a miss. This step keeps `default` and `as` as they are
there and differs in two places.

- **A track is joined by interval and reduced.** A row meets every feature of
  the track that overlaps it, so there is no key to match and several features
  can land on one row. `ops` aggregates them, which is why it sits where it
  does in `aggregate`: at step level. Vega-Lite's join is one-to-one and has no
  aggregate.
- **`fields` is at step level, beside `ops`, not inside `from`.** `from` names
  the source and what to keep of it (`trackId`, `filter`, `values`, `key`); the
  step names the columns it adds, as `aggregate` names its `ops`. One reading
  of a step then answers what it writes, which is what `stepOutputs.ts` asks of
  every type, and the track and values forms differ only in `from`.

## What it costs the host

- A cross-track fetch: the step's rows are the display's own, and the track's
  features come from another adapter over the same region, a request the
  worker's steps do not make today.
- A `STEP_OUTPUTS` entry: `writes` is `ops`' names for a track and `fields` (or
  `as`) for values; it keeps the rows (`replacesRows: false`).
- The key of a values join is a row field. protein3d fixes it to `position`, its
  residue's one coordinate; on the mark display it is a field of the feature,
  which is the call.

## The call

Whether the mark display wants a join at all, and which source forms (a track,
values, both). Each is additive and lands after 5.0.0. Until the call, the
plugin's step is its own, and a host release that adds one follows this shape or
says why it does not.

Related: [every-color-object-takes-breaks-and-a-missing-label](every-color-object-takes-breaks-and-a-missing-label.md)
(the plugin's other host-bound ask, `legend.missingLabel` and `legend.values`
in `ColorLegendSlots`); a numeric `FieldPreset.domain` is not proposed in any
note.
