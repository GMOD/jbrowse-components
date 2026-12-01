---
name: the-track-list-config-speaks-the-grammar
description: "Whether `configuration.hierarchical` becomes grammar roles (facet, sort, columns, filter) before 5.0.0 freezes slot paths. Recommended no. Read before adding a slot to `hierarchical` or a starting filter to the track table."
---

# The track list config speaks the grammar

Colin, 2026-11-16: grammar-like naming for `configuration.hierarchical` "could be
useful … not required but just an idea". A rename has to land before 5.0.0
(ADR-238).

**Recommended: keep `hierarchical`.** It is two sort booleans, three collapse
keys, a folder list and `table.columns`, and jb2hubs writes it into its hosted
configs (`hubtools/src/enhanceConfig.ts`) for the v4.3.0 floor, so a rename means
a new parent key and a lift kept for good. The missing piece, a starting filter
for the track table, can be added after the release as `hierarchical.table.filter`
in predicate form; it shows a chip for every predicate, or ADR-271's "never
hidden" breaks.
