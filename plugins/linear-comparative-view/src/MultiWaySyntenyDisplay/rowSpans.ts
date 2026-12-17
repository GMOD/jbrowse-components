import { getConf } from '@jbrowse/core/configuration'
import { parseLocString } from '@jbrowse/core/util'

import type { ConfigSlotSelf } from './configSlotViews.ts'
import type { AnchorCoord, LaneDecision } from './laneDecision.ts'

/**
 * The stretch of its contig a row draws, `rows.spans`: 0-based half-open,
 * `reversed` drawing it right to left against the anchor's order
 */
export interface RowSpan {
  refName: string
  start: number
  end: number
  reversed: boolean
}

/**
 * A `rows.spans` value read with the locstring parser, 1-based as everywhere
 * in JBrowse, `[rev]` marking a reversed row; a string where it cannot be
 * read, naming what is wrong
 */
export function parseRowSpan(locString: string): RowSpan | string {
  try {
    // the last colon splits the refName from the coordinates
    const { refName, start, end, reversed } = parseLocString(
      locString,
      refName => !refName.includes(':'),
    )
    return start === undefined || end === undefined || end <= start
      ? `"${locString}" needs a start and an end, as in chr1:1,001-2,000`
      : { refName, start, end, reversed: !!reversed }
  } catch (e) {
    return `"${locString}": ${e instanceof Error ? e.message : String(e)}`
  }
}

/** each `rows.spans` value that does not read as a span, as a line */
export function rowSpanProblems(spans: Record<string, string>) {
  return Object.entries(spans).flatMap(([lane, locString]) => {
    const span = parseRowSpan(locString)
    return typeof span === 'string' ? [`rows.spans.${lane}: ${span}`] : []
  })
}

interface DisplayedRegion {
  refName: string
  start: number
  end: number
}

/**
 * A spanned row's decision: at the anchor's bp per px (rung 1), its span's
 * first base on the anchor's `pivot`, its last where it is reversed. The
 * pivot is held inside the displayed region of its contig, the row's own
 * point moved by as much, so the frame stays where it would be.
 */
export function rowSpanDecision(
  span: RowSpan,
  pivot: AnchorCoord,
  regions: readonly DisplayedRegion[],
): LaneDecision | undefined {
  const region = regions.find(r => r.refName === pivot.refName)
  if (!region) {
    return undefined
  }
  const coord = Math.min(Math.max(pivot.coord, region.start), region.end)
  const moved = coord - pivot.coord
  return {
    refName: span.refName,
    flipped: span.reversed,
    rung: 1,
    pivotAnchor: { refName: pivot.refName, coord },
    pivotLaneBp: span.reversed ? span.end - moved : span.start + moved,
    pivotInHoleBp: 0,
    fitMin: span.start,
    fitMax: span.end,
    alsoOn: [],
    alsoOnMore: 0,
    alsoAt: [],
    pinned: false,
    orientationPinned: false,
    span: { start: span.start, end: span.end },
  }
}

/**
 * `decide` with each spanned lane of `lanes` held at its span's decision, as
 * a frozen lane is held, so the lane below votes against it; and where that
 * decision is undefined, or `decide` lets the vote place a lane whose pivot
 * is off the displayed regions, the span's decision stands in the result
 */
export function decideWithRowSpans(
  lanes: readonly string[],
  keyOf: (lane: string) => string,
  spanDecisions: ReadonlyMap<string, LaneDecision | undefined>,
  frozen: ReadonlyMap<string, LaneDecision>,
  decide: (
    held: ReadonlyMap<string, LaneDecision>,
  ) => Map<string, LaneDecision | undefined>,
) {
  const spanned = new Map<string, LaneDecision | undefined>()
  for (const lane of lanes) {
    const key = keyOf(lane)
    if (spanDecisions.has(key)) {
      spanned.set(lane, spanDecisions.get(key))
    }
  }
  const held = new Map(frozen)
  for (const [lane, decision] of spanned) {
    if (decision) {
      held.set(lane, decision)
    } else {
      held.delete(lane)
    }
  }
  const decided = decide(held)
  for (const [lane, decision] of spanned) {
    decided.set(lane, decision)
  }
  return decided
}

const NONE: readonly never[] = []

export interface RowSpanHost extends ConfigSlotSelf {
  laneKey: (lane: string) => string
  anchorAssemblyName: string
  anchorCanon: (refName: string) => string
  lgv: { displayedRegions: readonly DisplayedRegion[] }
}

export function rowSpanViews(self: RowSpanHost) {
  return {
    /**
     * #getter
     * `rows.spans` read, by `laneKey`, the values that do not read left out
     * (`configProblemsOf` names them)
     */
    get rowSpans(): ReadonlyMap<string, RowSpan> {
      const spans: Record<string, string> = getConf(self, ['rows', 'spans'])
      const out = new Map<string, RowSpan>()
      for (const [lane, locString] of Object.entries(spans)) {
        const span = parseRowSpan(locString)
        if (typeof span !== 'string') {
          out.set(self.laneKey(lane), span)
        }
      }
      return out
    },
    /**
     * #getter
     * the mate lanes `rows.spans` names, as it spells them: each draws a row
     * whether or not a record places it
     */
    get spannedLanes(): readonly string[] {
      const anchor = self.laneKey(self.anchorAssemblyName)
      const spans: Record<string, string> = getConf(self, ['rows', 'spans'])
      return Object.keys(spans).filter(lane => {
        const key = self.laneKey(lane)
        return key !== anchor && this.rowSpans.has(key)
      })
    },
    /**
     * #getter
     * the anchor's span, undefined where `rows.spans` names none
     */
    get anchorSpan(): RowSpan | undefined {
      return this.rowSpans.get(self.laneKey(self.anchorAssemblyName))
    },
    /**
     * #getter
     * each spanned mate lane's decision by `laneKey`, one object per
     * lane while the config and displayed regions hold, so a caller
     * comparing decisions by identity sees no change
     */
    get rowSpanDecisions(): ReadonlyMap<string, LaneDecision | undefined> {
      const regions = self.lgv.displayedRegions
      const anchor = this.anchorSpan
      const first = regions[0]
      const pivot = anchor
        ? { refName: self.anchorCanon(anchor.refName), coord: anchor.start }
        : first && { refName: first.refName, coord: first.start }
      const anchorKey = self.laneKey(self.anchorAssemblyName)
      const out = new Map<string, LaneDecision | undefined>()
      for (const [key, span] of this.rowSpans) {
        if (key !== anchorKey) {
          out.set(key, pivot && rowSpanDecision(span, pivot, regions))
        }
      }
      return out
    },
    /** #method */
    isSpannedLane(lane: string) {
      return this.rowSpans.has(self.laneKey(lane))
    },
    /**
     * #method
     * `read()`, or nothing for a spanned lane: a span sets the row, so it
     * opens no hole and states no change against the anchor
     */
    spannedOrNone<T>(lane: string, read: () => readonly T[]): readonly T[] {
      return this.isSpannedLane(lane) ? NONE : read()
    },
  }
}
