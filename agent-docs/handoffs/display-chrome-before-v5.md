---
name: display-chrome-before-v5
description: "A DisplayChrome review landed its bug fixes and plugin-facing pins; what is left is one error bar per comparative canvas (visual, needs captures), three unpinned or unaudited pieces of chrome surface the v5.0.0 freeze commits to, and a short list of measured-but-unfixed re-renders."
---

# DisplayChrome before v5.0.0

Six reviewers went over the display chrome
([DISPLAYCHROME](../reference/DISPLAYCHROME.md)) on 2026-12-06. The fixes
landed as `59265391f5` through `71311a3d73`. The review plan, the first
reviewer's findings and the gate logs are in `~/jb-chrome-freeze-2026-12-06/`
(`chrome-plan.md`, `chrome-findings.md`).

Colin's rulings that day, which bind what follows:

- `DisplayChromeBase` stays an exported subpath. It is the Material-free entry
  a host writes its own display over, and having no in-tree user is not a
  reason to remove it.
- A change to what is on screen comes to him with before/after screenshots
  before it lands.

## Next

- **One error bar per shared comparative canvas.** Dotplot draws core's
  `ErrorBanner` per display (`DisplayStatusOverlays.tsx`) and synteny one
  combined banner (`LevelSyntenyCanvas.tsx`). Neither goes through the overlay
  seam, so a host's `ErrorBar` is never used there and a failed PAF gets no
  "Fix file location..." action (`fileFixAction`). The shape the design
  reviewer ruled: one status component in `synteny-core` taking the displays
  and the canvas's render error, drawing `RenderError` first, else one
  `ErrorBar` whose Retry reloads every errored display. `ErrorBar` is
  `position: absolute; top: 0`, so one bar per display overlaps. Two of three
  reviewers would wait for an embedder to ask. Visual: capture a dotplot and a
  synteny level in the error state before and after.
- **Several dotplot displays refetching at once stack their chips in one
  corner**, each in its own absolute box (`ComparativeFetchStatus.tsx`). One
  corner per view fixes it. Older than this thread.
- **Audit display-kit's `exports` map for chrome internals before the freeze.**
  Every subpath is served to plugins (`generateReExports.ts`), so
  `./chromeOverlaySlots`, `./DisplayContextMenu`, `./DisplayBackgroundProgress`
  and their neighbours are ABI today whether or not anyone meant them to be.
  Not started.
- **Two plugin-facing reads are still unpinned** in
  `externalDisplayReads.test.ts`: the axis host (`axes`, `canvasWidthPx`),
  whose type has no exported subpath, and `ConfigProblemsCorner`'s
  `CornerModel` (`cornerNotices`, `notices`, `openPlotForm`, `openPlotDialog`,
  `scrollableHeight`), which is unexported and read through a cast.
- **The chrome's div-prop passthrough is contract by comment only**:
  `className`, `ref` and handlers are absent in the two replacing phases
  (`renderError`, `tooLarge`). Put it in the prop type's JSDoc or narrow the
  passthrough.
- **The hover clear on a banner has no display-level test.** The chrome side is
  pinned (`DisplayChrome.test.tsx`); `FeatureComponent` and
  `AlignmentsDisplayComponent` have no component harness, so their
  `onPointerPosition` wiring is read-only verified.

## Measured, not fixed

A jest probe counted `DisplayChromeBase` renders (the reviewer's probes were
deleted; the method is a render counter in an observer around the chrome).

- **Hi-C and LD read `canvasWidth` in the outer component** to pass
  `style={{ width }}`. It is `host.totalWidthPx`, which changes on every pan or
  zoom frame while a region edge is on screen: 10 width changes, 10 chrome
  renders, 0 with the read in the body. The fix that makes it unrepresentable
  (the chrome owns width, `style` leaves its props) moves the legend and corner
  chip from the content edge to the track edge on narrow content, and touches
  nine callers. Declined as out of proportion; revisit only with a profile.
- **MAF passes `model.sidebarBounds` to `useDragSelection` at render**, a fresh
  object per frame of a tree-width drag.
- **`VariantDisplayComponent` reads `model.drawsGenotypeRows` inline in the
  render prop.** The flip also remounts the canvas, so the cost is nil, but the
  comment beside it says "the canvas stays" and it does not.

## Small corrections owed

- Two comments in `useRenderingBackend.ts` call a WebGPU device loss, a
  `webglcontextrestored` and a bfcache `pageshow` re-init invisible. Each bumps
  `contextVersion`, so `stopRenderingBackend` clears `canvasDrawn`: the phase
  reads `loading`, the scrim shows with no delay, and `data-display-drawn` is
  `false` until the first frame.
- `DisplayUIProvider`'s JSDoc names breakpoint-split-view's `overlayUtils` as a
  display rendered outside a provider. It mounts no chrome.
- The first pre-push autogen after `05aa916ad3` drops
  `./ui/GpuFallbackButton` from `packages/core/package.json`, because no
  subpath importer is left (dotplot and synteny reach it through the
  `@jbrowse/core/ui` barrel). `check-plugin-reads` passed with it gone on ada.

## Ruled out this round

Each was proposed by one reviewer and killed by evidence from another.

- **Deriving `paintInert` from `displayPhase`.** Over all 8,192 combinations of
  the phase inputs, the derivation without an explicit `viewportEmpty` term
  leaves `data-display-drawn` false forever on an empty viewport, and the one
  with it is no shorter than `foundationPaintInert`.
- **One "settled" attribute for `data-clustered` and
  `data-display-animating`.** The second is an absence wait, the first a
  positive wait one figure asked for; merged, "not requested" and "pending" read
  the same.
- **A toolkit-free default chrome with Material mounted at each app root.** The
  Material binding is about 6.6 KB gzip (`scripts/chromeBundleSizes.json`), and
  a forgotten provider becomes a silent change of look.
- **A build-your-own example on `DisplayChromeBase`.** The demo site's sparsest
  page loads about 464 KB gzip with `@mui/material` on its eager floor from the
  product package, so the example saves about 1.4% and removes no Material
  module. `muiFree.test.ts` already fails if the base reaches `@mui/*`.
- **Tightening `isLegendHost` to every required member.** The SVG export uses
  the guard on models with no legend actions, and `renderSvg.test.tsx` went red.
- **A `canceled` branch in the circular ring status.** Nothing in the circular
  view can cancel a ring's fetch.
- **A readiness-attribute helper.** The four sites publish different subsets on
  purpose, and `scripts/readinessContract.test.ts` greps the source spellings.
