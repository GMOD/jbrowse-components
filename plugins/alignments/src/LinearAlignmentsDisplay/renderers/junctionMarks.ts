import {
  defineMark,
  linkLabelAnchor,
  linkMark,
  withPassId,
} from '@jbrowse/render-core/marks'
import { canvasWideBlock } from '@jbrowse/render-core/renderBlock'
import { YSCALEBAR_LABEL_OFFSET } from '@jbrowse/wiggle-core/constants'

import {
  JUNCTION_HITS,
  JUNCTION_LANES,
  JUNCTION_LANE_SIDE,
  JUNCTION_MAX_STROKE_PX,
  junctionColor,
} from '../../features/junctions/bandFeed.ts'
import {
  JUNCTION_APEX_CLEARANCE_PX,
  junctionLabelSpanPx,
} from '../../features/junctions/computeOverlay.ts'
import { junctionClass } from '../../features/junctions/junctionClass.ts'
import { layOutJunctionCounts } from '../../features/junctions/labelLayout.ts'
import { sectionRenderState } from './rendererTypes.ts'

import type {
  JunctionLane,
  JunctionsBandFeed,
  JunctionSide,
} from '../../features/junctions/bandFeed.ts'
import type {
  JunctionCountAnchor,
  Keepout,
} from '../../features/junctions/labelLayout.ts'
import type {
  DisplayRenderState,
  RenderState,
  SectionRender,
} from './rendererTypes.ts'
import type { LinkParams, Mark } from '@jbrowse/render-core/marks'

/** One side's band in screen px: where its arcs stand and the box that clips them. */
export interface JunctionsBand {
  top: number
  height: number
  clipTop: number
  clipHeight: number
}

/** A section's render state with the band each side's arcs draw in. */
export interface JunctionsBandState extends RenderState {
  junctions: Record<JunctionSide, JunctionsBand | undefined>
}

/** The state the junctions marks draw and hit-test a section's bands by. */
export function junctionsBandState(
  state: DisplayRenderState,
  sec: SectionRender,
): JunctionsBandState {
  return {
    ...sectionRenderState(state, sec),
    junctions: junctionsBandsOf(state, sec),
  }
}

/**
 * Where a section's two sides draw. Up arcs hang off the histogram's zero
 * line, one scalebar offset above the coverage band's bottom, and may rise
 * into its top margin; down arcs hang from the top of the strip the layout
 * reserved, short of its bottom by the room a count label needs past an apex.
 * A strip stacked above the coverage band takes the up arcs instead: they
 * stand on its floor, short of its top by the same label room, and nothing
 * draws down.
 */
export function junctionsBandsOf(
  state: DisplayRenderState,
  sec: SectionRender,
): JunctionsBandState['junctions'] {
  const upHeight = state.coverage.height - 2 * YSCALEBAR_LABEL_OFFSET
  const { junctionsBand } = sec
  const stripHeight = (junctionsBand?.height ?? 0) - JUNCTION_APEX_CLEARANCE_PX
  const strip = junctionsBand && stripHeight > 0 ? junctionsBand : undefined
  return junctionsBand?.above
    ? {
        up: strip
          ? {
              top: strip.top + JUNCTION_APEX_CLEARANCE_PX,
              height: stripHeight,
              clipTop: strip.top,
              clipHeight: strip.height,
            }
          : undefined,
        down: undefined,
      }
    : {
        up:
          upHeight > 0
            ? {
                top: sec.coverageTopOffset + YSCALEBAR_LABEL_OFFSET,
                height: upHeight,
                clipTop: sec.coverageTopOffset,
                clipHeight: state.coverage.height,
              }
            : undefined,
        down: strip
          ? {
              top: strip.top,
              height: stripHeight,
              clipTop: strip.top,
              clipHeight: strip.height,
            }
          : undefined,
      }
}

// A join between two references has no span to plot, so its dome is half as
// tall as its two feet are apart, held at the band's reach, as the read
// connections' `arcCrossLink` draws one.
function laneParams(
  band: JunctionsBand,
  state: RenderState,
  lane: JunctionLane,
) {
  return {
    reverse: JUNCTION_LANE_SIDE[lane] === 'down',
    rowOffsetPx: band.top,
    rowHeight: band.height,
    domain: [0, 1] as [number, number],
    scaleType: 'linear' as const,
    regions: state.linkRegions,
    linkShape: 'dome' as const,
    valued: lane === 'up' || lane === 'down',
    sizePx: 1,
    sizeScale: {
      domain: [1, JUNCTION_MAX_STROKE_PX] as [number, number],
      scale: 'linear' as const,
      range: [1, JUNCTION_MAX_STROKE_PX] as [number, number],
    },
  } satisfies LinkParams
}

const NO_BAND: JunctionsBand = { top: 0, height: 0, clipTop: 0, clipHeight: 0 }

const PASS_ID: Record<JunctionLane, string> = {
  up: 'junctionsUp',
  down: 'junctionsDown',
  crossUp: 'junctionsCrossUp',
  crossDown: 'junctionsCrossDown',
}

function laneMark(lane: JunctionLane) {
  const side = JUNCTION_LANE_SIDE[lane]
  return defineMark({
    shape: withPassId(linkMark, PASS_ID[lane]),
    channels: (f: JunctionsBandFeed) => f[lane],
    params: (s: JunctionsBandState) =>
      laneParams(s.junctions[side] ?? NO_BAND, s, lane),
    enabled: (s: JunctionsBandState) => s.junctions[side] !== undefined,
  })
}

/**
 * The junctions by lane: a dome from donor to acceptor whose apex plots the
 * junction's span and whose stroke its read count, and a join between two
 * references, whose dome its feet's distance apart sizes. Each spans the
 * view, so a junction crosses a collapsed intron, or a seam, whole.
 */
export const JUNCTION_MARK: Record<
  JunctionLane,
  Mark<JunctionsBandFeed, JunctionsBandState>
> = {
  up: laneMark('up'),
  down: laneMark('down'),
  crossUp: laneMark('crossUp'),
  crossDown: laneMark('crossDown'),
}

/** `JUNCTION_MARK` in `JUNCTION_LANES` order, for the uploads and the hit chain. */
export const JUNCTION_MARKS = JUNCTION_LANES.map(lane => JUNCTION_MARK[lane])

/** Each side's marks in paint order, the joins between references last. */
export const JUNCTION_SIDE_MARKS: Record<
  JunctionSide,
  Mark<JunctionsBandFeed, JunctionsBandState>[]
> = {
  up: [JUNCTION_MARK.up, JUNCTION_MARK.crossUp],
  down: [JUNCTION_MARK.down, JUNCTION_MARK.crossDown],
}

/**
 * The count labels of every section, each where its mark says a label stands
 * (`linkLabelAnchor`): the apex, or over the middle of the stretch in view for
 * a junction the view sits inside. An arc too narrow on screen for its count
 * gets none, nor does one with nothing on the canvas. Counts that would
 * overprint are set apart, and kept off `keepouts` (`layOutJunctionCounts`).
 */
export function junctionLabels(
  state: DisplayRenderState,
  sectionFeeds: readonly (ReadonlyMap<number, JunctionsBandFeed> | undefined)[],
  keepouts: readonly Keepout[] = [],
) {
  const labels: JunctionCountAnchor[] = []
  state.sections.forEach((sec, s) => {
    const feeds = sectionFeeds[s]
    if (!feeds || feeds.size === 0) {
      return
    }
    const bandState = junctionsBandState(state, sec)
    for (const lane of JUNCTION_LANES) {
      const band = bandState.junctions[JUNCTION_LANE_SIDE[lane]]
      if (band) {
        const params = laneParams(band, bandState, lane)
        for (const [regionIdx, feed] of feeds) {
          const block = canvasWideBlock(regionIdx, state.canvasWidth)
          const hits = feed[JUNCTION_HITS[lane]]
          for (let i = 0; i < hits.length; i++) {
            const junction = hits[i]!
            const { key, count, kind } = junction
            const apex = linkLabelAnchor(
              feed[lane],
              block,
              bandState,
              params,
              i,
            )
            if (
              apex &&
              2 * apex.halfWidth >= junctionLabelSpanPx(count) &&
              apex.x >= 0 &&
              apex.x <= state.canvasWidth
            ) {
              labels.push({
                key: `${s}:${key}`,
                x: apex.x,
                y: apex.y,
                count,
                halfWidth: apex.halfWidth,
                junctionClass: junctionClass(kind),
                color: junctionColor(junction, state.colors),
              })
            }
          }
        }
      }
    }
  })
  return layOutJunctionCounts(
    labels,
    state.canvasWidth,
    state.linkRegions,
    keepouts,
  )
}
