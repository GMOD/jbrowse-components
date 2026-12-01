---
name: the-track-list-config-speaks-the-grammar
description: The track selector's config (`configuration.hierarchical`) as grammar roles, sort, group, columns and filter as field objects, in place of its booleans and the filter chips' private filter map. Read before adding a slot to `hierarchical` or a starting filter to the track table.
---

# The track list config speaks the grammar

Colin, 2026-11-16: grammar-like naming for the track list config "could be
useful … not required but just an idea". Parked until he wants it. Any rename
has to land before 5.0.0 freezes slot paths (ADR-238).

`configuration.hierarchical` has two sort booleans, three collapse keys, a
folder list and `table.columns` (ADR-269); the filter chips (ADR-271) keep a
private `Map<field, string[]>` no config or session can state. The sketch:

```json
{
  "trackSelector": {
    "facet": { "field": "category", "sort": "ascending", "collapsed": [], "folders": [] },
    "sort": [{ "field": "name" }],
    "columns": ["metadata.assay"],
    "filter": [{ "field": "metadata.assay", "oneOf": ["ChIP-seq"] }]
  }
}
```

The 2026-11-17 review's constraints:

- Not `trackList` (the model's All / Favorites / Recent state) and not `group`
  (a subadapter attribute, ADR-270).
- The folder field carries its own sort (ADR-237's facet shape), so "folders
  A–Z, tracks in config order" can be said; it absorbs the collapse and folder
  keys as starting state. A list of fields leaves grouping by two open.
- Accept a bare string for `{ field }`.
- `retired` cannot lift a key the schema still declares, so it needs a new parent
  key, and jb2hubs keeps writing the old one for the v4.3.0 floor, so the lift
  stays for good.
- A config `filter` can hide tracks: limit it to `oneOf` or draw a chip for every
  predicate, or ADR-271's "never hidden" breaks. Saving one in a session moves
  `filters` out of volatile state (`TrackTable/trackTableModel.ts`).
