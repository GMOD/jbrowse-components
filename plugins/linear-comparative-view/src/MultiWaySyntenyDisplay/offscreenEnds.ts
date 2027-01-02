import { clamp } from '@jbrowse/core/util'
import { isAttributeLabels } from '@jbrowse/synteny-core'

import { getMate } from '../syntenyMate.ts'
import { lanePairKey } from './alignmentOps.ts'
import { isCopyLane, laneGenome } from './copyLane.ts'
import { lanePairs, locOn } from './multiwayGeometry.ts'
import { isWithoutRibbonRecord } from './repeatNotice.ts'
import { ribbonPaintOf } from './ribbonPaint.ts'

import type { LaneLinks } from './alignmentOps.ts'
import type { LaneStack } from './laneStack.ts'
import type { LaneEnd, LaneMap } from './multiwayRenderTypes.ts'
import type { Feature } from '@jbrowse/core/util'

type PaintOptions = Omit<Parameters<typeof ribbonPaintOf>[0], 'records'>

// Twice the linear view's grey marks: here a mark's color is what it says
export const OFFSCREEN_END_PX = 12

// Narrower, a saturated color over a pale ribbon reads as grey
export const MIN_OFFSCREEN_END_WIDTH_PX = 2.5

// Past this share of a band's edge the marks merge into a bar, which says
// where nothing is
const MAX_EDGE_SHARE = 1 / 4

const MAX_BAND_SHARE = 1 / 4

/** an alignment of a lane pair whose other end is off the other lane's screen */
export interface OffscreenEnd {
  record: Feature
  /** the row whose px `x1` and `x2` are in, before its screen map */
  row: number
  x1: number
  x2: number
  /** content px */
  top: number
  height: number
  /** ABGR, the color and opacity its ribbon would draw at */
  color: number
  label: string
  loci: LaneEnd[]
}

/**
 * A mark for each alignment in view on one lane of a pair and out of view on
 * the other. The marks stand on the lane each pair is read from: the anchor,
 * or the upper of two mate lanes, whose window the source was asked for. Only
 * a category's colors mark: a strand or an identity is on every alignment, and
 * a whole-genome file's would tile the edge.
 */
export function offscreenEndsOf({
  stack: { lanes, glyphHeight },
  anchorRecords,
  laneLinks,
  namesPxOf,
  width,
  ...painting
}: PaintOptions & {
  stack: LaneStack
  anchorRecords: readonly Feature[]
  laneLinks: ReadonlyMap<string, LaneLinks>
  /** px of gene names under a lane, which its marks stand clear of */
  namesPxOf: (assemblyName: string) => number
  width: number
}): OffscreenEnd[] {
  const { field, attributeRanges } = painting
  const range = field === undefined ? undefined : attributeRanges[field]
  if (range === undefined || !isAttributeLabels(range)) {
    return []
  }
  return [...lanePairs(lanes, glyphHeight)].flatMap(
    ({ row, upper, lower, y1, y2 }) => {
      const [own, far] = lower.isAnchor ? [lower, upper] : [upper, lower]
      if (
        !far.frame ||
        [own, far].some(l => l.span ?? isCopyLane(l.assemblyName))
      ) {
        return []
      }
      const records = own.isAnchor
        ? anchorRecords.filter(
            r => getMate(r)?.assemblyName === laneGenome(far.assemblyName),
          )
        : (laneLinks.get(lanePairKey(own.assemblyName, far.assemblyName))
            ?.links ?? [])
      const paintOf = ribbonPaintOf({ ...painting, records })
      const clear = y1 + namesPxOf(upper.assemblyName)
      const height = clamp((y2 - clear) * MAX_BAND_SHARE, 1, OFFSCREEN_END_PX)
      const ends = records.flatMap((record): OffscreenEnd[] => {
        const mate = getMate(record)
        const refName: string = record.get('refName')
        const start: number = record.get('start')
        const end: number = record.get('end')
        const span = own.spanOf(refName, start, end)
        if (
          !mate ||
          !span ||
          !onScreen(span, width) ||
          isWithoutRibbonRecord(record)
        ) {
          return []
        }
        const farSpan = far.spanOf(mate.refName, mate.start, mate.end)
        // two mate lanes' ribbon is drawn to wherever `spanOf` answers, a screen
        // either side, where the anchor's stops at the screen
        const joined =
          farSpan !== undefined && (!own.isAnchor || onScreen(farSpan, width))
        const color = joined
          ? undefined
          : paintOf(record, record.get('strand') === -1 ? -1 : 1)
        if (color === undefined || color >>> 24 === 0) {
          return []
        }
        const [x1, x2] = atLeast(span, MIN_OFFSCREEN_END_WIDTH_PX)
        return [
          {
            record,
            row: own === upper ? row : row + 1,
            x1,
            x2,
            top: own === upper ? clear : y2 - height,
            height,
            color,
            label: [
              locOn(own, refName, start, end),
              `${locOn(far, mate.refName, mate.start, mate.end)}, not in view`,
            ].join('\n'),
            loci: [
              { assemblyName: own.assemblyName, refName, start, end, name: '' },
              {
                assemblyName: far.assemblyName,
                refName: mate.refName,
                start: mate.start,
                end: mate.end,
                name: '',
              },
            ],
          },
        ]
      })
      return coveredPx(ends, width) <= width * MAX_EDGE_SHARE ? ends : []
    },
  )
}

function onScreen([a, b]: readonly [number, number], width: number) {
  return Math.max(a, b) >= 0 && Math.min(a, b) <= width
}

function atLeast([a, b]: readonly [number, number], px: number) {
  const pad = Math.max(0, px - Math.abs(b - a)) / 2
  return [Math.min(a, b) - pad, Math.max(a, b) + pad] as const
}

/** the edge the marks cover, one over another counted once */
function coveredPx(ends: readonly OffscreenEnd[], width: number) {
  let covered = 0
  let reached = 0
  for (const { x1, x2 } of ends.toSorted((a, b) => a.x1 - b.x1)) {
    const to = Math.min(x2, width)
    covered += Math.max(0, to - Math.max(x1, reached))
    reached = Math.max(reached, to)
  }
  return covered
}

/** the mark's box under its row's screen map, a pan or zoom in flight included */
export function offscreenEndBox(
  { x1, x2, top, height }: OffscreenEnd,
  { scale, offset }: LaneMap,
) {
  const [left, right] = atLeast(
    [x1 * scale + offset, x2 * scale + offset],
    MIN_OFFSCREEN_END_WIDTH_PX,
  )
  return { x: left, y: top, width: right - left, height }
}

/** the mark under content px `x`, `y` nearest the pointer */
export function offscreenEndAt(
  ends: readonly OffscreenEnd[],
  mapOf: (row: number) => LaneMap,
  x: number,
  y: number,
) {
  let nearest: { end: OffscreenEnd; away: number } | undefined
  for (const end of ends) {
    const box = offscreenEndBox(end, mapOf(end.row))
    const away = Math.abs(box.x + box.width / 2 - x)
    if (
      x >= box.x - 1 &&
      x <= box.x + box.width + 1 &&
      y >= box.y &&
      y <= box.y + box.height &&
      (!nearest || away <= nearest.away)
    ) {
      nearest = { end, away }
    }
  }
  return nearest?.end
}
