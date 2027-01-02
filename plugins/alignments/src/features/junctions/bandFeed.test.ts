import {
  abgrAlpha,
  normalizedRgbToABGR,
  withAbgrAlpha,
} from '@jbrowse/core/util/colorBits'
import { linkFeet } from '@jbrowse/render-core/marks'
import { YSCALEBAR_LABEL_OFFSET } from '@jbrowse/wiggle-core/constants'

import { makeTestPalette } from '../../LinearAlignmentsDisplay/testUtils.ts'
import {
  junctionData,
  makePileupDataResult,
} from '../../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { arcCategoryColor } from '../../shaders/palettes.ts'
import {
  JUNCTION_MAX_STROKE_PX,
  JUNCTION_WIDEST_OPACITY,
  buildJunctionsBandFeeds,
  inPaintOrder,
  junctionColor,
  junctionFootRegions,
  junctionOpacity,
  junctionStrokeWidth,
  regionFinder,
} from './bandFeed.ts'
import { computeJunctionArcs } from './junctionArcs.fixture.ts'
import {
  SPLIT_JUNCTION_CLASSES,
  kindFootDirections,
  splitClassOf,
} from './junctionClass.ts'
import { junctionKey } from './junctions.ts'

import type { JunctionKind } from './junctionClass.ts'
import type { MergedJunction } from './junctions.ts'

function junction(
  start: number,
  end: number,
  kind: JunctionKind = 'splice',
): MergedJunction {
  return {
    key: junctionKey({ refName: 'chr1', start, end, kind }),
    refName: 'chr1',
    start,
    endRefName: 'chr1',
    end,
    feet: kindFootDirections(kind),
    count: 5,
    fwd: 0,
    rev: 0,
    strand: kind === 'splice' ? -1 : 0,
    motif: 0,
    kind,
    split: splitClassOf(kind),
    splitFraction: undefined,
    mapq0: [0, 0] as const,
    readGap: undefined,
  }
}

test('a split junction paints its read arc color, a gap deletion the deletion-type one, a splice junction its strand', () => {
  const colors = makeTestPalette({
    colorRevStrand: [0, 0, 1],
    colorPairLR: [0.5, 0.5, 0.5],
    readCategoryColors: {
      splitSameStrand: [1, 0.8, 0],
      splitDuplication: [0.4, 0.8, 0.8],
      pairRL: [0, 0.5, 0.5],
    },
  })
  const feeds = buildJunctionsBandFeeds({
    junctions: [
      junction(100, 500),
      junction(200, 900, 'splitBack'),
      junction(300, 400, 'splitForward'),
      junction(300, 400, 'gapDeletion'),
    ],
    downJunctionKeys: new Set(),
    displayed: [
      { refName: 'chr1', start: 0, end: 10_000, displayedRegionIndex: 0 },
    ],
    colors,
  })
  const feed = feeds.get(0)!
  expect([...(feed.up.channels.color as Uint32Array)]).toEqual([
    normalizedRgbToABGR(...colors.colorRevStrand),
    normalizedRgbToABGR(...arcCategoryColor(colors, 'splitBack')),
    normalizedRgbToABGR(...arcCategoryColor(colors, 'splitForward')),
    normalizedRgbToABGR(...arcCategoryColor(colors, 'splitForward')),
  ])
  expect(arcCategoryColor(colors, 'splitBack')).toEqual(
    colors.readCategoryColors.splitDuplication,
  )
})

test('a split junction draws the feet its class names, a splice junction and a gap deletion none', () => {
  const feeds = buildJunctionsBandFeeds({
    junctions: [
      junction(100, 500),
      junction(200, 900, 'splitForward'),
      junction(300, 400, 'splitBack'),
      junction(400, 800, 'splitInvLL'),
      junction(500, 600, 'splitInvRR'),
      junction(600, 900, 'gapDeletion'),
    ],
    downJunctionKeys: new Set(),
    displayed: [
      { refName: 'chr1', start: 0, end: 10_000, displayedRegionIndex: 0 },
    ],
    colors: makeTestPalette(),
  })
  expect([...feeds.get(0)!.up.channels.feet!]).toEqual([
    0,
    linkFeet(-1, 1),
    linkFeet(1, -1),
    linkFeet(-1, -1),
    linkFeet(1, 1),
    0,
  ])
})

test('a stroke runs 1 to 6 px on a log10 scale of the read count', () => {
  expect(junctionStrokeWidth(1)).toBe(1)
  expect(junctionStrokeWidth(57)).toBeCloseTo(1.25 * Math.log10(58), 12)
  expect(junctionStrokeWidth(16_944)).toBeCloseTo(5.29, 2)
  expect(junctionStrokeWidth(1_000_000)).toBe(JUNCTION_MAX_STROKE_PX)
  expect(JUNCTION_MAX_STROKE_PX).toBe(6)
})

test('a 1 px arc paints opaque and the widest at the floor opacity, the color its hue', () => {
  const colors = makeTestPalette({ colorRevStrand: [0, 0, 1] })
  const feeds = buildJunctionsBandFeeds({
    junctions: [
      { ...junction(100, 500), count: 1 },
      { ...junction(200, 900), count: 1_000_000 },
    ],
    downJunctionKeys: new Set(),
    displayed: [
      { refName: 'chr1', start: 0, end: 10_000, displayedRegionIndex: 0 },
    ],
    colors,
  })
  const [thin, widest] = feeds.get(0)!.up.channels.color as Uint32Array
  const hue = normalizedRgbToABGR(...colors.colorRevStrand)
  expect(junctionOpacity(1)).toBe(1)
  expect(junctionOpacity(1_000_000)).toBeCloseTo(JUNCTION_WIDEST_OPACITY, 12)
  expect(JUNCTION_WIDEST_OPACITY).toBe(0.55)
  expect(thin).toBe(hue)
  expect(widest).toBe(withAbgrAlpha(hue, Math.round(255 * 0.55)))
  expect(abgrAlpha(junctionColor(junction(200, 900), colors))).toBe(255)
})

// chrA's displayed region then chrB's, each 10 kb.
const TWO_CHROMOSOMES = [
  { refName: 'chrA', start: 0, end: 10_000, displayedRegionIndex: 0 },
  { refName: 'chrB', start: 0, end: 10_000, displayedRegionIndex: 1 },
]

function join(
  feet: readonly [number, number],
  endRefName = 'chrB',
): MergedJunction {
  const j = {
    refName: 'chrA',
    start: 9000,
    endRefName,
    end: 1000,
    feet,
    kind: 'splitInterchrom' as const,
  }
  return {
    ...j,
    key: junctionKey(j),
    count: 6,
    fwd: 0,
    rev: 0,
    strand: 0,
    motif: 0,
    split: undefined,
    splitFraction: 0.2,
    mapq0: [0, 0],
    readGap: undefined,
  }
}

test('a join between two displayed chromosomes draws from the region of its start to the region of its end, in the inter-chromosomal color, with its own feet', () => {
  const colors = makeTestPalette({
    readCategoryColors: { interchrom: [0.5, 0.25, 0] },
  })
  const orientations = [
    [-1, 1],
    [-1, -1],
    [1, 1],
    [1, -1],
  ] as const
  const feed = buildJunctionsBandFeeds({
    junctions: orientations.map(f => join(f)),
    downJunctionKeys: new Set(),
    displayed: TWO_CHROMOSOMES,
    colors,
  }).get(0)!
  expect(feed.up.channels.count).toBe(0)
  expect([...feed.crossUp.channels.x]).toEqual([9000, 9000, 9000, 9000])
  expect([...feed.crossUp.channels.x2]).toEqual([1000, 1000, 1000, 1000])
  expect([...feed.crossUp.channels.x2Region]).toEqual([1, 1, 1, 1])
  expect([...feed.crossUp.channels.feet!]).toEqual(
    orientations.map(([start, end]) => linkFeet(start, end)),
  )
  expect(new Set(feed.crossUp.channels.color as Uint32Array)).toEqual(
    new Set([
      withAbgrAlpha(
        normalizedRgbToABGR(...colors.readCategoryColors.interchrom),
        Math.round(255 * junctionOpacity(6)),
      ),
    ]),
  )
})

test('a join to a late scaffold draws from the scaffold, its feet swapped with its ends', () => {
  const [first, second] = TWO_CHROMOSOMES
  const feeds = buildJunctionsBandFeeds({
    junctions: [join([-1, 1])],
    downJunctionKeys: new Set(),
    displayed: [first!, { ...second!, displayedRegionIndex: 600 }],
    regionCount: 1000,
    colors: makeTestPalette(),
  })
  expect([...feeds.keys()]).toEqual([600])
  const { x, x2, x2Region, feet } = feeds.get(600)!.crossUp.channels
  expect([x[0], x2[0], x2Region[0], feet![0]]).toEqual([
    1000,
    9000,
    0,
    linkFeet(1, -1),
  ])
})

test("the paint order puts a side's joins after its junctions within one reference, each the fewest reads first", () => {
  const heavy = { ...junction(100, 500), count: 200 }
  const light = { ...junction(200, 300), count: 2 }
  const lightJoin = { ...join([-1, 1]), count: 2 }
  const heavyJoin = { ...join([1, 1]), count: 9 }
  expect(inPaintOrder([heavyJoin, heavy, lightJoin, light])).toEqual([
    light,
    heavy,
    lightJoin,
    heavyJoin,
  ])
})

test('a join hangs in the strip below coverage when its placement sends it there', () => {
  const j = join([-1, 1])
  const feed = buildJunctionsBandFeeds({
    junctions: [j],
    downJunctionKeys: new Set([j.key]),
    displayed: TWO_CHROMOSOMES,
    colors: makeTestPalette(),
  }).get(0)!
  expect([feed.crossUp.channels.count, feed.crossDown.channels.count]).toEqual([
    0, 1,
  ])
  expect(feed.crossDown.hits).toEqual([j])
})

test('a join whose partner chromosome no region displays draws nothing', () => {
  expect(
    buildJunctionsBandFeeds({
      junctions: [join([-1, 1], 'chrC')],
      downJunctionKeys: new Set(),
      displayed: TWO_CHROMOSOMES,
      colors: makeTestPalette(),
    }).size,
  ).toBe(0)
})

test('a join’s count stands as high as its dome, half its feet’s distance apart on screen, held at the band’s reach', () => {
  const arc = (start: number, end: number) =>
    computeJunctionArcs({
      rpcDataMap: new Map([
        [
          0,
          makePileupDataResult(
            junctionData([
              {
                start,
                end,
                count: 6,
                kind: 'splitInterchrom',
                endRefName: 'chrB',
                feet: [-1, 1],
              },
            ]),
          ),
        ],
      ]),
      visibleBlocks: [
        { refName: 'chrA', displayedRegionIndex: 0 },
        { refName: 'chrB', displayedRegionIndex: 1 },
      ],
      displayed: TWO_CHROMOSOMES,
      minReads: 0,
      viewWidthPx: 20_000,
      coverageHeight: 200,
      junctionsHeight: 0,
      downJunctionKeys: new Set(),
    })[0]!
  const near = arc(9970, 30)
  const far = arc(8000, 3000)
  const baseline = 200 - 2 * YSCALEBAR_LABEL_OFFSET
  expect(near).toMatchObject({
    lane: 'crossUp',
    regionIndex: 0,
    endRegionIndex: 1,
  })
  expect(near.label!.x).toBeCloseTo(10_000, 6)
  expect(baseline - near.label!.y).toBeCloseTo(30, 0)
  expect(far.label!.x).toBeCloseTo(10_500, 6)
  expect(baseline - far.label!.y).toBeCloseTo(
    baseline - 0.5 * junctionStrokeWidth(6),
    0,
  )
})

// A split view launched at a junction shows each breakend's panel as two
// regions sharing the base there; the foot runs in the one its arm lies in.
test.each(SPLIT_JUNCTION_CLASSES)(
  'a %s foot hangs from the half of a split panel it runs into',
  kind => {
    const [startFoot, endFoot] = kindFootDirections(kind)
    const half = (
      start: number,
      end: number,
      displayedRegionIndex: number,
    ) => ({
      refName: 'chr1',
      start,
      end,
      displayedRegionIndex,
    })
    const base = (bp: number, foot: number) => (foot === -1 ? bp - 1 : bp)
    const a = base(2000, startFoot)
    const b = base(50_000, endFoot)
    for (const turned of [false, true]) {
      const pair = (from: number, pos: number, to: number, i: number) =>
        turned
          ? [half(pos, to, i), half(from, pos + 1, i + 1)]
          : [half(from, pos + 1, i), half(pos, to, i + 1)]
      const displayed = [
        ...pair(0, a, 40_000, 0),
        ...pair(40_000, b, 90_000, 2),
      ]
      const held = junctionFootRegions(
        junction(2000, 50_000, kind),
        regionFinder(displayed),
      )!
      const room = (index: number, bp: number, foot: number) => {
        const r = displayed[index]!
        return foot === 1 ? r.end - bp : bp - r.start
      }
      expect(room(held.own, 2000, startFoot)).toBeGreaterThan(1000)
      expect(room(held.far, 50_000, endFoot)).toBeGreaterThan(1000)
    }
  },
)
