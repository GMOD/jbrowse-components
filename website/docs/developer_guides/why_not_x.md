---
title: Why not deck.gl, Pixi, Rust or wgpu
description:
  The rendering engines and languages evaluated instead of our own backend, why
  the ladder targets WebGPU over WebGL2 alone, what we took from GenomeSpy, and
  where Rust earns its place
guide_category: Advanced topics
---

JBrowse draws tracks with a small backend of its own, over WebGPU, then WebGL2,
then Canvas2D. The rendering libraries below each miss at least one of three
requirements. Rust is used for decompression, file preparation and build tools,
since a track's drawing is not waiting on a faster language.

## What the renderer has to do

- **Export to SVG from the drawing code.** Every canvas display has a Canvas2D
  painter, which [the export](/docs/developer_guides/svg_export) runs in place
  of the shader. A library with no Canvas2D path would need every glyph written
  a second time.
- **Take typed arrays as they come.** A worker's
  [arrays](/docs/developer_guides/optimizations#the-worker-boundary) are packed
  into an instance buffer and uploaded, with no object per feature on the main
  thread. A scene graph needs a JavaScript object per feature.
- **Take `uint32` positions.** float32 cannot represent every base past about 16
  Mbp, so the shader
  [splits each position in two](/docs/developer_guides/optimizations#coordinates-are-absolute-uint32-split-in-the-shader).
  An engine that takes float32 positions jitters at chromosome scale.

## The rendering libraries

| candidate                 | what it is                                  | why not here                                                     |
| ------------------------- | ------------------------------------------- | ---------------------------------------------------------------- |
| deck.gl (over luma.gl)    | layer framework for geospatial overlays     | a shader per backend anyway, and no Canvas2D path                |
| Pixi                      | 2D scene graph, WebGL and WebGPU            | composable shader bits pay off under remixing; ours are fixed    |
| Three.js (and TSL)        | 3D scene graph, node-graph shading language | dual output works, but a node graph replaces shaders we can read |
| regl                      | thin functional WebGL wrapper               | WebGL only, so it cannot serve the WebGPU path                   |
| wgpu to wasm              | Rust GPU abstraction                        | megabytes per page load, over a WebGL fallback we would debug    |
| Babylon.js runtime Tint   | transpiles shaders in the browser           | compiler bytes to every reader, cross-compile failures in prod   |
| WebGPU Compatibility Mode | one API over older GPU feature levels       | needs a secure context we cannot require                         |

deck.gl comes closest, because it takes typed arrays without an object per
feature. Instead of a library, each shader is written once in Slang and compiled
at build time to WGSL and GLSL ES
([ADR-005](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/architecture-decision-records/adr-005-shader-codegen-slang.md)).

The coordinate split comes from [GenomeSpy](https://genomespy.app/), which
solved the problem first. `packages/render-core/src/shaders/hpmath.slang` has
its MIT attribution. We did not take GenomeSpy's grammar, because JBrowse
composes tracks that plugins register, where GenomeSpy draws one visualization
somebody wrote.

## Why WebGPU, and not WebGL2 alone

Each display owns one canvas. On WebGL2 each canvas takes a separate context,
and a browser allows sixteen, so
[one view of 17 tracks runs out](/docs/developer_guides/creating_gpu_display#the-webgl2-context-ceiling).
On WebGPU every canvas on the page shares one device, so an added track takes no
context.

That helps place a bug report: one broken track is usually a lost WebGL2
context, and every track breaking at once is a lost WebGPU device.

WebGL2 stays as the second choice for browsers without WebGPU, and Canvas2D as
the third.

## Why not Rust in the browser

Rewriting a hot loop in Rust would have to speed up one of the
[three clocks](/docs/developer_guides/optimizations#three-clocks):

- **The fetch clock is already compiled.** Decompression is 70-90% of a cold
  query, and runs through libdeflate in wasm at the speed of native `zlib`.
  Building records from the bytes was slower as a byte scan than as string
  slicing, because V8 slices strings without copying them.
- **The frame clock is spent in React**, in
  [re-render](/docs/developer_guides/optimizations#interaction-cost-is-react-re-render)
  and CSS-in-JS.
- **The load clock gets worse.** Every page would have to
  [load the wasm module](/docs/developer_guides/optimizations#the-load-clock)
  before a plugin can register.

## Where JBrowse uses Rust

- **Decompression.** `@gmod/bgzf-filehandle` and `@gmod/bbi` use `libdeflater`
  compiled to wasm, in tens of kilobytes.
- **File preparation.** `maf2bed`, a Rust command-line tool, writes the summary
  a whole-chromosome MAF view reads.

Shaders are checked at build time with Tint, the validator in Chrome, which no
reader downloads.

## Proposing a change

Say which clock it affects, and measure it against the code it would replace.
[BENCHMARKING.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/BENCHMARKING.md)
says how to get a number that holds up. A library that now meets the three
requirements is worth measuring.
