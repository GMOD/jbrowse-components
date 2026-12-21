---
name: a-neighbour-pair-tracks-lanes-default-to-assemblynames-order
description: Every in-tree multi-way track that is not a graph's walk lanes and writes `rows.sort` repeats its own `assemblyNames` (14 of 14), so that order could be the default for a source whose ribbons join neighbouring lanes, in place of the structure order.
---

# A neighbour-pair track's lanes default to `assemblyNames` order

A track whose file holds only neighbouring pairs (SyRI, a Cactus chain of
genomes) draws empty gutters under any other lane order, and its author has
already written the right one in `assemblyNames`. The default ignores it and
stacks by structure (`stacksByStructure`), so each config writes the list a
second time as `rows.sort`: all 14 non-graph track configs in `demos/`,
`test_data/` and `website/docs/` that set the slot repeat `assemblyNames` less
the anchor.

Falling back to `trackAssemblyNames` ahead of the structure order for these
sources would drop the repeat, with **Order lanes by structure** still in the
menu. Graph walk lanes keep structure order. It changes a default ADR-219
records, and the picture of any track that relies on it, which is why it waits.
