---
name: small-fixes-where-a-tree-or-guide-meets-its-rows
description: "Sidebar trees that arrive as data: a MAF guide tree vanishes on a duplicated species, haplotype reorders move nothing, one extra leaf hides the tree, bad newick crashes the track, tied rows cluster slowly, and support values draw inside out."
---

# Small fixes where a tree meets its rows

## A MAF guide tree vanishes when a species aligns twice

With tree `((hg38,panTro4),mm10);`, a block carrying a second `mm10` copy, as
Cactus writes, hides the tree for good and the chip advises re-running a
clustering nobody ran. Reproduced with a test. `rowForks` in
`treeSidebarRowViews.ts` skips a parent that is itself drawn and `guideTree`
gets no forks: fork such a leaf over the parent and its copies, and pass the
forks to the guide tree too.

## Reordering haplotype rows under a sample tree moves nothing

With `rows.field: 'haplotype'` and `rows.tree: '((S3,S1),(S2,S0));'`, Move, Sort
and "Sort rows by genotype here" are saved in `rows.sort` and the rows stay put.
Reproduced with a test. `rotationLists` in `TreeSidebarMixin.ts` compares
haplotype names with sample leaves, so every order passes as a rotation: rotate
toward the order mapped through each row's parent, and test it against the
forked leaves so an impossible order drops the tree.

## One leaf with no row hides the whole dendrogram

`((S3,S1),(S2,S0),S9);` over rows S0 to S3 orders the rows but draws no tree
(reproduced with a test). From reading, a panel-wide tree over a VCF subset does
this, as does panning a mark or multi-row track past one row's features. Narrow
`root` in `treeSidebarRowViews.ts` to leaves some row in `expandedRows` has, and
stop the chip telling the owner of a supplied tree to re-cluster.

## A bad `rows.tree` crashes the track or reorders it silently

`((S3,S1),(S2,S0)));` throws a TypeError, while an unclosed tree or the string
`tree.nwk` shows no tree and no row notice. Reproduced with a test; that the
track's error boundary then replaces the track is from reading. Move
`newickProblem` from the multi-way display's `laneTree.ts` into tree-sidebar,
have `parsedTree` ignore a failing tree and report it through `rowNotices`, and
catch the unclosed form with a balance check, ideally in `@gmod/newick`.

## Support values with no branch lengths draw inside out

`(((a,b)100,c)60,d);` puts the root at the leaf edge, because bare numbers are
read as hclust merge heights. Reproduced with a test. In `placeDepths`
(`tree/hierarchy.ts`), treat them as heights only when the root has one and no
child exceeds its parent, and draw a cladogram otherwise; old sessions with
computed trees should meet both.

## Clustering slows sharply on identical rows

2000 rows of 25 distinct haplotypes take about 3 s against 0.2 s for distinct
rows, and 1,500 identical rows 14 s, which phased data over a small window can
produce. Measured. The cost is in the nearest-neighbor rescans of
`@gmod/hclust`, called from `clusterMatrix.ts`: merge zero-distance duplicates
there before the main loop, seeding its cluster sizes, since deduplicating in
JBrowse would change the average-linkage weights.

## Ruled out

- A 5,000-leaf caterpillar tree parses and rotates in 345 ms with no recursion.
- Quoted names, polytomies, single leaves and zero lengths lay out correctly.
- Coverage keeping its own tick ladder is deliberate (ADR-109).
- Autoscale missing a long feature that starts before a shorter one ending left
  of the window: hover makes the same documented assumption and no common
  producer was found.
