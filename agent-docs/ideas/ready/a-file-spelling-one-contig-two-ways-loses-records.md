---
name: a-file-spelling-one-contig-two-ways-loses-records
description: `loadRefNameMap` keeps one file spelling per canonical contig, so a track whose files spell a contig two ways (a `MultiPairwiseSyntenyAdapter` star over `chr1` and `1`) silently loses every record under the spelling read first.
---

# A file that spells one contig two ways loses records

`loadRefNameMap` (`packages/core/src/assemblyManager/loadRefNameMap.ts`) writes
`result[canonical] = name` for each name the adapter lists, so the last spelling
read wins and a region is renamed to that one alone. A
`MultiPairwiseSyntenyAdapter` lists the union of its files' names. With child B
spelling the anchor contig `chr1` and child C spelling it `1`, the renamed query
returns C's records and none of B's, with no error. By reading, one file mixing
two spellings does the same.

Keep every spelling per canonical name and send one region per spelling. Before
that, check the callers that pair a result with its region by index, since one
region in would become two out, and `reference/REFNAME_NAMESPACES.md` for the
rules a worker reads `regions[]` under.
