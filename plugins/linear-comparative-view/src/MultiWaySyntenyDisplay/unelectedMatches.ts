import {
  OFFSCREEN_MATE_HEIGHT_PX,
  forEachPlacedMark,
  laneContigBp,
  offscreenMateAt,
  offscreenMateMarks,
} from '../LinearSyntenyDisplay/drawOffscreenMates.ts'
import { isNamedRecord } from '../syntenyMate.ts'
import { isPieceLane } from './copyLane.ts'

import type { OffscreenMateLane } from '../LinearSyntenyDisplay/drawOffscreenMates.ts'
import type { OffscreenMateData } from '../LinearSyntenyRPC/collectOffscreenMates.ts'
import type { Lane, LaneStack } from './laneStack.ts'
import type { LaneMap } from './multiwayRenderTypes.ts'
import type { Feature } from '@jbrowse/core/util'

/** `keys` holds each entry's anchor group key */
export interface UnelectedMatches extends OffscreenMateData {
  keys: string[]
}

/**
 * The matches `lane` holds for anchor genes or blocks in view that it draws
 * no ribbon for, because they sit on a contig or block the lane did not
 * elect: one entry per match, placed at its anchor's span. `anchorBpPerPx`
 * puts the anchor's px in anchor bp, the unit the off-screen mate strip reads.
 */
export function unelectedMatchesOf(
  anchor: Pick<Lane, 'placements'>,
  lane: Pick<Lane, 'assemblyName' | 'placements' | 'frame'>,
  anchorBpPerPx: number,
): UnelectedMatches {
  const keys: string[] = []
  const dict: string[] = []
  const ids = new Map<string, number>()
  const counts: number[] = []
  const alignedBp: number[] = []
  const starts: number[] = []
  const ends: number[] = []
  const mateRefNameIds: number[] = []
  const lengths: number[] = []
  const mateStarts: number[] = []
  const mateEnds: number[] = []
  if (lane.frame) {
    for (const [key, { group, spans }] of anchor.placements) {
      const span = spans[0]
      const mates = group.mates.get(lane.assemblyName)
      if (span && mates && !lane.placements.has(key)) {
        for (const mate of mates) {
          let id = ids.get(mate.refName)
          if (id === undefined) {
            id = dict.length
            dict.push(mate.refName)
            ids.set(mate.refName, id)
            counts.push(0)
            alignedBp.push(0)
          }
          const bp = mate.end - mate.start
          counts[id]!++
          alignedBp[id]! += bp
          keys.push(key)
          starts.push(Math.min(...span) * anchorBpPerPx)
          ends.push(Math.max(...span) * anchorBpPerPx)
          mateRefNameIds.push(id)
          lengths.push(bp)
          mateStarts.push(mate.start)
          mateEnds.push(mate.end)
        }
      }
    }
  }
  return {
    keys,
    mateRefNameDict: dict,
    counts: Uint32Array.from(counts),
    alignedBp: Float64Array.from(alignedBp),
    starts: Float64Array.from(starts),
    ends: Float64Array.from(ends),
    mateRefNameIds: Uint32Array.from(mateRefNameIds),
    lengths: Float32Array.from(lengths),
    mateStarts,
    mateEnds,
  }
}

export interface UnelectedLane {
  assemblyName: string
  label: string
  canon: (refName: string) => string
  /** the stretch the lane draws, where the matches on its contig are */
  drawn?: { refName: string; lo: number; hi: number }
  /** content y of the strip's top, the lane's foot below its gene labels */
  top: number
  /** the marks' height: the full mark, or the room above the next lane's band */
  markPx: number
  anchorBpPerPx: number
  matches: UnelectedMatches
}

function noPlacements(): Lane['placements'] {
  return new Map()
}

export function unelectedLanesOf(
  { lanes, glyphHeight }: LaneStack,
  geneLabelPx: number,
): UnelectedLane[] {
  const anchor = lanes.find(lane => lane.isAnchor)
  const byLane = new Map<string, Lane['placements']>()
  for (const [key, placement] of anchor?.placements ?? []) {
    for (const name of placement.group.mates.keys()) {
      const own = byLane.get(name) ?? noPlacements()
      own.set(key, placement)
      byLane.set(name, own)
    }
  }
  return anchor
    ? lanes.flatMap(lane =>
        // a spanned lane elects nothing, so a tick there would pin nothing
        lane.isAnchor || isPieceLane(lane.assemblyName) || lane.frame?.span
          ? []
          : [
              {
                assemblyName: lane.assemblyName,
                label: lane.label,
                canon: lane.canon,
                ...(lane.frame && {
                  drawn: {
                    refName: lane.frame.refName,
                    lo: lane.frame.fitMin,
                    hi: lane.frame.fitMax,
                  },
                }),
                top: lane.glyphTop + glyphHeight + geneLabelPx,
                markPx: Math.max(
                  1,
                  Math.min(
                    OFFSCREEN_MATE_HEIGHT_PX,
                    lane.bandEnd - lane.glyphTop - glyphHeight - geneLabelPx,
                  ),
                ),
                anchorBpPerPx: anchor.bpPerPx,
                matches: unelectedMatchesOf(
                  {
                    placements: byLane.get(lane.assemblyName) ?? noPlacements(),
                  },
                  lane,
                  anchor.bpPerPx,
                ),
              },
            ],
      )
    : []
}

/** `view` carries the marks with a pan or zoom in flight */
export function unelectedStrip(
  { matches, anchorBpPerPx, markPx }: UnelectedLane,
  width: number,
  view: LaneMap,
): OffscreenMateLane {
  return {
    datasets: [matches],
    mateBand: { lo: 0, hi: 0 },
    bpPerPx: anchorBpPerPx / view.scale,
    offsetPx: -view.offset,
    side: 'top',
    width,
    height: 3 * markPx,
  }
}

/**
 * The contig the mark under `x`, `y` (strip px) names, how many of its
 * matches sit under the pointer, and the one whose anchor is nearest it: its
 * locus and anchor group
 */
export function unelectedMatchAt(
  lane: UnelectedLane,
  strip: OffscreenMateLane,
  x: number,
  y: number,
) {
  const hit = offscreenMateAt(strip, x, y)
  const { matches } = lane
  const under: number[] = []
  if (hit) {
    forEachPlacedMark(
      strip,
      laneContigBp(strip.datasets),
      (_data, _d, i, mx, w, clearsContigFloor) => {
        if (
          clearsContigFloor &&
          x >= mx &&
          x <= mx + w &&
          matches.mateRefNameDict[matches.mateRefNameIds[i]!] === hit.refName
        ) {
          under.push(i)
        }
      },
    )
  }
  const distance = (i: number) =>
    Math.abs(
      (matches.starts[i]! + matches.ends[i]!) / 2 / strip.bpPerPx -
        strip.offsetPx -
        x,
    )
  const fromDrawn = (i: number) =>
    lane.drawn?.refName === hit?.refName && lane.drawn
      ? Math.max(
          0,
          lane.drawn.lo - matches.mateEnds[i]!,
          matches.mateStarts[i]! - lane.drawn.hi,
        )
      : 0
  const nearer = (i: number, best: number) =>
    distance(i) < distance(best) ||
    (distance(i) === distance(best) && fromDrawn(i) < fromDrawn(best))
  const nearest = under.reduce<number | undefined>(
    (best, i) => (best === undefined || nearer(i, best) ? i : best),
    undefined,
  )
  return hit && nearest !== undefined
    ? {
        refName: hit.refName,
        start: matches.mateStarts[nearest]!,
        end: matches.mateEnds[nearest]!,
        count: under.length,
        groupKey: matches.keys[nearest]!,
      }
    : undefined
}

/** each lane's marks as one SVG path, so overlapping marks fill once */
export function unelectedMarkPaths(
  stack: LaneStack,
  geneLabelPx: number,
  width: number,
  view: LaneMap,
) {
  return unelectedLanesOf(stack, geneLabelPx).flatMap(lane => {
    const d = offscreenMateMarks([unelectedStrip(lane, width, view)])
      .flatMap(({ count, xs, widths, strip }) =>
        Array.from(
          { length: count },
          (_, i) =>
            `M${xs[i]} ${strip.markY}h${widths[i]}v${strip.markHeight}h${-widths[i]!}z`,
        ),
      )
      .join('')
    return d ? [{ assemblyName: lane.assemblyName, top: lane.top, d }] : []
  })
}

/**
 * Whether a source's lanes tick their unelected matches: a gene-pair source,
 * every record named. An alignment source's matches tile its lanes into bars,
 * and one named record among its chains does not make it a gene table.
 */
export function ticksUnelectedMatches(features: readonly Feature[]) {
  return features.length > 0 && features.every(isNamedRecord)
}
