---
status: Accepted
summary: "Each embedded product ships an uncontrolled React component: its props are the initial values of a live engine and a `ref` is the handle to it"
---

# ADR-029: Managed embedded React components (uncontrolled, init-driven)

## Status

Accepted: `LinearGenomeView`, `CircularGenomeView` and `JBrowse`, beside the
`createViewState` primitive each wraps.

## Context

Embedding meant `createViewState`, a `useState` to hold it, and imperative calls
to drive it, which does not read as a React component.

## Decision

A managed component per product, **uncontrolled**: props are initial values, the
engine is built once, later prop changes are ignored, and a new assembly or
plugin set is a remount by React `key`. React owns the engine: an unmount, the
`key` swap included, destroys it with its workers (`useAsyncEngineLifecycle`).

- **Input** is one launch blob: the view's own `init`
  ([VIEW_INIT.md](../reference/VIEW_INIT.md)), or `views[]` for the multi-view
  app, so a blob round-trips through sessions and URL specs.
- **Output** is `onLocationChange`, `onFeatureSelect` and `onSessionChange`, the
  callbacks the `create*` functions take. They are the one exception to initial
  values: the latest render's are called (`useSessionObservers`).
- **A failed build** throws from render, for the host's error boundary, so there
  is no `onError` prop. The `create*` functions have one because no boundary
  reaches them.
- **The imperative handle** is a `ref` to the live engine.

## Rejected

- **A controlled component (`shownTracks: string[]` diffed each render).** The
  ids cannot carry per-track state; JBrowse's own track selector would be
  reverted unless the parent echoes every change; `navToLocString` is async and
  pan changes every frame; and the diff layer is new code with its own loops.
- **No imperative handle.** A search box or a variant table driving the view is
  the mainstream embed, and a full rewrite at the first such need is a cliff.

## Consequences

`init.tracks` only adds tracks; the component is not a track reconciler.
