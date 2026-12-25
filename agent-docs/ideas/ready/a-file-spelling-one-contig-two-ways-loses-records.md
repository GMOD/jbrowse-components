---
name: a-file-spelling-one-contig-two-ways-loses-records
description: One file holding records under both `chr1` and `1` still loses every record under the spelling not read, and so does a multi-way star's anchor drawn as the lower row; a stack of files that each use one spelling is read right.
---

# A file that spells one contig two ways loses records

`loadRefNameMap` (`packages/core/src/assemblyManager/loadRefNameMap.ts`) maps
each canonical contig to one of the adapter's names for it. Where there are
several, the region carries them all as `fileRefNames`, and `memberRegion` gives
each file of a stack its own. Two cases still lose records, with no error:

- **One file mixing two spellings** is asked for the mapped one alone, by
  reading. Send one region per spelling. Before that, check the callers that
  pair a result with its region by index, since one region in would become two
  out, and `reference/REFNAME_NAMESPACES.md` for the rules a worker reads
  `regions[]` under.
- **A `MultiPairwiseSyntenyAdapter` star with its anchor as the lower row**
  (hg38 under mm39). The mate keeps its file's name for the anchor, and
  `executeSyntenyFeaturesAndPositions` matches it to the lower row's regions by
  the mapped name. Its `targetView` regions would have to match any of their
  `fileRefNames`.
