import { doesIntersect2 } from '@jbrowse/core/util'

import {
  anchorPx,
  anchorReversedAt,
  axisPlacement,
  axisSegments,
  axisSpan,
  displayedRegionSpans,
} from './anchorAxis.ts'
import { decideLaneFrames, frameFromDecision } from './laneDecision.ts'
import { buildLanes } from './laneStack.ts'
import { clipGroupToAnchor } from './layoutMultiWay.ts'

import type { AlignmentOpsById } from './alignmentOps.ts'
import type { AnchorLayout } from './anchorAxis.ts'
import type {
  AnchorCoord,
  DecideLaneFramesOpts,
  LaneDecision,
} from './laneDecision.ts'
import type { BuildLanesOpts } from './laneStack.ts'
import type {
  LaneOpening,
  MultiWayGroup,
  PlacedGroup,
  RowFrame,
  Span,
} from './layoutMultiWay.ts'

/**
 * The anchor lane as the lanes place against it: the display's view at the
 * zoom it decides or draws at, or a static layout of the regions an export
 * reads. Every lane decision, frame and stack goes through one, so the display
 * and `multiwayTables` place lanes alike.
 */
export interface AnchorStage {
  layout: AnchorLayout
  /** view px the stack lays out against */
  originPx: number
  width: number
  /** an anchor refName as the layout's regions spell it */
  canon: (refName: string) => string
}

function stagePx({ layout, originPx }: AnchorStage, coord: AnchorCoord) {
  const px = anchorPx(layout, coord.refName, coord.coord)
  return px === undefined ? undefined : px - originPx
}

/**
 * `blocks` cut at content px `rightPx`, the canvas's right edge, which the
 * track outline insets from the view's, so a fit spans the bp a lane's unit
 * does
 */
export function canvasBlocks<
  B extends {
    start: number
    end: number
    offsetPx: number
    widthPx: number
    reversed?: boolean
  },
>(blocks: readonly B[], rightPx: number, bpPerPx: number) {
  return blocks.flatMap(block => {
    const keptPx = Math.min(block.widthPx, rightPx - block.offsetPx)
    const bp = keptPx * bpPerPx
    return keptPx <= 0
      ? []
      : keptPx >= block.widthPx
        ? [block]
        : [
            block.reversed
              ? { ...block, start: block.end - bp, widthPx: keptPx }
              : { ...block, end: block.start + bp, widthPx: keptPx },
          ]
  })
}

/**
 * The groups the window's regions meet: `shown` cut only at a displayed
 * region's end, and `fit` cut to the hull of the window regions each meets,
 * which each lane's frame fits
 */
export function windowGroupsOn(
  { layout, canon }: Pick<AnchorStage, 'layout' | 'canon'>,
  groups: readonly MultiWayGroup[],
  windowRegions: readonly { refName: string; start: number; end: number }[],
  ops: AlignmentOpsById,
) {
  const shown: MultiWayGroup[] = []
  const fit: MultiWayGroup[] = []
  for (const group of groups) {
    const { start, end } = group.anchor
    const refName = canon(group.anchor.refName)
    const met = windowRegions.filter(
      r => r.refName === refName && doesIntersect2(r.start, r.end, start, end),
    )
    if (met.length) {
      const displayed = axisPlacement(layout, refName, start, end)
      shown.push(
        displayed
          ? clipGroupToAnchor(group, displayed.start, displayed.end, ops)
          : group,
      )
      fit.push(
        clipGroupToAnchor(
          group,
          met.reduce((lo, r) => Math.min(lo, r.start), Infinity),
          met.reduce((hi, r) => Math.max(hi, r.end), -Infinity),
          ops,
        ),
      )
    }
  }
  return { shown, fit }
}

/** an anchor's `rows.spans` stretch, its refName as the layout spells it */
export interface AnchorSpan {
  refName: string
  start: number
  end: number
}

/**
 * `[start, end)` cut to `span`, undefined where nothing is left; a point
 * inside it stays
 */
function cutTo(
  span: AnchorSpan | undefined,
  refName: string,
  start: number,
  end: number,
) {
  if (!span) {
    return { start, end }
  }
  const lo = Math.max(start, span.start)
  const hi = Math.min(end, span.end)
  return refName === span.refName && (lo < hi || (start === end && lo === hi))
    ? { start: lo, end: hi }
    : undefined
}

/**
 * Each anchored group's span in px relative to the stage's origin, cut to
 * the anchor's `span` where it has one
 */
export function anchorSpansOn(
  { layout, originPx, canon }: AnchorStage,
  groups: readonly PlacedGroup[],
  anchorSpan?: AnchorSpan,
) {
  const out = new Map<string, Span>()
  for (const { key, anchor } of groups) {
    if (anchor) {
      const refName = canon(anchor.refName)
      const cut = cutTo(anchorSpan, refName, anchor.start, anchor.end)
      const span =
        cut && axisSpan(layout, refName, cut.start, cut.end, originPx)
      if (span) {
        out.set(key, span)
      }
    }
  }
  return out
}

/** Each anchored group's centre, in view px before the scroll offset. */
export function anchorCentresOn(
  { layout, canon }: AnchorStage,
  groups: readonly PlacedGroup[],
) {
  const out = new Map<
    string,
    { coord: AnchorCoord; x: number; turned: boolean }
  >()
  for (const { key, anchor } of groups) {
    const placement =
      anchor &&
      axisPlacement(layout, canon(anchor.refName), anchor.start, anchor.end)
    if (placement) {
      out.set(key, {
        coord: placement.centre,
        x: (placement.x1 + placement.x2) / 2,
        turned: placement.turned,
      })
    }
  }
  return out
}

/**
 * `decideLaneFrames` with the anchor's placements read off the stage, the
 * mate lanes in draw order with `anchorRow` of them above the anchor: each
 * side decides outward from it
 */
export function decideLanesOn(
  stage: AnchorStage,
  {
    assemblyNames,
    anchorRow = 0,
    ...opts
  }: Pick<
    DecideLaneFramesOpts,
    | 'assemblyNames'
    | 'previous'
    | 'frozen'
    | 'pins'
    | 'openingsOf'
    | 'vsAnchor'
    | 'everyContig'
  > & { groups: MultiWayGroup[]; anchorRow?: number },
) {
  const { layout, originPx, width } = stage
  const centres = anchorCentresOn(stage, opts.groups)
  const decide = (outward: string[]) =>
    decideLaneFrames({
      ...opts,
      assemblyNames: outward,
      anchorX: new Map([...centres].map(([key, { x }]) => [key, x - originPx])),
      anchorTurned: key => centres.get(key)!.turned,
      anchorCoordOf: group => centres.get(group.key)!.coord,
      pxOfAnchor: coord => stagePx(stage, coord),
      unitBp: width * layout.bpPerPx,
      width,
      anchorReversedAt: coord =>
        anchorReversedAt(layout.displayedRegions, coord),
    })
  const below = decide(assemblyNames.slice(anchorRow))
  return anchorRow > 0
    ? new Map([
        ...decide(assemblyNames.slice(0, anchorRow).reverse()),
        ...below,
      ])
    : below
}

/** undefined once the pivot is off the displayed regions */
export function laneFrameOn(
  stage: AnchorStage,
  decision: LaneDecision,
  openingsOf: (decision: LaneDecision) => readonly LaneOpening[],
): RowFrame | undefined {
  const pivot = stagePx(stage, decision.pivotAnchor)
  const beside = decision.beside?.flatMap(
    d => laneFrameOn(stage, d, openingsOf) ?? [],
  )
  return pivot === undefined
    ? undefined
    : {
        ...frameFromDecision(
          decision,
          pivot,
          stage.width * stage.layout.bpPerPx,
          stage.width,
          anchorReversedAt(stage.layout.displayedRegions, decision.pivotAnchor),
          openingsOf(decision),
        ),
        ...(beside?.length ? { beside } : {}),
      }
}

/**
 * `buildLanes` with the anchor lane read off the stage, everything the
 * anchor lane draws cut to `anchorSpan` where it has one
 */
export function laneStackOn(
  stage: AnchorStage,
  {
    anchorSpan,
    ...opts
  }: Omit<
    BuildLanesOpts,
    | 'anchorSpans'
    | 'axisSpanOf'
    | 'axisSegmentsOf'
    | 'axisTurned'
    | 'anchorRegionSpans'
    | 'anchorBpPerPx'
    | 'width'
  > & { anchorSpan?: AnchorSpan },
) {
  const { layout, originPx, width } = stage
  const axisSegmentsOf = (refName: string, start: number, end: number) => {
    const cut = cutTo(anchorSpan, refName, start, end)
    return cut
      ? axisSegments(layout, refName, cut.start, cut.end, originPx)
      : []
  }
  return buildLanes({
    ...opts,
    ...(anchorSpan ? { anchorSpan } : {}),
    anchorSpans: anchorSpansOn(stage, opts.groups, anchorSpan),
    axisSpanOf: (refName, start, end) => {
      const cut = cutTo(
        anchorSpan,
        refName,
        Math.min(start, end),
        Math.max(start, end),
      )
      const span =
        cut && axisSpan(layout, refName, cut.start, cut.end, originPx)
      return span && start > end ? [span[1], span[0]] : span
    },
    axisSegmentsOf,
    axisTurned: (refName, start, end) => {
      const cut = cutTo(anchorSpan, refName, start, end)
      return (
        !!cut && !!axisPlacement(layout, refName, cut.start, cut.end)?.turned
      )
    },
    anchorRegionSpans: anchorSpan
      ? axisSegmentsOf(
          anchorSpan.refName,
          anchorSpan.start,
          anchorSpan.end,
        ).map(({ px }) => px)
      : displayedRegionSpans(layout, originPx),
    anchorBpPerPx: layout.bpPerPx,
    width,
  })
}
