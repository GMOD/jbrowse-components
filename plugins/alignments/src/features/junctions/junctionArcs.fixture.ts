import {
  junctionsBandsOf,
  junctionLabels,
} from '../../LinearAlignmentsDisplay/renderers/junctionMarks.ts'
import {
  makeTestPalette,
  makeTestRenderState,
} from '../../LinearAlignmentsDisplay/testUtils.ts'
import {
  JUNCTION_LANES,
  JUNCTION_LANE_SIDE,
  buildJunctionsBandFeeds,
} from './bandFeed.ts'
import { mergeJunctions } from './junctions.ts'

import type { WorkerPileupData } from '../../RenderAlignmentDataRPC/types.ts'
import type { JunctionFilter } from '../../shared/types.ts'
import type { RegionInfo } from '../arcs/arcTypes.ts'

export interface TestDisplayedRegion extends RegionInfo {
  reversed?: boolean
}

export interface ComputeJunctionArcsOpts extends JunctionFilter {
  rpcDataMap: ReadonlyMap<number, WorkerPileupData>
  visibleBlocks: {
    refName: string
    displayedRegionIndex: number
  }[]
  /**
   * The view's displayed regions, drawn abutting from x 0 at 1px per bp; one
   * covering all of chr1 when absent.
   */
  displayed?: TestDisplayedRegion[]
  viewWidthPx: number
  coverageHeight: number
  junctionsHeight: number
  downJunctionKeys: ReadonlySet<string>
}

const ALL_OF_CHR1: TestDisplayedRegion[] = [
  { refName: 'chr1', start: 0, end: 2 ** 31, displayedRegionIndex: 0 },
]

const COLORS = {
  colorFwdStrand: [1, 0, 0],
  colorRevStrand: [0, 0, 1],
  colorPairLR: [0.5, 0.5, 0.5],
  readCategoryColors: makeTestPalette().readCategoryColors,
  colorThroughHidden: makeTestPalette().colorThroughHidden,
} satisfies Parameters<typeof buildJunctionsBandFeeds>[0]['colors']

// The view's region table for regions laid out left to right, a reversed one
// anchored on its end and counting down.
function linkRegionsOf(displayed: TestDisplayedRegion[]) {
  let px = 0
  return displayed.map(r => {
    const anchorPx = px
    px += r.end - r.start
    return {
      anchorPx,
      anchorBp: r.reversed ? r.end : r.start,
      signedPxPerBp: r.reversed ? -1 : 1,
    }
  })
}

// The merge, the feed and the marks' label placement composed: every junction
// the marks draw, tagged with its side and lane, the displayed regions its
// feet are filed under and its count label where one shows (x in canvas px, y
// from its band's top), ascending by score.
export function computeJunctionArcs(opts: ComputeJunctionArcsOpts) {
  const displayed = opts.displayed ?? ALL_OF_CHR1
  const junctions = [
    ...mergeJunctions(
      opts.visibleBlocks.flatMap(r => {
        const data = opts.rpcDataMap.get(r.displayedRegionIndex)
        return data ? [{ refName: r.refName, data }] : []
      }),
      opts,
    ).values(),
  ]
  const feeds = buildJunctionsBandFeeds({
    junctions,
    downJunctionKeys: opts.downJunctionKeys,
    displayed,
    colors: COLORS,
  })
  const state = makeTestRenderState({
    canvasWidth: opts.viewWidthPx,
    canvasHeight: 400,
    coverage: { height: opts.coverageHeight },
    linkRegions: linkRegionsOf(displayed),
    sections: [
      {
        pileupTopOffset: 200,
        coverageTopOffset: 0,
        pileupClipTop: 200,
        pileupClipHeight: 200,
        connectorClipHeight: 0,
        junctionsBand: {
          top: opts.coverageHeight,
          height: opts.junctionsHeight,
          above: false,
        },
      },
    ],
  })
  const bands = junctionsBandsOf(state, state.sections[0]!)
  const labels = new Map(
    junctionLabels(state, [feeds]).map(label => [label.key, label]),
  )
  return [...feeds]
    .flatMap(([regionIndex, feed]) =>
      JUNCTION_LANES.flatMap(lane =>
        feed[lane].hits.map((j, i) => {
          const side = JUNCTION_LANE_SIDE[lane]
          const label = labels.get(`0:${j.key}`)
          return {
            start: j.start,
            end: j.end,
            refName: j.refName,
            endRefName: j.endRefName,
            score: j.count,
            strand: j.strand,
            motif: j.motif,
            side,
            lane,
            regionIndex,
            endRegionIndex: feed[lane].channels.x2Region[i]!,
            y: feed[lane].channels.y![i]!,
            size: feed[lane].channels.size![i]!,
            feet: feed[lane].channels.feet![i]!,
            label: label && {
              x: label.x,
              y: label.y - (bands[side]?.top ?? 0),
            },
          }
        }),
      ),
    )
    .sort((a, b) => a.score - b.score)
}
