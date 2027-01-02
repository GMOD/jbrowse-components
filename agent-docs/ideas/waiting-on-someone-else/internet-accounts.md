---
name: internet-accounts
description: The internet account model does seven jobs across an RPC boundary that needs only three, and Apollo3 decides what can break. Read before proposing the split, a sign-out menu, or a check of a token before it is used.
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
  snapshot properties, so removing the location slot fails no old session.
- **Move 2 is settled**: Drive and Dropbox left core (ADR-307). An account from
  a plugin may still rewrite requests in `getFetcher`, so move 1 has to carry
  more than headers for one.
- **Move 3: the HTTP Basic 401 retry stops being an account.** On
  `AuthNeededError`: prompt, store under the origin, retry.
  `findAppropriateInternetAccount` also calls `createEphemeralInternetAccount`,
  for a shared session naming a `<TypeName>-<rest>` id, and the URL-prefix
  branch of `uriMatchesDomains` is a documented feature, so neither dies here.
  The retry has two callers, `RpcManager.runOnDriver` and the assembly load
  (whose adapters run on the main thread), both through `rpc/withLogin.ts`.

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

- `internetAccountApi.test.ts` pins the model members, and
  `RpcMethodType.test.ts` that a location sent to a worker has
  `authInfo.token`.
- Apollo's `getToken`/`removeToken` are forks of ours. If they move their
  `LoginFailedError` wrapping into `getTokenFromUser` and delete both overrides
  and `tokenPromise`, move 1 lands clean in the next major. Nobody has proposed
  it upstream.
- `initAuthWindow` keeps posting to `window.opener` under the window's name for
  Apollo, whose server sends no `state`. A login page with a
  `Cross-Origin-Opener-Policy` header breaks Apollo's login, not ours.
- Worth telling them: `finishOAuthWindow` takes popup messages without checking
  `event.origin` and sends no `state`; on desktop, closing the login window
  resolves `undefined`, which surfaces as a TypeError.

## A login is checked by using it

Settled 2026-12-25. No request checks a token first: a 401 names the account and
the token's `tokenIssue`, and `withLogin` renews it and runs the call again. A
check per location was 200 requests on every RPC for a 200-bigWig
`MultiWiggleAdapter`, and a token could still expire after it. Reading
`expires_in` to renew ahead of time would save one refused request per expiry.

- `renewToken` advances the issue number, since Apollo overrides `removeToken`.
- A file read gives up after 30 seconds. Outside an RPC, `AccountFile` asks for a
  login before the read and renews a refused one after it, so a prompt seldom
  opens inside one. A read still can meet one when it queues behind more than 20
  on its origin and the login goes meanwhile.
- A login that fails or is cancelled is not asked for again by an RPC already
  out, only by the next one. `withLogin` keeps this, since Apollo overrides
  `getToken`.
- **Tabs renew one at a time**, under a Web Lock named after the refresh token's
  key: some providers read a refresh token used twice as theft and end every
  token of that login, so retrying after a lost race is not a fix. Plain http
  has no locks, and there one of the tabs can still be asked to log in.
- Open: a main-thread read, the assembly load's included, renews in
  `AccountFile`, which `withLogin` does not see. Three files refused one
  after another open three prompts after a cancel.
- A worker read that catches errors has to pass on `isAuthNeededException`, or
  an expired login reads as missing data.
- Files on one url share their requests, so `AccountFile` reads again when it is
  refused for a token other than its own.

## Nothing revokes a credential

Every `removeToken()` call is an error path, and `removeRefreshToken()` fires
only on `invalid_grant`, so a refresh token stays in localStorage, minting
access tokens on later visits. The longer-lived credential has the longer-lived
storage. A global sign-out menu item was built and backed out (2026-08). If one
returns it reloads the page after, as Apollo's does, and goes through
`removeToken`, which Apollo overrides.

`SelectorComponent` was removed after reading all 16 published bundles at
`latest` and Apollo's source: only tsc-echoed `.d.ts` lines named it.
