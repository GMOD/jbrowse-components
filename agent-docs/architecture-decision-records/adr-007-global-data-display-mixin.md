---
status: Accepted
summary: "`GlobalFetchMixin` — one fetch lifecycle for displays whose viewport maps to one dataset"
---

# ADR-007: GlobalFetchMixin — one fetch lifecycle for monolithic-dataset GPU displays

## Status

Accepted. Used by HiC, LD and multi-way synteny.

## Context

HiC and LD displays fetch a single global dataset per viewport change — no
per-region tracking, no `loadedRegions` map. Before this ADR they each had a
monolithic `afterAttach` autorun that manually managed a cancel token and
read `renderingStopToken` / `error` via `untracked()` to avoid re-triggering
the autorun when those volatile values changed.

The pattern was duplicated and error-prone: two plugins with nearly identical
token-dance logic, each with two `untracked` calls that were reactivity bypasses
signalling structural mismatch.

## Decision

The shared lifecycle lives in `packages/display-kit/src/GlobalFetchMixin.ts`,
which composes `RegionTooLargeMixin`, `RenderLifecycleMixin` and
`KeyedFetchMixin` (and through it `FetchMixin`: `runFetch`, `cancelFetch`,
`isLoading`, `error`, `statusMessage`, `fetchGeneration`).

Each display installs its fetch with `installGlobalFetchAutorun`, which reads
the trigger conditions (viewport, `rpcProps()`, display-specific toggles) and
runs the fetch through `runFetch`. The mixin owns all cancellation logic; the
display body contains only the fetch-specific work.

## Consequences

- No `untracked` calls in the HiC and LD autoruns.
- A future display with a single-global-dataset fetch model (e.g. variant matrix
  if it moves off per-region fetching) composes this mixin.
- Per-region displays keep the per-region foundation; `GlobalFetchMixin` is for
  displays where the entire viewport maps to one fetch. See
  DISPLAY_PIPELINE.md §"Display stacks".
