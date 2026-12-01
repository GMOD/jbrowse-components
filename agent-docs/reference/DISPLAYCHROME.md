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
  finished for `AppReadyMarker`, `jb.waitReady` and the capture waits.
  `canceled` is its own phase so a standing user cancel doesn't hold every
  readiness reader until Retry.
- **The activity phase is single-sourced** in `computeActivityPhase`, mapped by
  `foundationDisplayPhase`. Customize through the hooks `fetchInert`,
  `rendersCanvas` and `awaitingDependentData`, never by overriding
  `displayPhase`: an override restates every term and misses the next one added.
  `displayPhaseNotOverridden.test.ts` fails a plugin getter that wraps the LGV
  mapping.
- **Status while `ready`** (work with no fetch behind it) renders as the corner
  chip through the display's `setStatusMessage`; add no phase.

### The render prop is the chrome's render

An observable read written inline in the render-prop child is tracked by
`DisplayChromeBase`, not the display's component, because `children({…})` runs
while the chrome builds its tree, so a read there re-renders the whole chrome.
Reads in the outer component are as bad: they rebuild the `DisplayChrome` element
on every change. Put only components in the render prop: nothing but JSX
elements and the destructured handle.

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
  element, whose own `mouseleave` fires for every crossing
  (`useCoalescedPointer`; the pileup binds the same way). Hit-testing the
  container position there would light the feature under a label.
- **The two families answer hover during a load differently on purpose.** A
  per-region display keeps hit-testing its loaded blocks; a global display
  replaces its whole frame and answers no hit while `isLoadingOrCanceled`. A new
  global display owes that term.

## The retry contract

`DisplayErrorBar`'s only action is `model.reload()`, so every state that can raise
the error bar must be one `reload()` undoes. `FetchMixin.reload` does the three
writes every retry owes (clear the error, clear the durable cancel, bump
`reloadCounter`); each foundation chains it and adds its own invalidation.
The dev-only check that catches a dead Retry is in
[DISPLAY_KIT.md](DISPLAY_KIT.md#contract-checks). Three shapes have failed it:

- **A gate `reload()` does not clear.** A fetch that declines while data is
  current needs the loaded signature dropped too (`GlobalFetchMixin.reload()`).
  Gates on committed state are declared as `installFetch`'s `fetchKey`. A
  secondary fetch passes no `contract` (one ledger per node), so the check
  cannot see it.
- **Work `reload()` never re-runs.** HiC's header read runs from an autorun
  tracking `reloadCounter` (`LinearHicDisplay/infoFetchFailure.test.ts`).
- **A phase that unmounts the affordance.** `cancelFetchByUser` aborts
  synchronously, so a phase reading bare `isLoading` falls to `ready` and the
  overlay carrying Retry unmounts; `computeActivityPhase` reads `fetchCanceled`.

When adding a display, raise each error it can produce, press retry, and confirm
it leaves that state. Cancel counts.

**No display bypasses the chrome.** `LinearGenomeView` renders `ViewLoadingScreen`
for the whole of `showLoading`, so a display needs no `!view.initialized` early
return. Watch for destructuring a throwing getter beside the flag that gates it
(`const { initialized, width } = view` evaluates `width` first).

## One element per display: testid, id, phase, drawn

Every LGV display emits one chrome element with four orthogonal attributes:

| attribute | value | answers |
| --- | --- | --- |
| `data-testid` | the display type's base name, never mutated | which KIND of display |
| `data-display-id` | `configuration.displayId` | WHICH display |
| `data-display-drawn` | `true` / `false` | has it painted (FIRST paint) |
| `data-display-phase` | `ready` / `loading` / `error` / `canceled`, and `tooLarge` / `renderError` on the banner's own root | is it FINISHED (all but `loading`) |

[ADR-065](../architecture-decision-records/adr-065-display-readiness-selectors.md)
deleted the mutating `-done` suffix. "This display type, painted" is a
conjunction written once: `displayPainted(base)` from `@jbrowse/capture` for a
selector string, `findDisplayPainted` for jest and puppeteer waits.

- **The readiness gate is `painted`, not `canvasDrawn`.** `painted`
  (`RenderLifecycleMixin`) is `(canvasDrawn && !paintSuperseded) || !rendersCanvas
  || paintInert`. With either escape missing, `PENDING_DISPLAYS`
  (`[data-display-drawn="false"]`) burns every capture wait's full timeout, and
  the wait swallows its own failure. A display with no `RenderLifecycleMixin`
  declares its own `painted`.
- **Changing a readiness selector: ask which test system depends on which shape.**
  Website specs and cypress use the static bases, puppeteer uses `display-${id}`,
  only jest asserts co-location.

## The bring-your-own seams

Everything lives in `@jbrowse/display-ui`, which declares no `@mui/*` dependency;
that edge is the guarantee. `@jbrowse/display-kit` holds the Material bindings,
and `@jbrowse/plugin-linear-genome-view` re-exports the package. Both seams default to `undefined`,
so a display outside any provider (unit tests, SVG export) keeps JBrowse's own
look.

| what | provider | plain set | rendered by |
| --- | --- | --- | --- |
| the `displayPhase` states | `DisplayChromeOverlayProvider` | `plainChromeOverlays` | `DisplayChromeBase` |
| the bottom-right ambient controls | `TrackControlProvider` | `plainTrackControl` | each display's own body |

- **An overlay takes plain props, never the display model.** `chromeOverlaySlots.tsx`
  reads the model, one observer per overlay so a status tick re-renders only
  its slot, and states the two rules every set used to copy: a byte-gate error
  gets no `onRetry`, and every callback checks `isLiveModel` first. A rule an
  overlay set would otherwise repeat goes in a slot.

- **The view's own states are not a seam.** `loading`, `error` and `ready` are
  plain getters. An embedder writing `view.ready ? tracks : null` turns a 404 on a
  sequence file into a silent empty box. Read `error` before `loading`.
- **`session.snackbarMessages` is the quietest channel.** `showTrack` on an
  unresolvable id, `addSessionTrackConf` on an invalid config and a failed
  `init.loc` report there and throw nothing.
- **Colors are not a seam.** A display reads `usePalette()`. `SessionPaletteProvider`
  (`@jbrowse/core/ui/PaletteContext`) feeds both the React palette and the theme
  shipped to the worker that bakes feature labels; `PaletteProvider` alone leaves
  baked labels in the old mode.
- **A third seam for the tooltip was rejected.** `BaseTooltip` and `FloatingLegend`
  use `usePalette()` and plain elements. Reach for the palette before a fourth
  context; ask of any new component "does a stock display import it directly".

## Terminal states early-return their own root

`renderError` and `tooLarge` return early in `DisplayChromeBase`, so the caller's
`className`/`ref`/mouse handlers are absent in those states. The unmount fires
`canvasRef(null)`, `backend.dispose()` and `stopRenderingBackend()`; force-load
re-inits through the callback ref. The pointer measurement is cleared on the
transition: `mouseleave` cannot fire on an element unmounted under the cursor, so
without `handleMouseLeave()` the tracker keeps publishing the position from when
the banner went up, and the body reads it on its first render after Force load or
Retry.

Every chrome component is an inline `observer`, which the compiler leaves alone,
so none can memoize a MobX read on `model`'s stable identity
([COMPILER_TERNARY_FINDING.md](COMPILER_TERNARY_FINDING.md)).
