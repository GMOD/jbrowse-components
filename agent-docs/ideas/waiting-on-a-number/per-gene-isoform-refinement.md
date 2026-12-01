---
name: per-gene-isoform-refinement
description: Refine the fit ladder's one global isoform count per gene, so a lone gene in a sparse column keeps the transcripts a crowded column's neighbour cannot. At 8.18ms per drag frame it waits on a per-gene probe cheap enough to run on the drag path.
---

# Per-gene isoform refinement

**Ruling**: wait for a per-gene probe and build only once it fits a drag frame, so
the drag shows the final picture. Regrowing transcripts after a pan settles is
declined, as reactive regrowth was before.

The fit ladder's `isoforms` rung (ADR-092) applies the busiest column's count to
every gene, so a lone gene is trimmed to five with empty track below. After the
global bisection, walk trimmed genes in bp order (so a pan moves only neighbours)
and bisect each in `[k, isoformCount]`, through a per-gene map where
`LayoutInputs.maxIsoformsPerGene` is a scalar.

Through `createIsoformCountProbe` (30 genes, jest): one pack 0.17 ms, the global
solve 0.88, the refinement of 22 genes 8.18, on every drag frame. The probe that
fixes it re-packs only the gene's bp span; its cost per drag frame in the app is the
number.
