---
name: small-fixes-in-display-fetch-and-export-readiness
description: "Display-kit faults: exports and waitReady sample too early, a pan waits on an abandoned fetch, three displays still wait a full debounce when idle, the testing-library mock remounts on rerender, and leaving grow can ignore a stated height."
---

# Small fixes in display fetching and export readiness

Several are a rule that one fetch family has and the coarse tier or the global
family lacks; `foundationParity.test.ts` is the place to pin them.

## Panning away during a slow load waits for the old fetch

With a 3 s fetch, scrolling 5 Mb away 100 ms in leaves the signal unaborted and
the new region lands after about 6 s; typing a location does cancel. Reproduced
with a test. In `planRegionFetch.ts`, the `inFlight` return should apply only
while a visible block overlaps a span the running fetch was issued for, which
needs `fetchRegions` to publish those spans.

## An export right after zooming in from the banner exports the banner

`awaitSvgReady` resolves at once while the refetch at the new zoom is still
running, and `jb.waitReady` has the same gap. Reproduced with a test on a gated
per-region display. `foundationSvgReady` should treat
`gateSkipsMeasuredViewport`, not `regionTooLarge`, as terminal.

## A settings change on Hi-C, LD or multi-way synteny reads as finished

After a normalization change the display reports ready with old data until the
debounced fetch starts; for Hi-C that debounce equals the 1000 ms hold in
`jbApi.ts` and in capture, so a script can capture the old matrix. Reproduced
with a test for LD (the other two from reading), though a lost race was not
reproduced. In `GlobalFetchMixin.ts`, add a `staleSettingsDrawn` comparing
`loadedFetchKey.settings` with `settingsFetchInputs` and feed it to the phase
and `paintSuperseded`, as the per-region family does.

## An export on the summary tier can draw the previous read

A script that navigates and exports within the 300 ms debounce gets an empty or
partial summary, since `coarseTierSvgReady` only asks whether any read has
landed. Reproduced with a test. Move the coverage and key test out of
`heldAnswers` into a getter that both the fetch and `coarseTierSvgReady` read;
two tests in `CoarseTierMixin.test.ts` assert the current answer and need real
stamps.

## Hi-C, dotplot and pairwise synteny wait a full debounce when idle

A jump after the view has sat still waits 1000 ms (Hi-C, dotplot) or 500 ms
(synteny) before the fetch starts, where per-region and multi-way displays start
at once. From reading the call sites. Pass `idleLeading` for the three, which
means adding it to `installComparativeFetchAutorun`; leave LD out, since its key
follows every pan frame.

## The testing-library mock remounts on the first `rerender`

`packages/__mocks__/@testing-library/react.tsx` wraps `render`'s element in
providers but not `rerender`'s, so tests that check a component follows a new
prop, such as `RefNameAutocomplete.test.tsx`, can pass falsely. Reproduced with
a test. Pass the providers through the `wrapper` option, composed with a
caller's own, run the files that call `rerender`, and delete the bullet on this
in [TEST_INFRASTRUCTURE.md](../../reference/TEST_INFRASTRUCTURE.md).

## Leaving grow for the height already stored keeps the grown height

On a growing track whose `height` slot holds 100,
`applyDisplaySettings({ heightMode: 'fixed', height: 100 })` reports both
applied and the track stays at its grown height. Reproduced. In
`HeightModeMixin.ts`, `installGrowExitBake` takes a caller to have set a height
only when the slot's value changed, and writing the same value changes nothing.
Set a flag when the settings name a height, which the bake honours once; the
bake on an exit that names none is deliberate.

## Ruled out

- A single-genome track reporting an assembly mismatch when only the other
  genome is on screen, and LD fetching it, are recorded in commit fb27110b40.
- Repeated getters across the two foundations are deliberate (ADR-041, ADR-073).
- Sibling regions still downloading after one fails are aborted by the next
  fetch.
- Merging `display-ui` into `display-kit`: the split enforces no MUI, held by
  `muiFree.test.ts`.
