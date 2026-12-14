import { forEachClippedBlock, withClip } from '../canvas2dUtils.ts'
import { canvasWideBlock } from '../renderBlock.ts'

import type { RenderBlock } from '../renderBlock.ts'
import type { Mark, MarkBand, MarkContext2D, MarkFrame } from './types.ts'

/** The strip a block draws inside, undefined for the canvas's whole height. */
export type BlockBand<TState> = (
  block: RenderBlock,
  state: TState,
) => MarkBand | undefined

/**
 * Paint one frame's blocks with a mark list — the Canvas2D half of a
 * declaration, and the SVG export path, since `MarkContext2D` is satisfied by
 * both a real 2D context and the SVG one. A mark that spans the view paints
 * after the blocks, over the whole canvas, from every region in `regions`.
 *
 * `blockBand` clips a block to a horizontal strip of its own as well as its
 * columns, for a display stacking strips of several blocks down one canvas.
 *
 * Its own module, away from the backend that calls it: an SVG export runs with
 * no backend attached at all (and must, or a headless export would depend on a
 * GPU device having been probed), so the path that draws must not pull the HAL
 * in behind it.
 */
export function paintMarkBlocks<TRegion, TState extends MarkFrame>(
  ctx: MarkContext2D,
  marks: readonly Mark<TRegion, TState>[],
  regions: ReadonlyMap<number, TRegion>,
  blocks: RenderBlock[],
  state: TState,
  blockBand?: BlockBand<TState>,
) {
  const blockMarks = marks.filter(m => !m.spansView)
  forEachClippedBlock(
    ctx,
    blocks,
    state.canvasWidth,
    state.canvasHeight,
    block => regions.get(block.displayedRegionIndex),
    (region, block) => {
      const band = blockBand?.(block, state)
      if (band) {
        withClip(ctx, 0, band.top, state.canvasWidth, band.height, () => {
          for (const mark of blockMarks) {
            mark.paintBlock(ctx, region, block, state)
          }
        })
      } else {
        for (const mark of blockMarks) {
          mark.paintBlock(ctx, region, block, state)
        }
      }
    },
  )
  const viewMarks = marks.filter(m => m.spansView)
  if (viewMarks.length > 0) {
    withClip(ctx, 0, 0, state.canvasWidth, state.canvasHeight, () => {
      for (const [key, region] of regions) {
        const block = canvasWideBlock(key, state.canvasWidth)
        for (const mark of viewMarks) {
          mark.paintBlock(ctx, region, block, state)
        }
      }
    })
  }
}
