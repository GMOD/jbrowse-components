import {
  LINK_HEAD_REGIONS,
  LINK_MAX_REGIONS,
} from '../shaders/linkMark.consts.generated.ts'
import { viewRegionSlot } from '../shaders/linkMark.js.generated.ts'

import type { RenderBlock } from '../renderBlock.ts'
import type { MarkFrame } from './types.ts'

/**
 * One displayed region as a foot places through it: the canvas px of an
 * anchor bp chosen near the view, so a foot's offset from it stays inside
 * float32 on the GPU, and the signed px per bp, negative on a reversed
 * region.
 */
export interface LinkRegion {
  anchorPx: number
  anchorBp: number
  signedPxPerBp: number
  /** The region's screen extent, which a foot stops at; unbounded when absent. */
  leftPx?: number
  rightPx?: number
}

/** Where `bp` on displayed region `index` lands on the canvas, in px. */
export function regionPx(
  regions: readonly LinkRegion[],
  index: number,
  bp: number,
) {
  const r = regions[index]!
  return r.anchorPx + (bp - r.anchorBp) * r.signedPxPerBp
}

/**
 * How far along the view the window half of the shader's region table starts
 * while region `own` draws, centred on it short of the view's end. 0 in a view
 * the table holds whole.
 */
export function regionTableShift(regionCount: number, own: number) {
  const center = (LINK_HEAD_REGIONS + LINK_MAX_REGIONS) / 2
  return Math.max(0, Math.min(own - center, regionCount - LINK_MAX_REGIONS))
}

/** The displayed region table entry `slot` holds. */
export function slotRegion(slot: number, shift: number) {
  return slot < LINK_HEAD_REGIONS ? slot : slot + shift
}

/**
 * Whether a link drawn from region `own` of `regionCount` places its far end in
 * region `index`: always in a view the shader's table holds whole.
 */
export function reachesRegion(regionCount: number, own: number, index: number) {
  return (
    index < regionCount &&
    viewRegionSlot(index, regionTableShift(regionCount, own)) < LINK_MAX_REGIONS
  )
}

/**
 * Whether a link between regions `own` and `far` is better drawn from `far`,
 * the one of the two that reaches the other. A late scaffold reaches the
 * chromosomes at the front of a view, which do not reach it.
 */
export function drawsFromFar(regionCount: number, own: number, far: number) {
  return (
    far < regionCount &&
    !reachesRegion(regionCount, own, far) &&
    reachesRegion(regionCount, far, own)
  )
}

/**
 * Displayed region `index` as a far end finds it from region `own`: none where
 * the shader's table holds no entry for it.
 */
export function linkedRegion(
  regions: readonly LinkRegion[],
  own: number,
  index: number,
) {
  return reachesRegion(regions.length, own, index) ? regions[index] : undefined
}

/**
 * Whether a shape placing through `regions` paints over the block: only where
 * the block's own region is one of them, as a link's or a connector's near end
 * places through it.
 */
export function paintsOwnRegion(
  block: RenderBlock,
  _frame: MarkFrame,
  params: { regions: readonly LinkRegion[] },
) {
  return params.regions[block.displayedRegionIndex] !== undefined
}
