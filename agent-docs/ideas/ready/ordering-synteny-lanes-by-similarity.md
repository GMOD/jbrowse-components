---
name: ordering-synteny-lanes-by-similarity
description: Ordering `MultiWaySyntenyDisplay`'s lanes so similar genomes sit adjacent needs an N x N similarity whose cost depends on the source, and the objective is seriation, not a dendrogram order. Read before wiring `TreeSidebarMixin` into this display.
---

# Ordering synteny lanes by similarity

Stack the genomes so the ones that agree sit adjacent. Consuming an order is
built: `rows.sort` on `MultiWaySyntenyDisplay` pins lanes, haplotype lanes off a
graph take a profile ordering by default (`holdLaneOrder`), and **Order lanes by
structure** writes it for any alignment source. Open: gene-group seriation and
the cross-species case. Which lanes to draw at all is
[MULTIWAY_SYNTENY_DISPLAY](../../reference/MULTIWAY_SYNTENY_DISPLAY.md)'s.

## The objective is a chain, not a tree

A ribbon joins adjacent lanes only, so lane order decides which pairs are drawn.
The objective is the largest total similarity over the N-1 adjacent pairs. A
dendrogram's leaf order is a heuristic for it: `clusterMatrix` already returns
one, and a greedy chain plus 2-opt over the same matrix costs microseconds at a
dozen lanes and optimizes the chain itself.

## What the similarity costs, by source

| source | pairs it states | cost of the matrix |
| --- | --- | --- |
| lane gene models, grouped by name | every pair | free, already fetched per lane |
| all-vs-all PAF, adjacent-pair links | the N-1 drawn pairs | N(N-1)/2 `CoreGetFeatures` calls: 45 at 10 lanes, 107,416 at 464 |
| the base fetch (no `targetAssemblyName`) | anchor vs each lane | one call, but a star |
| a star PAF | 39 of 780 sample pairs measured on HPRC | none at any price |
| TAF/MAF | every pair, in one pass over the columns | O(N) fetch |

- A star cannot support seriation but does support a projection: each lane's
  profile against the shared reference, ordered by PC1, as `buildIdentityMatrix`
  builds. Position along the anchor, which `diagonalizeRegions` sorts by, is
  degenerate across lanes of one window.
- Composition does not fill the gap: `jbrowse transitive-paf` worked and was
  deleted (`79080af254`), and impg's `-x` returned 338 rows over a 1 Mb star
  query, none pairing two non-reference haplotypes.
- `buildIdentityMatrix` scores rows against the reference, about 200x cheaper at
  464 rows than a pairwise pass, and cannot tell two haplotypes that diverge at
  the same bins differently. The pairwise pass is the case for a compute shader.

## Order to take it

- **Gene-group seriation on the main thread behind a menu item.** Group keys are
  global (gene name or `syntenyId`) and `orientationVote` already walks the
  shared groups. No RPC, no fetch. The eight-primate and 44-way E. coli tutorials
  are the cases; densest-first drops the reduced Shigella genomes to the bottom
  unnamed.
- **`clusterMatrix`, then 2-opt.**
- **Alignment evidence behind a lane-count gate.** On a star it degrades to the
  profile ordering and the status line says which ran. Copy `DiagonalizeDialog`,
  `DiagonalizeProgressMixin` and `DiagonalizeLoadingScreen` for progress and
  cancel.
