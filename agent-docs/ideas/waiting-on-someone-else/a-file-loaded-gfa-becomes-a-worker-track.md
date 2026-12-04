---
name: a-file-loaded-gfa-becomes-a-worker-track
description: "A file-loaded graph (`gfaLocation`) draws all or nothing: past `data.limits.nodes` it refuses, and it has no region to zoom into. An in-memory GFA adapter parsing once in the worker and answering `getSubgraph(region)` would give a plain GFA the indexed route's locus cut."
---

# A file-loaded GFA becomes a worker track

> Belongs in jbrowse-plugin-graphgenomeviewer's `agent-docs/ideas/`, which owns
> `assertDrawable`, `data.limits.nodes` and the graph adapters; this repo holds none
> of them.

A file graph (`gfaLocation`) draws all or nothing: parsing is cheap (606k nodes in
1.5 s), but `assertDrawable` refuses past `data.limits.nodes`, there is no region to
cut, and the main thread reads it whole. An in-memory GFA adapter parsing once in
the worker and answering `getSubgraph(region)` gives a plain GFA the indexed
route's cut. Whether to build it is that repo's call.
