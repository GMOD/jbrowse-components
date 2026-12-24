---
name: internet-accounts
description: The internet account model does seven jobs across an RPC boundary that needs only three, and Apollo3 decides what can break. Read before proposing the split, a sign-out menu, or a cache over the token probe.
---

# Internet accounts: the split the RPC boundary already draws

`util/io/index.ts` rebuilds a full account model in the worker from the pre-auth
payload and uses three things from it: `authHeader`, `tokenType` and the URL
rewriting. The rest cannot run there (`window.open`, `sessionStorage`,
`root.session`), and the worker bundle carries the OAuth popup driver and PKCE
crypto. Not release-blocking.

## Three moves

- **Move 1: a credential crosses the boundary, not an account.** Put id →
  headers on the RPC envelope and keep only `internetAccountId` on the location.
  Do not copy `blobMap`'s shape: it is a module global the worker replaces per
  call, and a credential should not outlive its call. MST drops unknown
  snapshot properties, so removing the location slot fails no old session. Waits
  on move 2, since Dropbox and Drive need more than headers.
- **Move 2: Dropbox's and Drive's protocol rewriting becomes a location
  handler.** The accounts stay: each browses its provider from the add-track
  form with its own token or client id, and the five config type names are in
  user configs and docs. Their `validateToken` probes are cheaper than a HEAD,
  so `validateTokenWithProbe` shrinks and stays.
- **Move 3: the HTTP Basic 401 retry stops being an account.** On
  `AuthNeededError`: prompt, store under the origin, retry.
  `findAppropriateInternetAccount` also calls `createEphemeralInternetAccount`,
  for a shared session naming a `<TypeName>-<rest>` id, and the URL-prefix
  branch of `uriMatchesDomains` is a documented feature, so neither dies here.
  The retry has two callers, `RpcManager.runOnDriver` and the assembly load
  (whose adapters run on the main thread), both through `rpc/ensureAuthFor.ts`.

## Apollo3 decides what can break

`jbrowse-plugin-apollo` (`~/src/Apollo3`) overrides `getToken`, `removeToken`
and `getTokenFromUser`, super-captures `getFetcher`, calls `retrieveToken`,
`storeToken` and `tokenKey`, and uses desktop's `openAuthWindow` IPC through
`globalThis.require('electron')`. Its caret ranges take every later release.
Moves 2 and 3 are invisible to it (read 2026-11-18, `main` and `v2`).

**Decided 2026-11-18: the pre-auth slot stays, filled as today, through 5.x.**
Apollo's worker-side `getToken` reads
`location?.internetAccountPreAuthorization?.authInfo?.token` and throws without
it, so keeping the slot typed and no longer filling it compiles and then breaks
every worker fetch. Also frozen for 5.x: the `openAuthWindow` channel, its params
and its resolve-`undefined`-on-close, and the main window's `nodeIntegration`
and `contextIsolation: false`.

- `internetAccountApi.test.ts` pins model members only. It owes a case that a
  worker-side location still carries `authInfo.token` after serialization.
- Apollo's `getToken`/`removeToken` are forks of ours. If they move their
  `LoginFailedError` wrapping into `getTokenFromUser` and delete both overrides
  and `tokenPromise`, move 1 lands clean in the next major. Nobody has proposed
  it upstream.
- Worth telling them: `finishOAuthWindow` takes popup messages without checking
  `event.origin` and sends no `state`; on desktop, closing the login window
  resolves `undefined`, which surfaces as a TypeError.

## The pre-flight the base model says it avoids

`fetchWithToken` refuses a `validateToken` per request, but
`serializeNewAuthArguments` runs one per location on every RPC, since the guard
it checks is never set on freshly cloned args: 20 probes for 20 locations
serialized, pinned as a ratchet by `rpcTokenProbe.test.ts`. One RPC per region
per fetch makes that two probes a navigation for a BAM, so it is bounded.

A `MultiWiggleAdapter` is not: each subtrack is a location, and the probes run
one at a time, so 200 bigWigs behind one login are 200 probes on every RPC,
about 10 s at 50 ms each. Every spelling of the config pays it.

The probe is also how an expired token is refreshed, since a worker cannot. So
read the expiry the provider states: `postTokenGrant` and `finishOAuthRedirect`
drop `expires_in`. The probe stays where it is omitted, and a revoked token
would become a 401 in the worker, a behaviour change to state.

## Nothing revokes a credential

Every `removeToken()` call is an error path, and `removeRefreshToken()` fires
only on `invalid_grant`, so a refresh token stays in localStorage, minting
access tokens on later visits. The longer-lived credential has the longer-lived
storage. A global sign-out menu item was built and backed out (2026-08). If one
returns it reloads the page after, as Apollo's does, and goes through
`removeToken`, which Apollo overrides.

`SelectorComponent` was removed after reading all 16 published bundles at
`latest` and Apollo's source: only tsc-echoed `.d.ts` lines named it.
