---
name: cross-backend-gate
description: What does the blocking canvas2d-vs-GPU render gate cover, what can it not see, and how is a threshold override tested, and how is a GPU picture judged on software rendering? Read before widening CI_GATE_SUITES or adding an override.
audience: internal
kind: operations
---

# The cross-backend render gate

`crossBackendGate.ts` diffs the canvas2d and GPU renders of the same run, so it
is a correctness oracle needing no golden. The `cross_backend_gate` job in
`push.yml` runs `pnpm test:browser:gate:ci` (`--ci-gate`): it scopes to
`CI_GATE_SUITES`, forces remote data off and renders under swiftshader. The job
blocks.

**If a heavy full hand run flags a pair, re-run it scoped before believing it.**
A loaded `pnpm test:browser:gate` degrades captures, and a partial capture is a
fixed diff.

## The blank captures are the CAPTURE, not the render

An element or clipped screenshot shrinks the page to 1x1 for a moment, which an
IntersectionObserver reports as everything having scrolled away. The app's two
observers ask again instead (`viewportCollapsed`, `scrollPortCollapsed`), and a
new observer that unmounts or releases anything has to as well. In a
cross-origin iframe `rootBounds` is null, so the app cannot tell.

**Do not turn the canvas bytes into the capture.** `toDataURL` neither flattens
alpha nor sees DOM drawn over the canvas, while `el.screenshot()` composites
both; a recovered capture compared against the other backend's screenshot came
back 93% different. `assertCanvasHasContent` is the one place the backing store
stays authoritative, because it compares no bytes.

## Traps

- **The gate is blind to a bug both backends share.** A scene with no
  `snapshots.lock` entry passes as "Snapshot created" without comparing
  anything to a golden.
- **Being under the threshold is not agreement.** A pair at 1.99% under a 10%
  ceiling hid a real outline bug.
- **A hand-written canvas twin of a shader can disagree at .5 ties.** JS
  `Math.round(4.5)` is 5; GLSL `round()` at .5 is implementation-defined. Both
  sides spell a snap `floor(x + 0.5)`. ADR-051's codegen covers generated twins,
  not paired ones.

## The rasterizer test needs `--real-gpu`

Headless Chrome 160 launched with no GL flag has no WebGL2, and the page falls to
Canvas2D, so `runner.ts` passes the SwiftShader flags on every headless webgl run.
"Render it again without `--swiftshader`" therefore compares SwiftShader with
itself. `runner.ts --real-gpu` (`--use-gl=angle`) makes
the comparison real without `--headed`; `probe-renderer.ts` prints
`UNMASKED_RENDERER_WEBGL`. Pair it with `--drift-report`.

## Threshold overrides: an override is a claim, and claims are testable

`THRESHOLD_OVERRIDES` raises the ceiling for snapshot names matching a substring,
each with its reason beside it in the code. An antialiasing claim predicts the
drift moves when the rasterizer changes. Render the same build under
`--swiftshader` and `--real-gpu`:

- **identical to two decimals**: not rasterization. The backends draw different
  pixels and the ceiling is hiding a bug (`inversion-pbsim` hid two).
- **moves**: rasterization, and the entry does its job.

An entry needs a measured number from both runs. Re-run the audit after any
change to a shared draw path. An override whose pair falls under the default is
deleted, not lowered, and an override for drift nobody intends to fix is not an
override: record the finding here instead, as the per-base wall does.
`thresholdFor` takes the first substring match, so a specific entry sits above a
broader one.

One kind of entry fails that test on purpose: a display that draws at one
sample (`sampleCount: 1`) is hard-edged on the GPU by design, so its drift
against Canvas2D is identical under `--swiftshader` and `--real-gpu`. The
alignments display's `insert-size-orientation` entry is the only such entry
(1.68% on both, all at read ends and coverage-bar tops).

### What the gate cannot see: geometry on an already-antialiased edge

`comparePngBuffers` (`pngDiff.ts`) calls pixelmatch with its default, which
ignores anti-aliased pixels. On an edge already carrying an AA gradient, moved
pixels read as antialiasing and drop out: removing the GWAS bars'
`BAR_OVERDRAW_PX` moved 387 px by plain RGB compare and 2 at the gate's
settings. The gate is blind to small geometry on every analytic-coverage mark.
Measure such a change with pixelmatch over two captures or `probe-bar-top-aa.ts`.

**A shade-only change will not rebaseline under `-u`**: pixelmatch classifies
every changed pixel as AA, the suite passes, and `-u` never fires. Delete the
`.png` and let the run write a fresh one.

## The per-base wall: measured, and deliberately not gated

`perBaseLetter` disagrees by 16.4% at 37.9 bp/px under SwiftShader and a real GPU
alike, and `perBaseQuality` by 1.8%: Canvas2D blends overlapping cells where
`pileupCellX` snaps each to a whole column and the winner covers it. No scene
covers them, since an override that never comes down is the meaningless ceiling
the audit deletes.

## Judging a GPU picture on software or headless rendering

- **SwiftShader truncates huge quads**: a 10-50 Mbp dotplot segment at 50 px/bp
  drew as a ~10 px stub before and after a precision fix, while the real GPU
  (`--use-gl=angle --use-angle=gl-egl --ignore-gpu-blocklist`) drew the line.
- **On ada's RTX A6000, headless Chrome through gl-egl drops whole draws at
  random** (35 of 50 loads of `marks_line`). Take a line or wiggle picture there
  from SwiftShader, or require several loads to agree.
- WebGL2 under headless Chrome needs `--enable-unsafe-swiftshader
  --use-angle=swiftshader`. Read
  `globalThis.__jbrowseRenderCoreGpuDeviceV1.builtRenderer` before calling a
  capture a GPU check.
- **`?renderer=` goes in the hash when the hash holds params**: `paramLocation`
  reads the hash or the search, never both.
