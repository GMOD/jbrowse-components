---
name: gene-names-on-a-structure-blocks-first-lane
description: "At the 22 px compact pitch a multi-way haplotype lane has no room for gene names, so the HPRC launch draws 40 px lanes. Naming genes once per structure block, on its first lane, would keep them at compact pitch."
---

# Gene names on a structure block's first lane

At 22 px a lane has no room for gene names (`placeLaneLabels`), so the HPRC launch
draws 40 px lanes and fewer haplotypes. Lanes of one structure block carry the
same genes in the same places, so name them once on its first lane. The call:
whether that lane takes the height or names draw over the ribbons. The six
alt-only KIR genes (jb2hubs `PANGENOME_PORTAL.md`) are near-identical, so check
their naming against an alignment first.
