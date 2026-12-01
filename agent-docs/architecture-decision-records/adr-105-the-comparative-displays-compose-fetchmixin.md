---
status: Accepted
summary: "The comparative displays compose `FetchMixin` through `KeyedFetchMixin` and `ComparativeFetchMixin`; the one surviving difference, a cancel that holds until Retry, is declared in the installer"
---

# ADR-105: The comparative displays compose `FetchMixin`

## Status

Accepted (2026-09). ADR-041 (no mixin composed into `BaseDisplay`) stands.

## Context

`LinearSyntenyDisplay` and `DotplotDisplay` fetched outside `FetchMixin`, over a
mixin of their own that had grown a second spelling of every member the loading
overlay reads. Composing them was rejected once, on four grounds that each
lapsed: the second latest-wins machine (a real one, kept below), a `FetchMixin`
surface that was mostly inapplicable (the per-region fan-out left it, and both
overlays gained cancel and retry), a mixin that could not see `error` (composing
`FetchMixin` uses the declaration site every LGV display already has, where
ADR-041 forbids a new one), and policy already shared as plain functions (which
restated what the mixins derive).

## Decision

- **`KeyedFetchMixin`** (`@jbrowse/display-kit`) is `FetchMixin` plus the one
  compare a single-payload fetch runs: `viewSignature`, `currentFetchKey`, the
  `loadedFetchKey` stamp only `commitFetchResult` writes, `dataSuperseded`,
  `dataCurrent`, and the `reload` that drops the stamp. `GlobalFetchMixin`
  composes it.
- **`ComparativeFetchMixin`** (`@jbrowse/synteny-core`) composes that and adds
  what a shared canvas wants: `fetchLanded`, `hasDrawable`, `loading` (first
  load, full overlay) against `refetching` (stale plot, corner chip), `svgReady`
  and `assembliesSwapped`.
- **`installComparativeFetchAutorun`** declares over the shared `installFetch`
  skeleton and adds only the refName rename.

## What stays different

- **A second concurrent fetch holds its own rotation.** `FetchMixin` wraps the
  rotation for a display's primary fetch; the multi-sample variant sources fetch
  runs beside it.
- **A comparative cancel is durable until Retry.** The LGV installers lapse a
  cancel on a viewport change; here the viewport is the fetch input, so the same
  clear would un-cancel on every trigger, on single RPCs that can run for
  minutes. `installComparativeFetchAutorun.test.ts` pins it.
- **`displayPhase` stays per display**, reading the shared canvas's readiness
  from where each view publishes it.
- `comparativeReadiness` stays plain functions: the canvas lives on another
  model ([ADR-076](adr-076-a-shared-canvas-answers-readiness-twice.md)).

## Revisit if

A comparative display needs the byte gate or the render lifecycle on the display
itself.
