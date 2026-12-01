---
name: gpu-rendering
description: Where do I read about GPU rendering — which doc covers the display lifecycle and uploads, the backends, the HAL, or shaders and antialiasing — and what are the frame loop, the region key and the checklist for a new GPU display?
kind: spec
---

# GPU rendering architecture

How a display gets bytes onto the GPU and pixels onto the screen. Read
[DISPLAY_PIPELINE.md](DISPLAY_PIPELINE.md) §"Display stacks" and §"Data fetching
pipeline" first. This doc is the hub; the sibling docs below hold the depth.

It applies to displays that draw to a canvas. A display that paints JSX SVG on
both the on-screen and export paths composes none of it.

| Question | Doc |
|---|---|
| What does the mixin own, when does the scrim show, how does a lost context recover, how does an upload reach the GPU? | [GPU_DISPLAY_LIFECYCLE.md](GPU_DISPLAY_LIFECYCLE.md) |
| What does a plugin declare, why is Canvas2D the floor, how do the two backends stay in parity? | [GPU_BACKENDS.md](GPU_BACKENDS.md) |
| What does a HAL call do on WebGPU versus WebGL2, and which techniques does the path omit? | [GPU_HAL.md](GPU_HAL.md) |
| How is a shader authored, validated and antialiased? | [GPU_SHADERS.md](GPU_SHADERS.md) |
| How many WebGL2 contexts, and what limits does a GPU guarantee? | [GPU_PORTABILITY.md](GPU_PORTABILITY.md) |

## `displayedRegionIndex`

Zero-based index into `view.displayedRegions`, stable unless regions are added,
removed or reordered. **Not** an index into `dynamicBlocks.contentBlocks`: one
displayed region can yield several render blocks that share one GPU buffer and
draw with different scissor clips. It joins `model.rpcDataMap`,
`hal.uploadBuffer(regionKey, ...)` and `RenderBlock.displayedRegionIndex`. A
comparative display keys on `sharedBackendKey(self.id)` instead, and dotplot
carries that hash in the block's field, so the field is the key a block was
uploaded under, not always an index.
