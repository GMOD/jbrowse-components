---
name: a-lookup-step-joins-another-source-onto-the-rows
description: protein3d 2.0 ships a plugin-owned `lookup` transform step in the host's step shape, joining a track's features or session values onto each row. The mark display has no such step; reserve the name and shape so a host `lookup` is the plugin's.
---

# A `lookup` step joins another source onto the rows

protein3d 2.0 ships its own `lookup` transform in the host's step shape. The
mark display has none, so this reserves the name and shape.

```json
{ "type": "lookup",
  "from": { "trackId": "clinvar", "filter": [{ "field": "FILTER", "equal": "PASS" }] },
  "ops": [{ "op": "max", "field": "INFO.AF", "as": "af" }, { "op": "count", "as": "variants" }] }
{ "type": "lookup", "from": { "values": { "248": -2.1 } }, "as": "dms", "default": 0 }
{ "type": "lookup", "from": { "values": [{ "position": 248, "dms": -2.1 }], "key": "position" },
  "fields": ["dms"], "default": 0 }
```

- A track is joined by interval and reduced, so `ops` (`aggregate`'s shape, `as`
  required) sits at step level, and `fields` beside it, unlike Vega-Lite's keyed
  one-to-one lookup. `from` names the source; the step names its columns, which
  is what `stepOutputs.ts` asks.
- An unjoined row has no value, or `default`.
- Host cost: a cross-track fetch the worker's steps do not make, a
  `STEP_OUTPUTS` entry (`replacesRows: false`), and the values key as a row
  field.

**The call**: whether the mark display wants a join, and which source forms.
Additive, after 5.0.0. The plugin's other ask, `legend.values` and
`legend.invalid` (then `missingLabel`) beyond the mark display, was declined at
`ColorLegendSlots` (`colorScale.ts`).
