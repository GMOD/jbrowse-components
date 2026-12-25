---
name: adapter-cache-leftovers
description: "What is open in dataAdapterCache, none of it wrong data: claims nothing releases on worker drivers, tables totals counting the whole page cache, credential churn needing a generation number, an unmeasured config rehash, nits."
---

# Adapter cache leftovers

None returns wrong data in the shipped app (ADR-086). A hand-set `adapterId`
reused over changed inline features serves the first ones, which is kept.

- **Claims nothing releases, on worker drivers**: `fetchSeq.ts` and LGV's
  `fetchSequence.ts` under the literal `'getSequence'`, the `util/tracks.ts`
  prefetch, `MafSequenceWidget` with no retain. One sequence adapter per
  assembly, so cheap.
- **The tables totals count the whole page cache**: `held().adapters` and
  `clear()` include adapters another claim holds.
- **An older-credential request replaces a newer instance** (`entryFor`): t1, t2,
  a late t1, t2 builds four. Churn only. Refusing a seen credential is wrong,
  since they carry no order (HTTP Basic retypes the same string); the account
  would stamp a rising generation into the pre-authorization.
- **An adapter over inline features weighs 1 MiB whatever it holds**
  (`weigh()`, `packages/tables/src/cache.ts`), since it counts only files read
  whole. ggjbrowse now sends a GRanges that way: twelve different 50,000-row
  sets took R from 387 to 881 MB while `parsed` said 12 MiB. Neither 27 sets of
  200,000 rows nor 25 of them with 8 more columns ended R. Weighing the config's
  JSON length would bound it.
- **Credentials are `''` on the hand-set `adapterId` branch**
  (`adapterIdentity`), so under `@jbrowse/tables` a renewed one never replaces
  the instance.
- **An unstamped config is hashed on every fetch**, 6.5 ms per 10,000 inline
  features. A WeakMap memo would do; unmeasured as a cost.
- **Sub-adapters built for an evicted parent never get `freeResources`**
  (`unclaimedAdapter`).
- Nits: `releaseClaim` scans the whole cache; `getAdapter` returns the live
  `sessionIds` Set (ABI); a throwing `freeResources` in the tables trim replaces
  a successful result; the claim `'tables'` is a repeated literal.
