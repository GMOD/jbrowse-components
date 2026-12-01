---
name: mcscan-config-derives-its-assembly-lists
description: An MCScan track config states its assembly list twice (`assemblyNames`, `blockAssemblies`) plus a positional `bedLocations` array, so a many-genome config outgrows hand-authoring and every table tutorial carries an ordering warning.
---

# The MCScan config derives its assembly lists

**Ruling**: `blockAssemblies` defaults to the track's `assemblyNames` when absent,
with `bedLocations` positional against it. Additive; an explicit list stays, which
the multi-copy convention needs (one assembly in two columns,
[multiway-synteny-lgv-track](../collections/multiway-synteny-lgv-track.md)).

A multi-genome `SyntenyTrack` over `MCScanBlocksAdapter` states its genomes twice
and a third list in the same order; the 8-way primate config is half a page of
names and each table tutorial carries an ordering warning, which can go. A
per-column object (`columns: [{ assembly, bed }]`) is more honest and adds a
schema shape beside the old keys.
