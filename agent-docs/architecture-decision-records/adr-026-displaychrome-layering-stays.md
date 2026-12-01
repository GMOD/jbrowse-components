---
status: Accepted
summary: "DisplayChrome's layering stays — the split maps to concern boundaries"
---

# ADR-026: DisplayChrome's layering stays — the split maps to concern boundaries, not accidental indirection

## Status

Accepted. The chrome is `packages/display-kit/src/DisplayChrome.tsx`
([DISPLAYCHROME.md](../reference/DISPLAYCHROME.md)); readiness is
[ADR-065](adr-065-display-readiness-selectors.md)'s `data-display-drawn`.

## Context

An audit pressure-tested the GPU-display stack: `useRenderingBackend` (the
React canvas lifecycle), `RenderLifecycleMixin` (observable draw-loop state and
the upload and render autoruns), each display's `startRenderingBackend`, and
`DisplayChrome` (the backend hook, the terminal-state overlays, the positioned
container). It found no leak, and the refactors below are recorded so they are
not re-argued.

## Decision

Keep the layers.

- **Render-lifecycle state is model-side.** `displayPhase` joins render state
  with fetch state, and fetch state is irreducibly MST. The autoruns live there
  too: they read the model's getters and survive a context-loss backend swap
  without a React remount.
- **DisplayChrome owns the container.** Its overlays are positioned against the
  same relative ancestor as the canvas.
- **A canvas stays mounted while its backend context is live.** A display may
  unmount it in a terminal state only through a full `stopRenderingBackend` →
  `startRenderingBackend` cycle, which the chrome's early return is. A canvas
  shared by several displays (dotplot, synteny) stays mounted through an error
  and the error overlays it, so it must be keyed (`RenderCanvas`).

## Rejected alternatives

- **A discriminated union where `canvasRef` exists only without an error.** The
  two are not exclusive: the shared-canvas views keep the canvas under their
  error overlay, so they would have to drop it or opt out of the hook.
- **The body owns its div and the chrome draws overlays around it.** The
  overlays must share the canvas's relative container.
- **`canvasRef` through context rather than a render prop.** The property that
  matters, that the wrapper owns the hook, is the same either way; context
  trades an explicit handoff for a hidden dependency across ten displays, to
  delete about three prop hops. A bare hook returning `canvasRef` is worse: it
  lets a display forget a terminal state.
- **The upload and render autoruns in a component `useEffect`.** It re-runs the
  draw loop on remount and moves the context-loss machinery into dep arrays.
- **Convention-named `uploadFrame`/`renderFrame` instead of
  `startRenderingBackend`.** Its body is the display's draw logic, not a shim.
- **One derived type for `ChromeModel`, the lifecycle model and canvas's
  hand-rolled interface.** The last dodges a `lazy()` circular type, and drift
  fails at compile time.

## Consequences

- `useRenderer` and `useRenderingBackend` are one hook, tested against a plain
  object model.
- `renderTick` stays: MobX cannot express "re-fire on A's effect when A leaves
  my deps unchanged".
