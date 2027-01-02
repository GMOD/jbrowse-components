---
name: displaychrome
description: How does the shared display chrome own loading, error and retry UI, and what must a new display or embedder honor? Read when touching status UI, readiness attributes or the retry path of a display.
kind: spec
---

# DisplayChrome — the shared display status chrome

The wrapper every GPU/Canvas2D-backed LGV display renders
(`packages/display-kit/src/DisplayChrome.tsx`). It owns `useRenderingBackend` and
all terminal-state UI, so a display cannot paint a canvas while skipping a
terminal state. It branches on one getter, `model.displayPhase`, whose precedence
(`renderError > tooLarge > error > canceled > loading > ready`) lives only in
`computeDisplayPhase` (`packages/render-core/src/displayPhase.ts`). Never
re-encode it as `&& !error && !regionTooLarge`.

## Shape

- **Replace vs overlay.** `renderError` and `tooLarge` replace the subtree
  (canvas unmounts, `backend.dispose()`); `error`, `canceled` and `loading` are
  overlays over a live canvas.
- **Only `loading` means work is outstanding.** Every other phase counts as
  finished for `AppReadyMarker`, `jb.waitReady` and the capture waits. The
  exception is a `tooLarge` banner about to be measured again
  (`gateRemeasurePending`), which `AppReadyMarker` holds `loading` for without
  taking the banner down.
  `canceled` is its own phase so a standing user cancel doesn't hold every
  readiness reader until Retry.
- **The activity phase is single-sourced** in `computeActivityPhase`, mapped by
  `foundationDisplayPhase`. Customize through the hooks `fetchInert`,
  `rendersCanvas` and `awaitingDependentData`, never by overriding
  `displayPhase`: an override restates every term and misses the next one added.
  `displayPhaseNotOverridden.test.ts` fails a plugin getter that wraps the LGV
  mapping.
- **Text and controls at a fixed place on the track draw through `FixedChrome`**,
  in the shared component that draws them (the axis, `GroupLabelChips`,
  `BandChipRow`), never by a display: under the LGV's region separators they are
  cut through, and only a view of several regions shows it. Marks placed by
  genome position, guide lines included, stay under with the plot.

### The render prop is the chrome's render

An observable read written inline in the render-prop child is tracked by
`DisplayChromeBase`, not the display's component, because `children({…})` runs
while the chrome builds its tree, so a read there re-renders the whole chrome.
Reads in the outer component are as bad: they rebuild the `DisplayChrome` element
on every change. Put only components in the render prop: nothing but JSX
elements and the destructured handle.

Hi-C and LD break the second rule on purpose: they read `canvasWidth` outside
for `style={{ width }}`, which changes on every pan or zoom frame while a region
edge is on screen (10 width changes, 10 chrome renders; 0 with the read moved
in). The fix that makes it unrepresentable, the chrome owning width, moves the
legend and corner chip from the content edge to the track edge on narrow
content and touches nine callers. Declined until a profile shows the cost.

## The pointer position is published, never held

Holding the position at chrome level would re-render the whole chrome per pixel
of cursor movement. The chrome exposes `mouseTracker`.

- **Read it in the body** with `useMouseState(mouseTracker)`, in the smallest
  component that draws the cursor-following thing (display-ui's `PointerLayer`).
  Pass the tracker down, never the position. Only a drag's anchors may live in
  React state (maf's rubberband corners).
- **Hover that should end when the pointer leaves goes through
  `onPointerPosition`.** It gets `undefined` for the three exits `mouseleave`
  cannot report: a banner replacing the container, a context menu closing, and
  the pointer crossing onto a portalled overlay (legend, corner chip, error
  bar), which is still the chrome's React child. A hover written from a
  handler the caller binds on the chrome freezes over those.
- **A display whose canvas shares the chrome with clickable overlays binds
  hover on the canvas.** The feature display's floating labels answer their own
  hover, so its canvas hit-tests only while the pointer is on the canvas
  element, whose own `mouseleave` fires for every crossing but one
  (`useCoalescedPointer`; the pileup binds the same way). The one is a banner
  unmounting the canvas under the cursor, so both also clear on
  `onPointerPosition(undefined)`. Only the chrome's side is pinned
  (`DisplayChrome.test.tsx`): a component harness per display to pin a
  four-line callback was declined. Hit-testing the container position there
  would light the feature under a label.

- **The two families answer hover during a load differently on purpose.** A
  per-region display keeps hit-testing its loaded blocks; a global display
  replaces its whole frame and answers no hit while `isLoadingOrCanceled`. A new
  global display owes that term.

## The retry contract

`DisplayErrorBar`'s only action is `model.reload()`, so every state that can raise
the error bar must be one `reload()` undoes. `FetchMixin.reload` does the three
writes every retry owes (clear the error, clear the durable cancel, bump
`reloadCounter`); each foundation chains it and adds its own invalidation.
`makeRetryContractCheck` catches a dead Retry. It cannot see a secondary fetch,
which passes no `contract`. Three shapes have failed it: a gate `reload()` does not
clear (the loaded signature, `GlobalFetchMixin.reload()`), work `reload()` never
re-runs (HiC's header read tracks `reloadCounter`), and a phase that unmounts the
affordance (`computeActivityPhase` reads `fetchCanceled`).

When adding a display, raise each error it can produce, press retry, and confirm
it leaves that state. Cancel counts.

**No display bypasses the chrome.** `LinearGenomeView` renders `ViewLoadingScreen`
for the whole of `showLoading`, so a display needs no `!view.initialized` early
return. Watch for destructuring a throwing getter beside the flag that gates it
(`const { initialized, width } = view` evaluates `width` first).

## One element per display: testid, id, phase, drawn

`data-testid` (the display type's base name, never mutated), `data-display-id`,
`data-display-drawn` (first paint) and `data-display-phase` (finished unless
`loading`) are four attributes on one element (ADR-065). "This type, painted" is
`displayPainted(base)` from `@jbrowse/capture`, or `findDisplayPainted` in jest.

- **The readiness gate is `painted`, not `canvasDrawn`.** `painted`
  (`RenderLifecycleMixin`) is `(canvasDrawn && !paintSuperseded) || !rendersCanvas
  || paintInert`. With either escape missing, `PENDING_DISPLAYS`
  (`[data-display-drawn="false"]`) burns every capture wait's full timeout, and
  the wait swallows its own failure. A display with no `RenderLifecycleMixin`
  declares its own `painted`.
- **The four sites spell the attributes by hand, and a helper was declined**:
  they publish different subsets on purpose, and
  `scripts/readinessContract.test.ts` greps the source spellings.
- **Changing a readiness selector: ask which test system depends on which shape.**
  Website specs and cypress use the static bases, puppeteer uses `display-${id}`,
  only jest asserts co-location.

### Wait signals

**Do not** wait on `LoadingOverlay` text: it is the status message while one is
set, it changes per phase, and an embedder's overlay set words its own.

- `data-testid="loading-overlay"` **absent** → data finished **fetching**
  (`waitForLoadingToComplete`). `waitForDataLoaded` waits instead for
  capture's `waitForAppSettled`, and throws when it times out.
- `data-display-drawn="true"` → canvas finished **painting**. Don't hand-write the
  conjunction: `displayPainted(base)` / `displaySettled(base)` from
  `@jbrowse/capture`, `findDisplayPainted` / `findAnyDisplayPainted` in jest, which
  report which half failed.
- **A figure gates on a data-derived DOM signal**, such as the color legend,
  which exists only once data is binned (`readySelector:
  '[data-testid="floating-legend"]'`). A `readySelector` waits with puppeteer's
  `waitForSelector({visible:true})`, so `displayPainted('<name>-display')` fails
  it: a GPU display paints into a `position:absolute` canvas, leaving the
  DisplayChrome element 0 px tall. Pick a drawn element.

## The bring-your-own seams

Everything lives in `@jbrowse/display-ui`, which declares no `@mui/*` dependency;
that edge is the guarantee. `@jbrowse/display-kit` holds the Material bindings,
and `@jbrowse/plugin-linear-genome-view` re-exports the package. Both seams default to `undefined`,
so a display outside any provider (unit tests, SVG export) keeps JBrowse's own
look.

| what | provider | plain set | rendered by |
| --- | --- | --- | --- |
| the `displayPhase` states | `DisplayUIProvider` `overlays` | `plainChromeOverlays` | `DisplayChromeBase` |
| the bottom-right ambient controls | `DisplayUIProvider` `trackControl` | `plainTrackControl` | each display's own body |

- **An overlay takes plain props, never the display model.** `chromeOverlaySlots.tsx`
  reads the model, one observer per overlay so a status tick re-renders only
  its slot, and states the rules every set used to copy: a byte-gate error gets
  no `onRetry` (`errorRetry`, which a circular ring's arc text asks too), every
  callback checks `isLiveModel` first, and a lost GPU context gets
  `gpuFallback`. A rule an overlay set would otherwise repeat goes in a slot.

- **The view's own states are not a seam.** `loading`, `error` and `ready` are
  plain getters. An embedder writing `view.ready ? tracks : null` turns a 404 on a
  sequence file into a silent empty box. Read `error` before `loading`.
- **`session.snackbarMessages` is the quietest channel.** `showTrack` on an
  unresolvable id, `addSessionTrackConf` on an invalid config and a failed
  `init.loc` report there and throw nothing.
- **Colors are not a seam.** A display reads `usePalette()`. `SessionPaletteProvider`
  also feeds the theme shipped to the worker that bakes feature labels;
  `PaletteProvider` alone leaves baked labels in the old mode.
- **A third seam for the tooltip was rejected**: reach for the palette first.
- **The default chrome stays Material, declined as toolkit-free with Material
  mounted at each app root**: the binding is about 6.6 KB gzip
  (`scripts/chromeBundleSizes.json`), and a forgotten provider becomes a silent
  change of look.
- **No build-your-own example sits on `DisplayChromeBase`**: the demo site's
  sparsest page loads about 464 KB gzip with `@mui/material` on its eager floor
  from the product package, so the example would save about 1.4% and remove no
  Material module. `muiFree.test.ts` already fails if the base reaches `@mui/*`.

## Terminal states early-return their own root

`renderError` and `tooLarge` return early in `DisplayChromeBase`, so the caller's
`className`/`ref`/mouse handlers are absent in those states. The unmount fires
`canvasRef(null)`, `backend.dispose()` and `stopRenderingBackend()`; force-load
re-inits through the callback ref. The pointer measurement is cleared on the
transition: `mouseleave` cannot fire on an element unmounted under the cursor, so
without `handleMouseLeave()` the tracker keeps publishing the position from when
the banner went up, and the body reads it on its first render after Force load or
Retry.
