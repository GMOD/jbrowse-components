import { recordPath } from '@jbrowse/render-core/marks'
import { canvasWideBlock } from '@jbrowse/render-core/renderBlock'
import { LINK_FOOT_PX } from '@jbrowse/render-core/shaders/linkMarkConsts'
import { ARC_HIT_SLOP_PX } from '@jbrowse/sv-core'

import { junctionData } from '../../RenderAlignmentDataRPC/pileupData.fixture.ts'
import {
  ARC_LINK_MARKS,
  ARC_TICK_FOOT_PX,
  arcBandState,
} from '../renderers/arcMarks.ts'
import {
  JUNCTION_MARK,
  junctionsBandState,
} from '../renderers/junctionMarks.ts'
import { pileupDataFromSamRecords } from '../samRecord.fixture.ts'
import {
  createTestAlignmentsDisplay,
  oneReadWithInterchromMate,
} from '../testUtils.ts'
import { resolveArcBandHover } from './arcHitTest.ts'

import type { WorkerPileupData } from '../../RenderAlignmentDataRPC/types.ts'

// The mismapping floor, off. It defaults to 2 reads clustered at one
// breakpoint, so a one-read fixture draws NOTHING — no arc and no tick — and
// every case here would pass its assertion on an empty section list.
const UNFLOORED_LINKS = {
  readConnections: { show: true },
  filter: [{ field: 'breakpoint.reads', gte: 1 }],
}

type Display = ReturnType<typeof createTestAlignmentsDisplay>['display']

// The breakend feet the band draws: a short horizontal tick lying over the ARM
// a junction keeps. The junctions band's split junctions draw them, and so does
// the per-read band's interchromosomal tick, whose partner is off screen; no
// per-read arc does (ADR-286).
//
// Driven through the model and the band's own link mark, because the thing
// most likely to break is not the geometry — it is the chain from a read's
// strand flags to a screen direction, which crosses the producer, the
// coalescer, the region partition, the feed and the reversal. A unit test of
// the last step passes with any of the earlier ones inverted.

// The horizontal segments in a recorded path: a foot is a moveTo and one
// lineTo at the same y.
function feetIn(d: string) {
  return [...d.matchAll(/M(-?[\d.e]+) (-?[\d.e]+)L(-?[\d.e]+) \2(?=M|$)/g)].map(
    m => ({
      x: Number(m[1]),
      dir: Math.sign(Number(m[3]) - Number(m[1])),
      len: Math.abs(Number(m[3]) - Number(m[1])),
    }),
  )
}

// ctgA:4001 reading into a clipped tail that aligns at `refName`:6001, forward
// or reverse: the junction is ctgA's right edge for the forward read and its
// left edge for the reverse one.
function splitRead(strand: 1 | -1, refName = 'ctgB') {
  return pileupDataFromSamRecords([
    strand === 1
      ? {
          name: 'splitRead',
          flag: 0,
          strand: 1,
          pos: 4001,
          CIGAR: '200M300S',
          SA: `${refName},6001,+,200S300M,60,0;`,
        }
      : {
          name: 'splitRead',
          flag: 16,
          strand: -1,
          pos: 4001,
          CIGAR: '300S200M',
          SA: `${refName},6001,-,300M200S,60,0;`,
        },
  ])
}

// Two contigs side by side, 10 kb each, showing whatever one fetch of ctgA
// found. bpPerPx 40 puts the whole 20 kb in 500 px, so both ends are on screen.
function twoContigDisplay(data: WorkerPileupData) {
  return createTestAlignmentsDisplay({
    config: UNFLOORED_LINKS,
    view: { bpPerPx: 40, offsetPx: 0 },
    regions: [
      { refName: 'ctgA', groups: [{ data }] },
      { refName: 'ctgB', groups: [{ data: {} }] },
    ],
  }).display
}

// ctgA alone, so a connection to ctgB has no second pixel and ticks.
function oneContigDisplay(data: WorkerPileupData, reversed = false) {
  return createTestAlignmentsDisplay({
    config: UNFLOORED_LINKS,
    view: { bpPerPx: 20, offsetPx: 0 },
    regions: [{ reversed, groups: [{ data }] }],
  }).display
}

// The arcs the per-read band paints, through each arc lane's own mark.
function paintedArcs(display: Display) {
  const { renderState } = display
  const state = arcBandState(renderState, renderState.sections[0]!)!
  const recorder = recordPath()
  let count = 0
  for (const [regionIdx, feed] of display.themed.sourceSections[0]!.arcFeeds) {
    count += feed.links.count + feed.crossLinks.count
    for (const mark of ARC_LINK_MARKS.slice(1)) {
      mark.paintBlock(
        recorder.ctx,
        feed,
        canvasWideBlock(regionIdx, renderState.canvasWidth),
        state,
      )
    }
  }
  return { count, d: recorder.d }
}

function paintedJunctions(display: Display) {
  const { renderState } = display
  const section = renderState.sections[0]!
  const recorder = recordPath()
  let count = 0
  for (const [regionIdx, feed] of display.themed.sourceSections[0]!
    .junctionFeeds) {
    count += feed.up.channels.count
    JUNCTION_MARK.up.paintBlock(
      recorder.ctx,
      feed,
      canvasWideBlock(regionIdx, renderState.canvasWidth),
      junctionsBandState(renderState, section),
    )
  }
  return { count, d: recorder.d }
}

test('no per-read arc draws breakend feet, while the junctions band’s split junction does', () => {
  // ctgA:1001 forward, 200 aligned bases then 300 clipped that align at
  // ctgA:3001: a deletion-type split join from 1200 to 3000, and the same
  // junction in the junctions band.
  const sameContig = createTestAlignmentsDisplay({
    config: {
      ...UNFLOORED_LINKS,
      coverage: { show: true },
      junctions: { show: true },
    },
    view: { bpPerPx: 10, offsetPx: 0 },
    regions: [
      {
        groups: [
          {
            data: {
              ...pileupDataFromSamRecords([
                {
                  name: 'splitRead',
                  flag: 0,
                  strand: 1,
                  pos: 1001,
                  CIGAR: '200M300S',
                  SA: 'ctgA,3001,+,200S300M,60,0;',
                },
              ]),
              ...junctionData([
                {
                  start: 1200,
                  end: 3000,
                  count: 10,
                  depth: 10,
                  kind: 'splitForward',
                },
              ]),
            },
          },
        ],
      },
    ],
  }).display
  const splitJoin = paintedArcs(sameContig)
  expect(splitJoin.count).toBe(1)
  expect(feetIn(splitJoin.d)).toEqual([])

  const junction = paintedJunctions(sameContig)
  expect(junction.count).toBe(1)
  expect(feetIn(junction.d).map(f => [f.dir, f.len])).toEqual([
    [-1, LINK_FOOT_PX],
    [1, LINK_FOOT_PX],
  ])

  for (const data of [
    splitRead(1),
    oneReadWithInterchromMate({ mateRefName: 'ctgB', mateBp: 2000 }),
  ]) {
    const betweenChromosomes = paintedArcs(twoContigDisplay(data))
    expect(betweenChromosomes.count).toBe(1)
    expect(feetIn(betweenChromosomes.d)).toEqual([])
  }
})

function paintedTicks(display: Display) {
  const feed = display.themed.sourceSections[0]!.arcFeeds.get(0)!
  const { renderState } = display
  const recorder = recordPath()
  ARC_LINK_MARKS[0]!.paintBlock(
    recorder.ctx,
    feed,
    canvasWideBlock(0, renderState.canvasWidth),
    arcBandState(renderState, renderState.sections[0]!)!,
  )
  return {
    count: feed.ticks.count,
    d: recorder.d,
    lineWidth: recorder.lineWidth,
  }
}

function oneTickFoot(display: Display) {
  const { count, d } = paintedTicks(display)
  expect(count).toBe(1)
  const feet = feetIn(d)
  expect(feet).toHaveLength(1)
  return feet[0]!.dir
}

describe('a tick’s foot lies over the arm its junction keeps', () => {
  test('a forward split read keeps the arm to the left of ctgA’s right edge', () => {
    expect(oneTickFoot(oneContigDisplay(splitRead(1)))).toBe(-1)
  })

  test('a reverse split read keeps the other side', () => {
    expect(oneTickFoot(oneContigDisplay(splitRead(-1)))).toBe(1)
  })

  test('a mate link over the same junction as the forward split read agrees with it', () => {
    // A split read's endpoint IS the junction; a mate link's is the fragment's
    // outer edge, a read length outside it with the read's body pointing back
    // at the junction (`pairOuterDir`). Taking each read's own direction made
    // the two evidence kinds disagree about one junction.
    const pair = oneReadWithInterchromMate({
      mateRefName: 'ctgB',
      mateBp: 2000,
      mateReverse: true,
    })
    expect(oneTickFoot(oneContigDisplay(pair))).toBe(
      oneTickFoot(oneContigDisplay(splitRead(1))),
    )
  })

  test('a reversed region mirrors it on screen', () => {
    expect(oneTickFoot(oneContigDisplay(splitRead(1), true))).toBe(1)
  })

  test('in the read cloud, which ticks a connection whose partner is displayed', () => {
    const display = twoContigDisplay(splitRead(-1))
    display.setDrawnReadConnections('rule')
    expect(oneTickFoot(display)).toBe(1)
  })
})

test('the hover finds a tick by its foot and traces it', () => {
  const display = oneContigDisplay(splitRead(1))
  const { renderState } = display
  const arcBand = renderState.sections[0]!.arcBand!
  const footY = arcBand.down
    ? arcBand.top + 1
    : arcBand.top + arcBand.height - 1
  const { d, lineWidth } = paintedTicks(display)
  const foot = feetIn(d)[0]!
  const stemReach = ARC_HIT_SLOP_PX + lineWidth / 2
  expect(ARC_TICK_FOOT_PX).toBeGreaterThan(stemReach)
  const hoverAt = (dx: number) =>
    resolveArcBandHover(
      foot.x + dx,
      footY,
      display.themed.sourceSections[0]!.arcFeeds,
      arcBandState(renderState, renderState.sections[0]!)!,
      display.renderBlocks,
    )
  const onFoot = hoverAt(foot.dir * ARC_TICK_FOOT_PX)
  expect(onFoot?.hit.kind).toBe('tick')
  expect(feetIn(onFoot!.highlight.d)).toHaveLength(1)
  expect(hoverAt(-foot.dir * ARC_TICK_FOOT_PX)).toBeUndefined()
})

test('a tick’s foot is shorter than a junction’s, so neighbouring ticks’ feet do not join', () => {
  const tickFeet = feetIn(paintedTicks(oneContigDisplay(splitRead(1))).d)
  expect(tickFeet.map(f => f.len)).toEqual([ARC_TICK_FOOT_PX])
  expect(ARC_TICK_FOOT_PX).toBeLessThan(LINK_FOOT_PX)
})
