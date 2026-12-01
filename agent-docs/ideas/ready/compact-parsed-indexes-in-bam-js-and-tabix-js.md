---
name: compact-parsed-indexes-in-bam-js-and-tabix-js
description: A parsed BAI, CSI, TBI or CRAI holds several times its bytes as JS objects, so the embedded engine can only estimate an adapter's weight and workers spend memory. Compact index storage in bam-js, tabix-js and cram-js would fix it.
---

# Compact parsed indexes in bam-js and tabix-js

`packages/tables/src/cache.ts` weighs an adapter at four times its whole-read
indexes' uncompressed size, because no parser reports what it holds: a BAI holds
1.7x its file with one contig read and 4.2x with five (`memoizeByRefId` keeps
decoded bins as `Chunk` objects), a CRAI 4.3x. Browser worker memory justifies it.

- A `retainedBytes` getter would only estimate. `maxMemoizedRefs` would not help
  the HPRC v2.1 segs TBI, whose 605.7 MiB is the inflated index `getIndices`
  keeps.
- For BAI and CSI keep raw bytes plus a per-ref typed-array directory and decode
  bins on demand; for CRAI, columnar records. `SYNC:` comments pair the code in
  bam-js and tabix-js; cram-js has the CRAI.
