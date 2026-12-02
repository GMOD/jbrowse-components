---
name: credential-aware-chunk-cache
description: The chunk cache keys on URL alone, so two tracks on one URL behind different internet accounts are served chunks fetched under either token, and a credential change goes unnoticed. Keying it in JBrowse needs no package change.
---

# The chunk cache does not know whose credentials fetched a chunk

`InternetAccountModel.openLocation` gives each handle its own fetcher, but the
cache keys on the URL alone and each gap a turn fetches goes through the
handle that planned it (`Gap.doFetch` in `@gmod/range-cache-filehandle`'s
`extentCache.ts`). Two tracks on one URL with different accounts cross tokens, and nothing
calls `clearCacheFor`, so a credential change goes unnoticed until the idle
sweep. (Reader reference counting is correct.)

**The fix**: `openLocation` returns `@gmod/range-cache-filehandle`'s
`CachedFilehandle(inner, key)` keyed `${accountId}\n${url}`; no package change.
Re-read `clearCacheFor`'s prefix match against the composite key. Invalidating on
a token change instead would fix only the stale half.

Reproduce with two accounts and distinct tokens, asserting the `Authorization`
header the server saw for the second track; a mocked `fetch` on one handle cannot
show it.
