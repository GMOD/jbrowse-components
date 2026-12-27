import { wholeBaseRegions } from '@jbrowse/core/util/blockTypes'
import calculateDynamicBlocks from '@jbrowse/core/util/calculateDynamicBlocks'

import type { Region } from '@jbrowse/core/util'

// Floor for the off-screen px kept on each side of the viewport so panning
// reveals alignments without a refetch. Only a floor: every consumer goes
// through syntenyPanBufferPx below, which widens it on wide views. Also the cap
// on the band's overdraw, so a ribbon edge the frame can reach across is
// always inside the fetch window that holds it.
export const PAN_BUFFER_PX = 2000

// Pan buffer in px, widened to half the viewport on wide views. Sizes the one
// window a synteny level has: the fetch window is what the adapter is asked
// for, what the geometry stage emits detail for, and what the fetch key is
// built from, so a pan that keeps the key stays inside emitted geometry —
// `syntenyFetchWindow.test.ts` pins it. The dotplot maps every feature in the
// fetched regions, so there this sizes the fetch window alone.
export function syntenyPanBufferPx(widthPx: number) {
  return Math.max(widthPx * 0.5, PAN_BUFFER_PX)
}

/**
 * The px edges of what an indexed fetch asks for: a pan buffer or more either
 * side of the screen, on a grid of buffers, so a pan moves them once per buffer
 * and a fetch key built from them is byte-identical in between.
 *
 * The grid's pitch scales with bpPerPx, so a row under SyntenyFollow, whose
 * scale wobbles by design, refetches on every settle. Accepted: quantizing
 * bpPerPx up a ladder would cost 10-25% more emitted geometry per level.
 */
export function fetchWindowPx(offsetPx: number, width: number) {
  const buffer = syntenyPanBufferPx(width)
  return {
    leftPx: (Math.floor(offsetPx / buffer) - 1) * buffer,
    rightPx: (Math.ceil((offsetPx + width) / buffer) + 1) * buffer,
  }
}

interface FetchedLayout {
  displayedRegions: Region[]
  minimumBlockWidth: number
  bpPerPx: number
}

/**
 * The part of each displayed region between two px edges, in whole bases:
 * zoomed out, or over a small region, that is the whole of it. A block's edge
 * has been through px and back, which leaves a whole chromosome's end a
 * rounding error short, by another amount at each zoom.
 *
 * Contigs too thin for a row to draw are in it unless `drawnOnly`, since at
 * whole-genome zoom that can be all of a draft assembly's.
 */
export function regionsBetweenPx(
  { displayedRegions, minimumBlockWidth, bpPerPx }: FetchedLayout,
  leftPx: number,
  rightPx: number,
  drawnOnly = false,
): Region[] {
  const { contentBlocks } = calculateDynamicBlocks(
    {
      displayedRegions,
      minimumBlockWidth,
      bpPerPx,
      offsetPx: leftPx,
      width: rightPx - leftPx,
    },
    false,
    drawnOnly,
  )
  return wholeBaseRegions(contentBlocks)
}

/** What the indexed fetch of a row asks for. */
export function rowFetchRegions(
  row: FetchedLayout & { offsetPx: number; width: number },
  drawnOnly = false,
) {
  const { leftPx, rightPx } = fetchWindowPx(row.offsetPx, row.width)
  return regionsBetweenPx(row, leftPx, rightPx, drawnOnly)
}
