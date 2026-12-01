---
name: a-site-index-x-axis-for-per-site-tracks
description: methylartist plots methylation on a CpG-index x axis so a CpG island widens to the sites it holds. JBrowse has no ordinal x scale, and one would touch every shape, hit test, export and guide.
---

# A site-index x axis for per-site tracks

methylartist puts each CpG in an equal-width column with lines to its position, so
an island widens to the sites it holds. The `window` step already averages over
sites at genomic x, under the genes, which answers issue 5510.

An index axis is a new x scale kind every placement, hit test, export, ruler and
guide reads ([GRAMMAR_OF_GRAPHICS](../../reference/GRAMMAR_OF_GRAPHICS.md), "No
ordinal x"); ADR-210 declined one for the matrix on cost; at 4.7 Mb one haplotype
holds ~37 CpGs a pixel, so it bins too. The call: is the island-widening view a
target? If so, one ordinal x the variant matrix moves onto, so `ConnectorLines`
moves to display-kit.
