---
name: architectural-limits
description: Live register of the architecture's resource ceilings, accepted couplings, and correctness surfaces nothing mechanical protects, each with its mitigation and retire condition. Read before scaling work, or when a symptom looks like a ceiling.
kind: spec
---

# Architectural limits and weak points

Where the architecture stops working and why we accepted that. Delete an entry
when its retire condition is met.

---

## GPU / rendering

Every GPU figure here came off one machine (Intel UHD 630) unless stated. Check
spec floors against current spec text before resting a decision on one.

### The WebGL2 context budget

**Status:** Mitigated at the view level; the root cause is WebGL2.

A page gets 16 live WebGL2 contexts and `WebGL2Hal` takes one per display canvas
with no pooling, so a single ordinary LGV can reach the budget. The 17th evicts
one, `useRenderingBackend` re-acquires, that evicts another, and the cascade
wedges the main thread. WebGPU shares one device and has no per-canvas cap.

- **View-level lazy mount** (`useViewVisibility`) unmounts an off-screen view's
  GPU subtree; a multi-panel workspace with every panel on screen gets nothing.
- **Bounded auto-recovery** in `useRenderingBackend` spends a windowed
  `RecoveryBudget`; `reset` runs only on a genuine `webglcontextrestored` or a
  manual Retry.
- **Under software rendering Canvas2D is ~25x cheaper than WebGL** per scroll pass
  (12 views x 3 tracks) and ~2x dearer on a real GPU; one view with three tracks
  already makes multi-second tasks. So `createGpuHal` steps over WebGL2 on a
  software rasterizer when nothing is pinned. A pin always wins, because the
  cross-backend gate (`appendGpuParam`) and the figure corpus (`pinRenderer`)
  render on SwiftShader on purpose.
- Measured as no help: `loseContext()` on dispose, dropping the eager status
  queries, hysteresis on the mount band, layout write amplification. What remains
  is pooling or sharing contexts, or track-level mount/release.

**Retire when** WebGL2 retires or track-level mount/release lands.

### Judging a GPU picture on software or headless rendering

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

### No session-level GPU memory budget

**Status:** Accepted. Limit checks are per buffer and per texture, so OOM is
reportable, not preventable. **WebGL2 is the stricter HAL**: it refuses past
`MAX_VERTEX_BUFFER_BYTES` (256 MiB) where WebGPU uses the adapter maximum, so a
region can banner on WebGL2 and render on WebGPU.

### The MSAA target is the largest per-display allocation, and nothing counts it

**Status:** Open on size. `WebGPUHal` holds one 4x MSAA color attachment per
display, sized to the canvas and independent of the data (canvas area x dpr² x 16 bytes,
79.2 MiB for one track dragged to 4100px). Mesa's drivers make it resident and do not return it after
`destroy()` (`scripts/gpu-pixels/probe-msaa-residency.ts`). Which displays draw
at one sample:
[ADR-283](../architecture-decision-records/adr-283-each-display-chooses-its-msaa-sample-count.md).
A `union` pass holds a second canvas-sized layer (ADR-273), also uncounted.

### The uniform ring drops a write past 2048 slots

**Status:** Accepted on the cap.

`WebGPUHal` gives each display a uniform ring that starts at
`INITIAL_UNIFORM_SLOTS` and doubles mid-frame. **Past `MAX_UNIFORM_SLOTS` a write
is dropped and its draws read another batch's uniforms, with no error**;
`UNIFORM_SLOT_WARN_AT` warns at half. Six alignments tracks used 4 of 2048
(`probe-uniform-ring.ts`).

**Retire when** a frame's write count is bounded below the cap by construction,
or reaching the cap fails loudly.

### A uniform write binds to its draws by adjacency, and the HALs mean different things by it

**Status:** Accepted, latent.

`WebGL2Hal.writeUniforms` writes a UBO immediately; `WebGPUHal.writeUniforms`
stages a ring slot and `drawPass` binds the most recent one. A renderer that
batched its writes and then drew would be correct on Canvas2D and WebGL2 and
silently wrong on WebGPU, and the cross-backend gate cannot see it.
`MockHal.uniformsOf(draw)` (`mockHal.test.ts`) lets a unit test pin writes to
draws.

**Retire when** `writeUniforms` returns a slot token that `drawPass` takes.

### A canvas past the backing-store caps draws at reduced resolution

**Status:** Mitigated; kept because the trap recurs.

`canvasAxis` (`canvas2dUtils.ts`) caps a backing store at `MAX_CANVAS_DIM_PX`
per axis, so an oversized canvas cannot throw `InvalidStateError`. Display
height is user-dragged with no maximum, and the resize handle's double-click
grows a track to its whole content.

- **Chrome shrinks a WebGL drawing buffer resized past 7680x4320 px of area**
  and leaves `canvas.width/height` at the requested size. A canvas sized before
  `getContext` escapes the cap, so a repro that does that shows no shrink.
  `WebGL2Hal.resize` therefore reports the scale from
  the drawing buffer. Capping area for every backend was tried and dropped: it
  cost WebGPU and Canvas2D resolution they never lacked, below 1 device px per
  CSS px on windows past ~4050 CSS px.
- **Every device-px rect derives from the reported scale** (`clipBlock`,
  `devicePxBand`, `clip.pxW`, `clip.scaleX`), and Canvas2D painters and hit tests
  snap to `backingScale`. SVG export snaps to whole CSS px. A shader that rebuilds
  device px from the dpr breaks this; the variant matrix did, and painted 0.2% of
  its columns on a shrunk buffer.
- A DOM overlay lands on the device grid when its offset from the canvas is whole
  device px (`RowSeparatorLines` with `dpr`).

`getDpr()` caps at `MAX_DPR`. **Reading the global `devicePixelRatio` directly
re-opens the split.** Two sites diverge on purpose: `createSvgRasterCanvas`
rasterizes at 2x, smaller past 2^28 px of area or 32767 px on an axis, and
analytics read the raw value. A display sizing a canvas to content bounds
it as MAF's `maxRowsHeight` does, so its rows stay legible.

---

## Correctness surfaces nothing mechanical protects

### Ordering is the contract

**Status:** Partly closed. **Don't state the length of the lists below anywhere
but the lists.**

One failure shape recurs: behavior depends on an order no type can see, and
getting it wrong is silent. **A declaration** (a name, a call, an argument order)
gets a `no-restricted-syntax` selector. **A state** true only at some moment of a
run must report itself at attach, as `makeSettingsLoopGuard` and
`assertDisplayContract` do. `assertDisplayContract` `console.error`s rather than
throws: an error escaping `afterAttach` makes the session loader drop the
display, hiding the violation.

**Production reports go through `@jbrowse/render-core/contractReports`**, silent
until armed (a `localhost` plugin, `localStorage.jbrowseDeveloperMode`, or
`configuration.preferences.developerMode`). Reports queue until a sink exists,
because MST attaches a display before its session. The checks with their own cost
(the figure's `MutationObserver`, `installUpload`'s payload walk) ask
`contractReportsOn()` and need the channel armed before mount.

**A test fails on any report.** `@jbrowse/display-kit/conformance/contractGate`,
installed by `config/jest/contractGate.js` here and by a plugin's own test
setup out of tree, fails the test that collected a `[jbrowse <family> contract]`
message. A test provoking one on
purpose reads it with `takeContractReports()`; a test that mocks `console.error`
leaves the gate entirely, which is why display harnesses silence only
`console.warn`. A report from a debounced autorun lands after its test returns
and fails the next one.

**Still silent:**

- **A fetch installer's triggers must be read above its gate**, since MobX
  rebuilds the dep set per run ([FETCH_KEYS.md](FETCH_KEYS.md) §"The global-fetch
  trigger list must be read unconditionally"). The exposure is a `prepare()` that
  returns `undefined` above a read only it makes.
- **An `installUpload` declares a narrow `inputs` getter, never `renderState`.**
  Too narrow fails visibly; too wide rebuilds identical buffers every frame of a
  height drag.
- **The comparative `reload()` gate conflates two declines** ("nothing to fetch"
  and "not ready"), so a Retry before either view initializes reads as a decline.
  `FetchMixin.fetchInert` and `installFetch`'s `fetchKey` are the seams.
- **A display that omits `rpcProps()` gets no settings invalidation.** That is
  correct for `LinearReferenceSequenceDisplay` and indistinguishable from an
  omission elsewhere.
