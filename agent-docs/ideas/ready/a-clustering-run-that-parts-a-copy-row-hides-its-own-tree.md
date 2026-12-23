---
name: a-clustering-run-that-parts-a-copy-row-hides-its-own-tree
description: "A MAF clustering run that puts mm10~2 in another clade than mm10 hides its tree at once, because the arranger ranks a copy at the earlier of its own and its species' place in rows.sort."
---

# A clustering run that parts a copy row from its species hides its own tree

A run over `mm10`, `mm10~2` and others that clusters the copy away from its
species writes both names to `rows.sort`, and the chip says "rows changed since
clustering" straight away. From a reviewer's reading, not reproduced. `rankRows`
in `packages/tree-sidebar/src/rows/arrangeRows.ts` takes the earlier of a row's
own entry and its parent's, so the copy is pulled back beside `mm10` and the rows
no longer follow the leaves. A row the order names itself should rank there; the
parent's entry is for a row it does not name. The earliest rule is deliberate for
haplotype rows ("the latest order written at either field wins"), so check a
sample-level reorder over a haplotype-level one still moves the rows.
