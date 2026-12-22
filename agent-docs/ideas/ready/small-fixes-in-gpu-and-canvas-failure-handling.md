---
name: small-fixes-in-gpu-and-canvas-failure-handling
description: "Render-core faults that leave a blank or wrong canvas: WebGPU out-of-memory outside a frame goes unreported, draws past 2048 uniform slots use another block's range, a very long Canvas2D line vanishes, and the zoom-in banner does not clear on zoom."
---

# Small fixes in GPU and canvas failure handling

## WebGPU out of memory outside a frame reads as finished

Four 200 MiB regions on a device capped at 512 MiB report nothing to the
display, only to the console; reproduced with a test for buffers on Dawn's null
backend. From reading, the MSAA target goes the same way and leaves a blank
canvas marked drawn, with no banner or Retry. `createBuffer` and
`recreateMsaaTexture` in `webgpuHal.ts` run before `beginFrame` opens the only
`out-of-memory` scope: give them their own and report to `this.oom`. WebGL2 is
left to context loss on purpose.

## Past 2048 uniform slots, blocks draw at the wrong position

On WebGPU, a draft assembly with about 300 regions across the view and reads
grouped by a tag makes 2400 writes a frame, and the rightmost blocks then use
the last range written, with only a `console.error`. The write counts were
reproduced with a test; the pixels are from reading.
[ARCHITECTURAL_LIMITS.md](../../reference/ARCHITECTURAL_LIMITS.md) accepts the
cap on the evidence of 4 slots in use: since the ring now grows on demand, let
`growRing` double up to `maxBufferSize`, report through `oom` beyond it, and
retire that entry.

## A very long Canvas2D line of one color draws nothing

In headless Chrome with GPU rasterization, `lineStepMark.paintBlock` lights
167,999 pixels at 200,000 instances and none at 1,000,000. Reproduced by running
it. `InstancePen` in `lineMark.ts` puts everything in one path, past Chrome's
limit: route it through `CappedPath` as `BandPen` does, and add the line mark to
`scripts/canvasPathLimits.page.ts`.

## The over-limit banner says "zoom in", which does not clear it

A user who zooms in as told still sees the banner until Retry. From reading:
`renderError` replaces the canvas, and the messages are in `gpuHalBase.ts` and
`webgpuHal.ts`. Change the wording to "zoom in, then Retry", which the first fix
above will show more often.

## Ruled out

- uint32 precision at large coordinates is good to about 0.01 px at base zoom.
- Stale shader output after a failed compile is caught by `--check`.
- Silent WebGL2 buffer out-of-memory is a deliberate choice (commit af3eb508dc).
- `createCanvas2DBackend`, `writeBpRangeUniforms` and the shader subpaths with
  no in-repo user are published or documented for plugins.
