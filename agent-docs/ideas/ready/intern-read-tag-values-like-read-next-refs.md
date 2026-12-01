---
name: intern-read-tag-values-like-read-next-refs
description: The `tag` and `mateRefName` color schemes ship `readTagValues` as one string per read across the RPC, the shape `readNextRefs` measured at 2.8x the cost of slots plus a table and replaced. Interning it also takes the legend's swatch list off an O(reads) scan.
---

# Intern `readTagValues` the way `readNextRefs` was interned

The `tag` and `mateRefName` schemes ship `readTagValues: string[]`, one string
per read. `shared/readNextRefs.ts` measured the identical shape at 2.8x the cost
of slots plus a table (153,677 strings, one value). Use an `Int32Array` of slots
plus a table behind an accessor, which also takes `presentTagValues` off an
O(reads) scan.

Not by reusing `readNextRefIds`: `buildReadNextRefs` reads only `next_ref`, and
teaching it `mate.refName` makes `buildReadInterchrom` call every synteny block
interchromosomal, losing its chevron. `mateRefName` also stays a refetch, since
the worker extracts it.
