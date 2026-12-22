---
name: small-fixes-in-core-worker-boot-and-helpers
description: "Six small core faults: a worker that fails to boot reports only that it was terminated, a star allele reads as a deletion, a cold tabix VCF pays an extra round trip, one failing assembly handler ends the wait, a zero-width short label prints backwards, useFetch pairs old data with a new key."
---

# Small fixes in core: worker boot and helpers

## A worker that fails to boot hides why

With a runtime plugin that loads on the page but throws in the worker (touching
`window` at module scope), every track says "RPC worker was terminated" and the
plugin's name is never shown, unless a `Core-extendWorker` plugin happens to be
installed. Reproduced with a test. In `WebWorkerRpcDriver.ts`, `fail` calls
`handle.destroy()` first, which rejects the calls already sent with the generic
text. Let `WebWorkerHandle.destroy` and `RpcClient.destroy` take the boot error,
correct the test in `WebWorkerRpcDriver.test.ts` that pins the old message, and
drop the `window.Worker` patch in `scripts/agent-evals/chatAgentEval.ts`.

## A `*` allele is classed as a deletion

A VCF record with a REF of 51 bp or more and `ALT` of `<INS>,*`, as joint-called
GATK files write, is colored and described as `OTHER` or `DEL`, though `*` only
means an overlapping deletion recorded elsewhere. Reproduced with a test through
`VcfFeature` with a 60 bp REF. Add `'*'` to `ANY_OTHER_ALLELE` in
`packages/core/src/util/svAlt.ts`, and keep the guard in `recordCarriers.ts`,
which also covers records that are not SVs.

## A cold tabix VCF load makes one extra round trip

`warmTrackAdapter` in `packages/core/src/util/tracks.ts` sends
`CoreGetRefNames`, while the rename pass in `loadRefNameMap.ts` sends
`CoreGetContigs`, which for tabix VCF also waits for the header. Measured with
100 ms of injected read latency, features arrived at about 217 ms against about
120 ms when both ask the same thing. Send `CoreGetContigs` from the warm-up and
update `warmTrackAdapterCode.test.ts`; keep `CoreGetRefNames` registered for
plugins.

## One failing assembly handler ends the wait for all

With two plugins on `Core-handleUnrecognizedAssembly`, if the first one's probe
returns a 404 the view reports "nothing supplied it" while the second is still
fetching the assembly, which then appears. Reproduced with a test; no in-tree
plugin registers a handler. `listenToExtensionPoint` in `PluginManager.ts` joins
them with `Promise.all`; use `Promise.allSettled` and log each rejection.

## A zero-width position prints backwards

`assembleLocStringShort` on `start: 100, end: 100`, as a zero-width BEDPE end
has, gives `chr1:101-100`, which does not parse back; it shows in the breakpoint
split view overlay and in circular chord labels. The label was reproduced with a
test, the callers are from reading. In `getBpRangeDisplayStr` (`bpUtils.ts`),
print `toLocale(start + 1)` when `end - start <= 1`.

## `useFetch` returns the old key's data on the first render of a new one

Changing the key on a mounted component gives one render with the new key, the
previous answer and `isLoading: false`, so a consumer's effect can act on the
mismatched pair (one feature briefly gets another's bases). Reproduced with a
test; no in-repo consumer was found to keep the wrong value. Store the
serialized key in `useFetch`'s state and return no data while it differs from
the current key, keeping data across a `mutate()` refetch.

## Ruled out

- Merging `installFetch` and `useFetch`: one is MobX and one React, and they
  already share the status window and `AbortSignal`.
- The weight of the `util/index.ts` barrel: importing `clamp` from it bundles to
  80 bytes.
- A plugin that fails in the worker stopping every RPC is deliberate (the
  `loadSettled` comment).
- A throwing `extendDisplayType` callback on a lazy display is caught and
  logged, and the display still loads.
