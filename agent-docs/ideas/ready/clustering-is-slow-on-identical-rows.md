---
name: clustering-is-slow-on-identical-rows
description: "Clustering 2,000 rows of 25 distinct haplotypes takes 3 s against 0.2 s for distinct rows; merge zero-distance duplicates in @gmod/hclust before its main loop."
---

# Clustering slows sharply on identical rows

2000 rows of 25 distinct haplotypes take about 3 s against 0.2 s for distinct
rows, and 1,500 identical rows 14 s, which phased data over a small window can
produce. Measured. The cost is in the nearest-neighbor rescans of
`@gmod/hclust`, called from `clusterMatrix.ts`: merge zero-distance duplicates
there before the main loop, seeding its cluster sizes, since deduplicating in
JBrowse would change the average-linkage weights.
