---
name: gpu-portability
description: What does a GPU guarantee beyond the machines we measured — MSAA target size, and the 16-context WebGL2 ceiling with the software-rendering ladder?
kind: spec
---

# GPU portability: what is guaranteed, and what is one laptop

Most GPU numbers this repo records come from one integrated-GPU machine
([ARCHITECTURAL_LIMITS.md](ARCHITECTURAL_LIMITS.md) says so per entry). This doc
covers what holds on hardware we have never seen. Check spec floors against
current spec text before resting a decision on one, because WebGPU has renamed
limits.

## The number that generalizes badly: MSAA target size

The target is canvas area x dpr² x 4 samples x 4 bytes, and `getDpr()` caps at
`MAX_DPR = 2`, so a retina panel costs up to 4x for the same CSS box. The
session counts none of this memory.

## The WebGL2 context budget

**A page gets 16 live WebGL2 contexts.** The 17th evicts one,
`useRenderingBackend` re-acquires, that eviction evicts another, and the cascade
wedges the main thread rather than degrading. One display owns one context
(`WebGL2Hal` takes its own `getContext('webgl2')`, no pooling), so the budget is
a budget of open GPU tracks.

### Software rendering: Canvas2D wins, and the ladder steps around WebGL2

Per scroll pass, 12 views x 3 tracks, Canvas2D is ~25x cheaper than WebGL under
software rendering and ~2x dearer on a real GPU. The cost is shader compilation
on a CPU rasterizer, and it holds with no churn: one view, three tracks already
produces multi-second tasks on WebGL2
(`node browser-tests/workspaces-freeze-stress.ts --views=1 --tracks=3`). Track
count compounds it: under software rendering, scroll-zoom painted frames fell
from 435 to 107 going from 8 to 28 tracks, with 18 context losses.

So `createGpuHal` steps over the WebGL2 rung when the rasterizer is software and
nothing was pinned; the comment there has the numbers. It is not a
`setGpuOverride`, which means "a human asked for this" — spending it on an app
decision would leave the About widget and bug reports unable to tell the two
apart.

**A pin in a URL goes in the hash when the hash holds params.** `paramLocation`
(`packages/app-core/src/queryParams.ts`) reads the hash or the search, never
both, so `?renderer=webgl` beside `#config=…` is never read. WebGL2 under
headless Chrome also needs `--enable-unsafe-swiftshader --use-angle=swiftshader`.
Read `globalThis.__jbrowseRenderCoreGpuDeviceV1.builtRenderer` off the page
before calling a capture a GPU check.

**SwiftShader truncates huge quads.** A 10-50 Mbp dotplot segment at 50 px/bp
(a quad ~5e8 px long) drew as a ~10 px stub under SwiftShader both before and
after a precision fix, while headless Chrome on the real GPU
(`--use-gl=angle --use-angle=gl-egl --ignore-gpu-blocklist`) drew the whole
line, within 0.05 px of Canvas2D. That is the rasterizer, not float32: judge a
shader precision fix on the real GPU against Canvas2D at the same view, and
answer the arithmetic question with the compiled shader
([SHADER_JS_CODEGEN.md](SHADER_JS_CODEGEN.md) §"Probing one function in real
float32").

**On ada's RTX A6000, headless Chrome through ANGLE's gl-egl drops whole draws
at random** (35 of 50 loads of the two-line `marks_line` track). Take a line or
wiggle picture there from SwiftShader, or require several loads to agree.

**A pin always wins, because two consumers render on SwiftShader:**

- **The cross-backend gate.** Headless Chrome is SwiftShader with or without
  `--swiftshader` ([CROSS_BACKEND_GATE.md](CROSS_BACKEND_GATE.md)), so an
  unpinned gate would compare canvas2d with canvas2d and pass. `appendGpuParam`
  (`browser-tests/helpers.ts`) sets `renderer=` on every run from
  `snapshotConfig.backend`.
- **The figure corpus.** `pinRenderer` in `website/scripts/screenshot-ready.ts`
  is the one place to move it between backends. Pinning in `sessionSpec` instead
  forces WebGL on the website's gallery links, since `gen-live-links.ts` reads
  the same builder. The mode table in `screenshot-modes.ts` sends an embedded
  spec to its harness (pinned through `setGpuOverride`) and a url spec to
  `renderUrlSpecToTemp`, whose `captureStage` re-enters `captureUrl` per stage;
  enumerate both paths before touching the pin.

### Fixes measured and eliminated

Layout write amplification, releasing the context on dispose (`loseContext()`),
dropping the eager COMPILE_STATUS / LINK_STATUS queries, and hysteresis on the
mount band each measured as no help: acquiring a context costs, holding one
costs against the ceiling. What remains is structural: pool contexts, share one
across displays, or WebGPU. Track-level mount/release is the cheap version.
