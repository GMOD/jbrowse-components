---
name: a-multiway-track-draws-another-synteny-track-as-a-ribbon-layer
description: MultiWaySyntenyDisplay reads one synteny source, where a LinearSyntenyView level overlays several. A `ribbonLayers` entry would draw another track's ribbons into its lanes, for a source with no blocks of its own. Read before overlaying sources on the multiway display or chaining its ribbons.
---

# A multiway track draws another synteny track as a ribbon layer

`MultiWaySyntenyDisplay` reads one source, where a LinearSyntenyView level
overlays several. MCScan no longer needs it: `.anchors` pairs state their block
([ADR-281](../../architecture-decision-records/adr-281-a-sources-blocks-draw-under-its-gene-pairs.md)).
Left is a source that states no blocks with a chained track beside it. Stacking
sources does not fit, since the display decides lanes per window from its own.

```js
{ type: 'MultiWaySyntenyDisplay', ribbonLayers: [{ track: 'chained_blocks' }] }
```

- A layer draws only where both feet land in lanes the source placed, as
  `laneLayers` does; it never adds, removes or reorders a lane.
- Under the source's ribbons, at lower opacity, at every zoom (a zoom switch was
  declined as flicker,
  [collinear-gene-ribbons-merge-into-block-ribbons](collinear-gene-ribbons-merge-into-block-ribbons.md)).

Calls: the hover over a gene ribbon on its block; a legend for two sources;
whether a layer's genomes must be a subset; whether `multiwayTables` carries it.
A source with no chained file needs chaining in the display or the file
([block-level-synteny-from-external-tools](../ready/block-level-synteny-from-external-tools.md)).
