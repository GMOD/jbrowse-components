import { clipBlock } from './blockClipUtils.ts'
import { prepareCanvas } from './canvas2dUtils.ts'
import { uploadPass } from './instancePass.ts'
import {
  Canvas2DRenderingBackendBase,
  GpuRenderingBackendBase,
} from './renderingBackendBase.ts'

import type { BlockClipResult } from './blockClipUtils.ts'
import type { CanvasScale } from './canvas2dUtils.ts'
import type { InstancePass } from './instancePass.ts'
import type { MarkBand } from './marks/types.ts'
import type { RenderBlock } from './renderBlock.ts'
import type {
  FrameDimensions,
  RenderingBackend,
} from './renderingBackendBase.ts'

// Re-exported from its home beside the two backend bases, both families having
// the same claim on it. Kept on this subpath because that is where the exports
// map has always served it.
export type { FrameDimensions } from './renderingBackendBase.ts'

/** Straight RGBA, each channel 0-1 — what `beginFrame` takes. */
export type ClearColor = readonly [number, number, number, number]

const TRANSPARENT: ClearColor = [0, 0, 0, 0]

/**
 * Shared contract for per-region streamed GPU backends.
 *
 * The model owns the data (`rpcDataMap` / `laidOutDataMap`); the backend
 * uploads what's needed to the GPU (`upload`, one region per key) and draws
 * against a data map passed back through `renderBlocks` each frame.
 *
 * `UploadData` is what the upload-side autorun pushes per region;
 * `RenderData` is what the render-side reads. They default to the same type,
 * and every per-region display keeps the default today.
 *
 * Renderers are stateless: they keep no per-region cache. Canvas2D backends
 * stub `upload` / `release` as no-ops since they read everything from the
 * `regions` map at render time. GPU backends use `upload` to push bytes into
 * HAL buffers, and `release` to drop a departed region's buffers.
 */
export interface PerRegionRenderingBackend<
  UploadData,
  RenderState,
  Block = RenderBlock,
  RenderData = UploadData,
> extends RenderingBackend {
  upload(displayedRegionIndex: number, data: UploadData): void
  release(displayedRegionIndex: number): void
  /**
   * Paint one frame and report whether real content reached the canvas. The
   * render callback forwards this straight to `RenderLifecycleMixin`, which
   * flips `canvasDrawn` (the loading scrim, `data-display-drawn`, every browser
   * test's wait) only on `true` — so a tick that drew nothing must answer
   * `false` rather than let a display assert doneness over an empty canvas.
   *
   * The two bases answer at different precision on purpose. GPU knows exactly
   * ("a `drawRegion` ran", after the region-absent and offscreen-clip guards);
   * Canvas2D delegates clipping to the plugin's `drawXxxBlocks` and so answers
   * "some block had region data", which is the same for every case a display
   * can distinguish and avoids re-running `clipBlockForCanvas` purely for a
   * predicate.
   */
  renderBlocks(
    blocks: Block[],
    regions: ReadonlyMap<number, RenderData>,
    state: RenderState,
  ): boolean
}

/**
 * Canvas2D-side base for `PerRegionRenderingBackend` implementations. Inherits
 * the `canvas` + 2D context (and no-op `dispose`) from
 * `Canvas2DRenderingBackendBase`; stubs the upload/prune hooks the backend shape
 * requires but Canvas2D doesn't need (everything comes through `draw` from the
 * model's data map).
 *
 * `renderBlocks` is concrete: it runs `prepareCanvas` (DPR-aware backing-store
 * sizing — symmetric to the GPU base owning `resize`/scissor) and then calls
 * the abstract `draw`. Subclasses implement only `draw`, which delegates to the
 * plugin's pure `drawXxxBlocks` function (also shared with SVG export). Keeping
 * `prepareCanvas` in the base means a renderer can't forget it and render
 * blurry on hi-DPI.
 */
export abstract class Canvas2DPerRegionRenderingBackend<
  UploadData,
  RenderState extends FrameDimensions,
  Block extends RenderBlock = RenderBlock,
  RenderData = UploadData,
>
  extends Canvas2DRenderingBackendBase
  implements
    PerRegionRenderingBackend<UploadData, RenderState, Block, RenderData>
{
  upload(): void {}
  release(): void {}

  renderBlocks(
    blocks: Block[],
    regions: ReadonlyMap<number, RenderData>,
    state: RenderState,
  ): boolean {
    prepareCanvas(this.canvas, this.ctx, state.canvasWidth, state.canvasHeight)
    const clear = this.clearColor(state)
    if (clear) {
      const [r, g, b, a] = clear
      this.ctx.fillStyle = `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`
      this.ctx.fillRect(0, 0, state.canvasWidth, state.canvasHeight)
    }
    this.draw(blocks, regions, state)
    return blocks.some(block => regions.has(block.displayedRegionIndex))
  }

  /**
   * What the frame is painted onto before the blocks are drawn — the Canvas2D
   * half of the GPU base's `beginFrame` clear. Undefined, the default, leaves
   * `prepareCanvas`'s `clearRect` as the whole of it, which is transparent.
   * Synteny is the one display that overrides: its indel wedges pre-blend
   * against a KNOWN ground and only agree with the base ribbon beside them over
   * a destination that really is that color.
   */
  protected clearColor(_state: RenderState): ClearColor | undefined {
    return undefined
  }

  /**
   * Paint the visible blocks into `this.ctx` (already DPR-prepared). Delegates
   * to the plugin's pure `drawXxxBlocks(ctx, regions, blocks, state)` function.
   */
  protected abstract draw(
    blocks: Block[],
    regions: ReadonlyMap<number, RenderData>,
    state: RenderState,
  ): void
}

/**
 * GPU-side base for `PerRegionRenderingBackend` implementations. Inherits the
 * `hal` reference, the pre-allocated uniform scratch `ArrayBuffer`, and the
 * HAL-delegating `dispose` from `GpuRenderingBackendBase`; adds the shared
 * `release` (delegates to HAL).
 *
 * `renderBlocks` is a concrete frame scaffold shared by every per-region GPU
 * renderer: resize the backing store, `beginFrame`/`endFrame`, and per block
 * compute the scissor clip + set scissor/viewport. The scaffold's invariants
 * (paired begin/end, cleared scissor/viewport, the skip-absent-region and
 * skip-offscreen guards) are owned here so a subclass can't forget them.
 * Subclasses implement only `drawRegion`, which writes uniforms and issues
 * draw passes for one already-clipped block.
 */
export abstract class GpuPerRegionRenderingBackend<
  UploadData,
  RenderState extends FrameDimensions,
  Block extends RenderBlock = RenderBlock,
  RenderData = UploadData,
>
  extends GpuRenderingBackendBase
  implements
    PerRegionRenderingBackend<UploadData, RenderState, Block, RenderData>
{
  release(displayedRegionIndex: number): void {
    this.hal.deleteRegion(displayedRegionIndex)
  }

  /**
   * The passes this backend fills from one region's payload, each carrying its
   * own packer. Usually the same array handed to `createRenderingBackend` —
   * minus any pass that draws off another's buffer (wiggle's line passes,
   * the feature display's chevron), which is registered but never uploaded to.
   */
  protected abstract regionPasses: InstancePass<UploadData>[]

  /**
   * Pack and upload every pass for one region.
   *
   * Concrete for the same reason `renderBlocks` below is: the invariants are
   * the base's to keep. Each subclass used to write this, and each wrote the
   * empty case differently — `if (count === 0) deleteRegion() else upload()`
   * five times, an unconditional leading `deleteRegion()` once. Both spellings
   * exist because a pass whose data went empty must not keep drawing its last
   * buffer, and `uploadPass` gets that from the HAL: an empty pack deletes that
   * pass's buffer, so a multi-pass backend clears exactly the passes that went
   * empty instead of dropping the whole region and rebuilding it.
   *
   * Override only for a payload no packer can take — none does today.
   */
  upload(displayedRegionIndex: number, data: UploadData): void {
    for (const pass of this.regionPasses) {
      uploadPass(this.hal, displayedRegionIndex, pass, data)
    }
  }

  renderBlocks(
    blocks: Block[],
    regions: ReadonlyMap<number, RenderData>,
    state: RenderState,
  ): boolean {
    const { canvasWidth, canvasHeight } = state
    let painted = false
    // The scale the canvas ACTUALLY got, which is `getDpr()` until the backing
    // store clamps and below it after. Read from the resize rather than the
    // window, so a track dragged past the clamp draws at reduced resolution
    // instead of asking for a viewport its target cannot hold.
    const scale = this.hal.resize(canvasWidth, canvasHeight)
    // Always pair beginFrame/endFrame so the canvas clears even when every
    // block is skipped (e.g. all regions pruned by a density gate).
    const [clearR, clearG, clearB, clearA] = this.clearColor(state)
    this.hal.beginFrame(clearR, clearG, clearB, clearA)
    for (const block of blocks) {
      const region = regions.get(block.displayedRegionIndex)
      if (region !== undefined) {
        const clip = clipBlock(block, canvasWidth, canvasHeight, scale)
        const band = clip && this.blockBand(block, state)
        // `devicePxBand`'s rounding and clamp, inline: this runs per block
        const top = band ? Math.max(0, Math.round(band.top * clip.scaleY)) : 0
        const bottom =
          clip && band
            ? Math.min(
                clip.pxH,
                Math.round((band.top + band.height) * clip.scaleY),
              )
            : (clip?.pxH ?? 0)
        if (clip && (!band || bottom > top)) {
          this.hal.setScissor(clip.pxX, top, clip.pxW, bottom - top)
          this.hal.setViewport(clip.pxX, 0, clip.pxW, clip.pxH)
          this.drawRegion(block, clip, region, state)
          painted = true
        }
      }
    }
    this.hal.clearScissor()
    this.hal.clearViewport()
    if (this.drawOverBlocks(regions, state, scale)) {
      painted = true
      this.hal.clearViewport()
    }
    this.hal.endFrame()
    return painted
  }

  /**
   * Draw what spans the whole canvas after the blocks, with the scissor and
   * viewport cleared, and answer whether anything drew.
   */
  protected drawOverBlocks(
    _regions: ReadonlyMap<number, RenderData>,
    _state: RenderState,
    _scale: CanvasScale,
  ): boolean {
    return false
  }

  /**
   * Write uniforms and issue draw passes for one block whose scissor/viewport
   * are already set to its clipped span. `clip` carries the HP-split bp range
   * and pixel dimensions; `region` is the model's per-region data (used by
   * renderers that read per-region uniforms like an outline color, ignored by
   * those whose draw state is fully in the uploaded buffer).
   */
  protected abstract drawRegion(
    block: Block,
    clip: BlockClipResult,
    region: RenderData,
    state: RenderState,
  ): void

  /**
   * The strip of the canvas a block draws inside, in CSS px, which the block's
   * scissor narrows to; undefined, the default, is the canvas's height. A
   * stack of strips (the multi-way lane tracks) answers it per block.
   */
  protected blockBand(
    _block: Block,
    _state: RenderState,
  ): MarkBand | undefined {
    return undefined
  }

  /** @see Canvas2DPerRegionRenderingBackend.clearColor */
  protected clearColor(_state: RenderState): ClearColor {
    return TRANSPARENT
  }
}
