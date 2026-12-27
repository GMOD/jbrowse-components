import { cigarMapSpan, mapOfBlock } from './cigarMapSpan.ts'
import { applyFollowTransform } from './followTransform.ts'
import { followWindowMapping } from './followWindowMapping.ts'
import { interpolateFollowSpan } from './interpolateFollowSpan.ts'
import { windowInsideFeat } from './windowInsideFeat.ts'

import type {
  DrawnRows,
  FeatPos,
  SyntenyFeatureData,
} from '../LinearSyntenyDisplay/model.ts'
import type { SyntenyCigarMapResult } from '../LinearSyntenyRPC/SyntenyGetCigarMap.ts'
import type { ResolvedSpan } from '../LinearSyntenyRPC/resolveAlignmentSpan.ts'
import type { FollowWindow } from './followAnchorWindow.ts'
import type { FollowTransform } from './followTransform.ts'

/**
 * Where the followed row belongs on one frame, against the live window and the
 * block the last settle chose: the block's CIGAR map, or without one the
 * settle's transform, else an interpolation across the block. `undefined` holds
 * the row.
 *
 * Fractional bp, so it feeds `positionViewOnSpan` and never `navToResolvedSpan`:
 * rounding quantizes the row's motion to whole bases.
 */
export function followFrameSpan({
  feat,
  data,
  window,
  toMate,
  mateAssembly,
  drawn,
  transform,
  map,
  incumbent,
}: {
  feat: FeatPos
  data: SyntenyFeatureData
  window: FollowWindow
  toMate: boolean
  mateAssembly?: string
  drawn?: DrawnRows
  transform?: FollowTransform
  map?: SyntenyCigarMapResult
  incumbent?: ResolvedSpan
}): ResolvedSpan | undefined {
  if (!windowInsideFeat(feat, window, toMate)) {
    return followWindowMapping({
      data,
      window,
      toMate,
      mateAssembly,
      drawn,
      incumbent,
    })?.span
  }
  const own = mapOfBlock(feat, map)
  return own
    ? cigarMapSpan({ feat, map: own, window, toMate })
    : ((transform ? applyFollowTransform(transform, window) : undefined) ??
        interpolateFollowSpan({ feat, window, toMate }))
}
