---
name: display-pipeline
description: How does a display fetch, upload and draw a track — the mixin stacks, the fetch autoruns, rpcProps and gpuProps, the render lifecycle, readiness and SVG export — and which rules there fail silently? Read before touching a display or its data flow.
kind: spec
---

# The display pipeline

The rules along the path a track takes from an adapter to pixels.
Every rule is stated flat in [What not to do](#what-not-to-do) and argued in a
section below or in the reference doc it links.

## Overview

worker: adapter → features (absolute uint32 bp) → RPC → main: `model.rpcDataMap`
(observable) → upload autorun on data change → GPU buffers (HAL: WebGPU → WebGL2
→ Canvas2D) → render autorun on any visible change → `<canvas>`. SVG export
reuses the same Canvas2D draw fn, never the shader. Drawing to a canvas is
itself a choice: circular view's `ChordVariantDisplay` is SVG on both paths.

## What not to do

Nearly all of these fail silently. A rule a lint, type or test already fails on
leaves the list. `website/scripts/check-architecture-checklist.ts` fails an
entry that links nothing, and a section this index never points at unless
`STATES_NO_RULES` declares it.

### State, config and composition

- Don't add an MST property where a config slot would do, and don't write a slot
  name onto a *session* display node, which drops it. See [where a display's
  state lives](../ARCHITECTURE.md#where-a-displays-state-lives).
- Don't declare a retired setting name anywhere but the config schema's
  `retired` map, the one place all four doors read. See [where a display's
  state lives](../ARCHITECTURE.md#where-a-displays-state-lives).
- Don't re-implement a cross-cutting mixin's policy (scroll clamp, grow-mode
  height, score axis) in a display; override its hook. See [Cross-cutting
  mixins](#cross-cutting-mixins-orthogonal-to-the-fetch-foundation).
- Don't chain to `super` in a display's own `afterAttach`: the MST fork
  auto-chains it, so every fetch autorun installs twice. See [the
  pattern](#rpcprops--gpuprops-pattern).

### Fetch

- Don't put a fetch result (`cellData`, `samplePloidy`) in `rpcProps()`; it
  loops. See [the trap](FETCH_KEYS.md#rpcprops-loop-trap-and-how-to-break-it).
- Don't let a per-frame viewport value reach `gpuProps()`, which re-encodes
  every cached region per frame. See [what each tier
  costs](FETCH_KEYS.md#what-each-tier-costs-when-it-moves-and-who-is-zoom-sensitive).
- Don't read a "go again" signal (`reloadCounter`) under a fetch gate, and don't
  return early from `fetchNeeded` without a wake path. See [the trigger
  list](FETCH_KEYS.md#the-global-fetch-trigger-list-must-be-read-unconditionally).
- Don't give a new fetch installer its first run at the install call, and don't
  leave anything downstream correct only because the fetch is slower. See [the
  fetch skeleton](FETCH_KEYS.md#the-fetch-skeleton-one-latest-wins-machine-one-phase-contract).
- Don't measure bytes anywhere but in the feature RPC (`gateEnabled`,
  `byteLimit`). See
  [REGION_TOO_LARGE.md](REGION_TOO_LARGE.md).
- Don't build a worker config payload by subtracting from a snapshot; pick the
  slots it reads. See [pick the
  payload](FETCH_KEYS.md#pick-the-payload-out-of-the-snapshot-never-subtract-from-it).
- Don't pass `sequenceAdapter`; name the genome in `assemblyName`. See [the
  reference](REFNAME_NAMESPACES.md#the-reference-is-part-of-the-adapters-identity).
- Don't override `adapterConfig` to annotate it, which forks the adapter cache.
  See [structural args](FETCH_KEYS.md#structural-args-stay-out-of-rpcprops).
- Don't send row order to the worker. See [row
  order](FETCH_KEYS.md#row-order-is-not-a-fetch-input).
- Don't write a `zoomFetchArgs` that reads no observable, spell a second tier as
  a `zoomFetchArgs` field (a coarse tier is `CoarseTierMixin`), or restate the
  zoom tier in a second derivation. See [per-region
  zoom-staleness](FETCH_KEYS.md#per-region-zoom-staleness).

### Upload and render

- Don't put upload or render logic in a React effect; it belongs in the autorun
  pair `installUpload` installs. See [GPU
  rendering](#gpu-rendering-architecture).
- Don't destructure model methods, use `useMemo` for observable-dependent
  values, or redefine the slot mixin's volatiles and actions (`canvasDrawn`,
  `renderError` and the rest)
  ([GPU_RENDERING.md](GPU_RENDERING.md)).
- Don't mutate per-region values in place, fold a scalar into a per-instance
  array, or fold cheap work into an expensive derived map. See [derived region
  maps](FETCH_KEYS.md#gpuprops-and-derived-region-maps--re-upload-without-refetch).
- Don't build a per-region map with a bare `observable.map`; use
  `regionDataMap()`
  ([ADR-060](../architecture-decision-records/adr-060-region-data-maps-are-shallow-observable.md)).
- Don't key a shared backend by a list index, size a shared canvas from its
  displays, or skip its render tick when nothing draws. See [a canvas the
  container owns](#a-canvas-the-container-owns) and [the empty
  frame](#the-empty-frame-is-load-bearing).
- Don't compose another display's shell into a band; compose its pipeline. See
  [a band consumes the pipeline](#a-band-consumes-the-pipeline).
- Don't make a renderer the owner of per-region data. See [renderers stay
  stateless](GPU_RENDERING.md#renderers-stay-stateless).

### Chrome, readiness and export

- Don't leave a resting state that never fetches non-terminal: it must reach
  `error`, `regionTooLarge`, `fetchCanceled` or `fetchInert`, the same set the
  loading overlay reads, or the export hangs. See [SVG export](#svg-export).
- Don't ask readiness from a view's raw `bodyMounted`; ask
  `effectiveBodyMounted`. See [VIEW_INIT.md § a nested view's
  `bodyMounted`](VIEW_INIT.md#a-nested-views-bodymounted-reads-true-while-it-is-out-of-the-dom).
- Don't unmount a container's own subtree while it holds a pointer
  measurement. See [terminal
  states](DISPLAYCHROME.md#terminal-states-early-return-their-own-root).
- Don't stage theme-derived colors in a volatile an effect pushes in; derive
  them in a getter over `session.palette`. See [theme-derived render
  inputs](FETCH_KEYS.md#theme-derived-render-inputs-are-session-getters-not-pushed-volatiles).
- Don't store a hover without clearing it on viewport change, or publish it
  under any name but `hoveredFeature`. See [a stored
  hover](#a-stored-hover-is-a-volatile-the-viewport-can-invalidate).

### Backends

- Don't diverge the two render backends, port a Canvas2D AA compensation into a
  `.slang`, or leave a per-instance vertex budget without the input range it
  covers. See [keeping the two backends in
  parity](GPU_RENDERING.md#keeping-the-two-backends-in-parity).

## Display stacks

Linear-genome-view displays are built from a small set of **foundation mixins**
on `BaseDisplay`. The table lists **composers, not inheritors**
(`LGVSyntenyDisplay` extends `LinearAlignmentsDisplay`).

<!-- BEGIN GENERATED DISPLAY_FOUNDATION_STACKS -->

_Generated by `pnpm autogen` — edit the source, not this block._

<!-- prettier-ignore -->
| Foundation (composed on `BaseDisplay`) | Composes | Displays |
| --- | --- | --- |
| `MultiRegionDisplayMixin()` | `RegionTooLargeMixin`, `RenderLifecycleMixin`, `FetchMixin` | `LinearAlignmentsDisplay`, `LinearFeatureBaseDisplay`, `LinearMafDisplay`, `LinearMarkDisplay`, `LinearReferenceSequenceDisplay`, `LinearScoreDisplay`, `LinearVariantDisplay`, `LinearWiggleDisplay` |
| `GlobalFetchMixin()` | `RegionTooLargeMixin`, `RenderLifecycleMixin`, `KeyedFetchMixin` | `LDTrackDisplay`, `LinearHicDisplay`, `MultiWaySyntenyDisplay` |
| `ComparativeFetchMixin()` | `KeyedFetchMixin` | `DotplotDisplay`, `LinearSyntenyDisplay` |

<!-- END GENERATED DISPLAY_FOUNDATION_STACKS -->

The first foundation installs its autoruns for every display that composes it;
on the other two each display installs its own (`installGlobalFetchAutorun` /
`installComparativeFetchAutorun`), over the same `installFetch` skeleton
([FETCH_KEYS.md](FETCH_KEYS.md)). The comparative shape is
[below](#a-canvas-the-container-owns). Circular view's `ChordVariantDisplay`
composes none of them.

### Cross-cutting mixins, orthogonal to the fetch foundation

Composing the mixin *is* the opt-in, so a display that should have one and
doesn't quietly does less. The generated table of mixins and their composers is
in [creating_display.md](../../website/docs/developer_guides/creating_display.md).
Most overridable hooks say "Overridable hook" in their JSDoc, and each has a
default that keeps working and does less. `fetchInert`, `awaitingDependentData`
and `dataSuperseded` are the ones an export hangs or lies on; `gateEnabled` left
false means no byte gate and no banner.

A composed model forgets its parts (`types.compose` keeps only the final name),
so "every display composing X must also Y" is a source-scanning test, the shape
of `packages/display-kit/src/reloadReachesCounter.test.ts`.

## A stored hover is a volatile the viewport can invalidate

Four things move or remove content under a stationary cursor with no pointer
event to show for it — zoom, `offsetPx`, the display's own `scrollTop`, and the
`regionTooLarge` banner replacing the subtree — so a hit held in a volatile goes
on naming what used to be there. Both LGV foundations install the clear
(`installClearHoverOnViewportChange`) for their families, and a storer outside
them owes its own (`installClearHoverOnSurfaceMove`, `@jbrowse/core/util`).
Publish the hit as `hoveredFeature`, `BaseDisplay`'s hook.

- **Derive** through `PointerHoverMixin` where the hit test is cheap: it stores
  the pointer and re-resolves `hoverHitAt` on every change, so nothing clears
  it. Pass `model.setPointer` as the chrome's `onPointerPosition`, and gate
  `hoverHitAt` while loading.
- **Store** through `StoredHoverMixin` where it is not, composed after
  `BaseDisplay`; it supplies `clearHoveredFeature`, which a display storing a hit
  any other way overrides. A volatile named `hoveredFeature` cannot instantiate
  over the base's computed.

## Data fetching pipeline

The four per-region autoruns are tabled in
[data_fetching.md](../../website/docs/developer_guides/data_fetching.md). Every
fetch runs on one latest-wins skeleton,
[`installFetch`](FETCH_KEYS.md#the-fetch-skeleton-one-latest-wins-machine-one-phase-contract).

## `rpcProps()` / `gpuProps()` pattern

MST view methods (not getters), so subclasses extend them via super-capture
(`const { rpcProps: superRpcProps } = self`).

| Method | Consumer | Invalidation route |
| --- | --- | --- |
| `rpcProps()` | `rpcManager.call(..., { ...self.rpcProps(), ... })` — RPC payload | The payload as a **value**, never the call: `settingsFetchInputs` moves — per-region, `SettingsInvalidate` supersedes the fetch; keyed families, `currentFetchKey` moves with it |
| `gpuProps()` | `buildSourceRenderData(data, self.gpuProps())` — encoder input | Upload callback reads it — re-encodes every cached region, main thread, no RPC |
| Derived region map | Upload callback iterates it in place of raw `rpcDataMap` | Upload autorun reads it — re-uploads without an RPC roundtrip |
| `renderState` | `backend.render(state)` per frame | Render callback reads it — repaint |

`rpcProps()` returns **user-controlled settings only**. Structural args
(`adapterConfig`, `region(s)`, `bpPerPx`, `signal`) are spread in at the RPC call
site, and `sessionId` is the first argument alone.

**`assertDisplayContract` catches a doubled installer at runtime**, reporting
through `contractReports`, which a production build keeps silent until armed: a
display that chains to `super` in its own `afterAttach`, or composes two fetch
foundations, installs every autorun twice. A **secondary** fetch on a display
whose foundation already installed the checks passes no `contract` and skips
them.

What each tier costs when it moves, and the traps: [FETCH_KEYS.md](FETCH_KEYS.md).

## GPU rendering architecture

A GPU display composes `RenderLifecycleMixin` and calls
`installUpload(self, backend, { cells, inputs, encode, render })` in its
`startRenderingBackend(backend)` action, which spawns an upload autorun and a
render autorun tied to the model's lifetime. React components are thin bridges.
The contract is [GPU_RENDERING.md](GPU_RENDERING.md), shaders are
[GPU_SHADERS.md](GPU_SHADERS.md), and the chrome around the canvas is
[DISPLAYCHROME.md](DISPLAYCHROME.md). `@jbrowse/render-core` is a leaf package
(**no** `@jbrowse/core`), so a third-party display can depend on it directly.

## A canvas the container owns

Synteny and dotplot displays compose `ComparativeFetchMixin` over
`KeyedFetchMixin` (ADR-105), and `RenderLifecycleMixin` sits above them, on the
dotplot view and on `LinearSyntenyViewHelper` per level.

- **Upload under `sharedBackendKey(self.id)`, never a list index**, which
  renumbers when a sibling is hidden, so the survivor's key names another
  display's bytes. Delete each departed key; a prune from one display's map wipes
  its siblings.
- **The owner lays the canvas out.** The band reserves `level.height` itself;
  sized from its displays it reserves 0px when it has none.
- **Nothing fetch-derived joins the tracked reads** (`currentFetchKey`,
  `reloadCounter`, `fetchCanceled`). A tracked `error` turns one failure into an
  unbounded retry loop, and without `reloadCounter` Retry is inert.
- A comparative cancel is durable until Retry, on purpose: the viewport is the
  fetch input, so clearing on a pan would un-cancel minutes-long RPCs.
- `settled` is published as `data-display-drawn`, a required prop on
  `RenderCanvas` (ADR-065).

### The empty frame is load-bearing

Nothing else repaints the canvas after a track is hidden, so this family's render
callback is unconditional: `renderState` is never `undefined`, an empty block list
is a real frame, `canRender` carries "not measured yet", and an empty view still
resolves `canvasDrawn` (`paintInert` is the other half).
`SharedCanvasHideTrack.test.tsx` holds it.

## A band consumes the pipeline

A strip showing what another display draws borrows that display's pipeline
(layout, fit, paint, pick over a payload), never its shell (model, config, fetch);
the shell composition was removed (~17k lines), since each child re-parsed the file
and needed config sync autoruns. The variant `records` band (ADR-254) is the model.

- **A setting that shows a band is not the band being active**: reserve one only
  when it can be filled.
- **The fit's probe and its commit pack through one builder**, or the fit
  overflows and the tallest bands lose every label.
- **The pick reads the rendered label flags**, since label overhang is in the hit
  box, and the export re-runs the composition rather than welding a painter to a
  label walk.
- The band and the plot write one hover slot, every band with a height slot drags
  through `dragBandHeight`, and a display-wide height with per-lane activation is
  summed per lane.

## SVG export

Every LGV display's `renderSvg.tsx` is one call — `renderDisplaySvg(model, opts,
XxxSvgBody)` — and paints via `paintLayer` at the `canvasWidth` the shell hands
it, **not** the on-screen width, which is `MultiRegionDisplayMixin`'s
`canvasWidthPx`.

**`awaitSvgReady`'s only bound is a half-hour backstop, so every resting state
that never fetches must be terminal**: it reaches `svgReady` through `error`,
`regionTooLarge`, `fetchCanceled` or `fetchInert`. The full contract is
[SVG_EXPORT.md](SVG_EXPORT.md).
