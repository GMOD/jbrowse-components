---
name: gpu-limits-in-bug-reports
description: A bug report from unseen GPU hardware names the adapter but omits the limits that would explain the failure, which are logged only to a console nobody reads.
---

# Put the GPU's limits in the report, not just its name

**Ruling**: add `maxTextureDimension2D`, `maxBufferSize`,
`maxStorageBufferBindingSize` and WebGL2's `MAX_TEXTURE_SIZE` to
`GraphicsCapabilities`. They show in the stack-trace dialog only and stay out of
analytics, as `glRenderer` does. A machine with no device shows "no device" as
the value, not a blank row.

`logGpuCapabilities` (`gpuDevice.ts`) already `console.warn`s the three, to a
console no report captures; `MAX_TEXTURE_SIZE` is already queried in `webgl2Hal`.
Over-limit errors carry their own number (`GpuHalBase`), so this serves every
other failure from hardware nobody here owns
([ARCHITECTURAL_LIMITS](../../reference/ARCHITECTURAL_LIMITS.md)).
