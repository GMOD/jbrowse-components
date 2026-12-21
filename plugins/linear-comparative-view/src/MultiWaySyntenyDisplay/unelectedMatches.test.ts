import { SimpleFeature } from '@jbrowse/core/util'

import { buildLanes, laneGeometry } from './laneStack.ts'
import { groupFeatures } from './layoutMultiWay.ts'
import {
  unelectedLanesOf,
  unelectedMatchAt,
  unelectedStrip,
} from './unelectedMatches.ts'

import type { RowFrame, Span } from './layoutMultiWay.ts'

const WIDTH = 800

function pairFeature(
  name: string,
  start: number,
  end: number,
  mateRefName: string,
  mateStart: number,
) {
  return new SimpleFeature({
    uniqueId: `${name}-peach`,
    refName: 'chr1',
    start,
    end,
    strand: 1,
    name,
    assemblyName: 'grape',
    mate: {
      assemblyName: 'peach',
      refName: mateRefName,
      start: mateStart,
      end: mateStart + end - start,
      name: `p-${name}`,
    },
  })
}

const peachFrame: RowFrame = {
  refName: 'Pp1',
  min: 1000,
  max: 2000,
  flipped: false,
  alsoOn: [],
  alsoOnMore: 0,
  alsoAt: [],
  fitMin: 1100,
  fitMax: 1400,
}

const axisSpanOf = (refName: string, start: number, end: number) =>
  refName === 'chr1'
    ? ([(start / 1000) * WIDTH, (end / 1000) * WIDTH] as Span)
    : undefined

function stackOf(
  features: SimpleFeature[],
  frame: RowFrame | undefined,
  geneLabelPx = 0,
) {
  const groups = groupFeatures(features)
  return buildLanes({
    assemblyNames: ['grape', 'peach'],
    groups,
    anchorSpans: new Map(
      groups.map(g => [
        g.key,
        axisSpanOf('chr1', g.anchor.start, g.anchor.end)!,
      ]),
    ),
    rowFrames: new Map([['peach', frame]]),
    axisSpanOf,
    axisSegmentsOf: (refName, start, end) => {
      const span = axisSpanOf(refName, start, end)
      return span ? [{ start, end, px: span }] : []
    },
    anchorBpPerPx: 1000 / WIDTH,
    anchorRegionSpans: [[0, WIDTH]],
    contigOf: () => undefined,
    refNameAliasOf: () => undefined,
    width: WIDTH,
    geometry: laneGeometry(240, 2, false, geneLabelPx),
  })
}

const features = [
  pairFeature('g1', 100, 200, 'Pp1', 1100),
  pairFeature('g2', 300, 400, 'Pp7', 50_000),
  pairFeature('g3', 600, 700, 'Pp1', 900_000),
]

test('a lane marks the anchors whose match is off the contig or block it drew', () => {
  const [peach] = unelectedLanesOf(stackOf(features, peachFrame), 0)
  const { matches } = peach!
  expect(matches.keys).toEqual(['g2', 'g3'])
  expect(matches.mateRefNameDict).toEqual(['Pp7', 'Pp1'])
  expect([...matches.starts]).toEqual([300, 600])
  expect(Array.from(matches.mateStarts)).toEqual([50_000, 900_000])
})

test('a lane with no frame yet marks nothing', () => {
  const [peach] = unelectedLanesOf(stackOf(features, undefined), 0)
  expect(peach!.matches.keys).toEqual([])
})

test('a mark names the locus its matches sit at, and pins the anchor group', () => {
  const [peach] = unelectedLanesOf(stackOf(features, peachFrame), 0)
  const strip = unelectedStrip(peach!, WIDTH, { scale: 1, offset: 0 })
  expect(unelectedMatchAt(peach!, strip, 240, 1)).toEqual({
    refName: 'Pp7',
    start: 50_000,
    end: 50_100,
    count: 1,
    groupKey: 'g2',
  })
  expect(unelectedMatchAt(peach!, strip, 80, 1)).toBeUndefined()
})

test("the marks sit at the lane's foot, below its gene labels and its header", () => {
  const stack = stackOf(features, peachFrame, 14)
  const lane = stack.lanes[1]!
  const [peach] = unelectedLanesOf(stack, 14)
  expect(peach!.top).toBe(lane.glyphTop + stack.glyphHeight + 14)
  expect(peach!.top + peach!.markPx).toBeLessThanOrEqual(lane.bandEnd)
})

test('of one gene matching twice on a contig, a mark names the match nearer the lane', () => {
  const twin = (id: string, mateStart: number) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'chr1',
      start: 800,
      end: 900,
      strand: 1,
      name: 'g4',
      assemblyName: 'grape',
      mate: {
        assemblyName: 'peach',
        refName: 'Pp1',
        start: mateStart,
        end: mateStart + 100,
      },
    })
  for (const order of [
    [900_000, 50_000],
    [50_000, 900_000],
  ]) {
    const [peach] = unelectedLanesOf(
      stackOf(
        [...features, ...order.map((at, i) => twin(`g4-${i}`, at))],
        peachFrame,
      ),
      0,
    )
    const strip = unelectedStrip(peach!, WIDTH, { scale: 1, offset: 0 })
    expect(unelectedMatchAt(peach!, strip, 680, 1)).toMatchObject({
      start: 50_000,
      count: 2,
    })
  }
})
