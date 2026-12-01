---
status: Accepted
summary: "Author shaders in Slang, cross-compile to WGSL/GLSL + generate TS layout"
---

# ADR-005: Author shaders in Slang, cross-compile to WGSL/GLSL + generate TS layout

## Status

Accepted. Every shader is authored in Slang. Operational rules:
[GPU_RENDERING.md](../reference/GPU_RENDERING.md).

## Context

Every shader was written twice, in WGSL and GLSL ES 3.00, with a third
hand-maintained TypeScript layout for strides and offsets. The duplication was
of data access too: WebGPU idiomatically reads storage buffers, and WebGL2 has
none, so instance data must arrive as vertex attributes.

## Decision

**Both backends instance through vertex attributes, and every shader is a
`.slang` file** compiled at build time to WGSL (validated with Tint), GLSL
(`vulkanGlslToWebgl2.ts`, validated with glslangValidator) and a
`*.generated.ts` carrying sources, strides, per-view offsets, the uniform layout
and typed packers. Generated files are committed, and CI fails on a difference.

- Dual-target shaders use `ATTR` semantics, `Sampler2D`, and the uniform block
  at binding 1; no `StructuredBuffer`, compute or atomics.
- WebGPU-only (compute) shaders use the full language.
- slangc is pinned, and fetched only by contributors who edit shaders.
- Offsets are split by typed-array view, so a packer cannot write a `uint` field
  through a Float32Array.

## Rules it taught

- **A guard that iterates over what it found is not a guard.** The GLSL renames
  matched slangc's `_0` suffix, which counts declarations, so a miss left an
  attribute reading a constant while the check that compares found names passed.
  Wherever a check says "for each thing I parsed", ask what happens when the
  parse comes up short.
- `WEBGL_lose_context.loseContext()` is driver-wide on Firefox: disposing one
  HAL knocked out live siblings.

## Alternatives considered

- **naga reflection over hand-written WGSL.** Fixes stride drift and leaves the
  dual bodies.
- **Three.js TSL or a node-graph DSL.** A different programming model.
- **Runtime Tint or naga transpile.** Ships compiler bytes, and moves
  cross-compile failures to production.
- **Our own mini-compiler.** The previous attempt shipped malformed syntax.
- **A runtime "shader bits" abstraction over the backends** (PixiJS style). It
  remixes dozens of features; we have a few fixed programs, and the backends
  differ in instance data, command model, line drawing, colors and MSAA.
- **wgpu to WASM** (about 10 MB, buggy WebGL fallback), **regl** (WebGL only),
  **luma.gl v9** (still dual shaders), **gpu.js** (dead), **WebGPU Compatibility
  Mode** (needs a secure context).
- **Canvas2D in the codegen.** It shares no shader, only the decisions upstream
  of one ([ADR-051](adr-051-shader-js-codegen-is-scalar-only.md)).
