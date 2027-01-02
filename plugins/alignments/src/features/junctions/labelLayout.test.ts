import { measureText } from '@jbrowse/core/util'
import { normalizedRgbToABGR } from '@jbrowse/core/util/colorBits'

import { junctionLabels } from '../../LinearAlignmentsDisplay/renderers/junctionMarks.ts'
import {
  makeTestPalette,
  makeTestRenderState,
} from '../../LinearAlignmentsDisplay/testUtils.ts'
import { buildJunctionsBandFeeds } from './bandFeed.ts'
import { kindFootDirections, splitClassOf } from './junctionClass.ts'
import { junctionKey } from './junctions.ts'
import {
  JUNCTION_LABEL_DIVIDER_CLEARANCE_PX,
  JUNCTION_DIGIT_HALF_PX,
  JUNCTION_LABEL_FONT_SIZE,
  JUNCTION_LABEL_GAP_PX,
  JUNCTION_LABEL_REACH,
  layOutJunctionCounts,
  nearestSpan,
  spansOf,
} from './labelLayout.ts'

import type { ColorPalette } from '../../shaders/colors.ts'
import type { JunctionClass, JunctionKind } from './junctionClass.ts'
import type { JunctionCountAnchor, JunctionLabel } from './labelLayout.ts'

const GREEN = normalizedRgbToABGR(0, 0.6, 0)
const BLUE = normalizedRgbToABGR(0, 0, 0.8)
const ORANGE = normalizedRgbToABGR(1, 0.5, 0)
const CANVAS = 1400
const CLASSES: JunctionClass[] = ['deletion', 'inversion', 'splice']
const TWO_REGIONS = [
  { leftPx: -500, rightPx: 698 },
  { leftPx: 702, rightPx: 2000 },
]

function width(count: number) {
  return measureText(count, JUNCTION_LABEL_FONT_SIZE)
}

function overprintingPairs(
  labels: readonly Pick<JunctionLabel, 'key' | 'x' | 'y' | 'count'>[],
) {
  return labels.flatMap((a, i) =>
    labels
      .slice(i + 1)
      .filter(
        b =>
          Math.abs(a.y - b.y) < JUNCTION_LABEL_FONT_SIZE &&
          Math.abs(a.x - b.x) <
            (width(a.count) + width(b.count)) / 2 +
              JUNCTION_LABEL_GAP_PX -
              1e-9,
      )
      .map(b => [a.key, b.key]),
  )
}

function label(
  key: string,
  x: number,
  count: number,
  more: Partial<JunctionCountAnchor> = {},
): JunctionCountAnchor {
  return {
    key,
    x,
    y: 40,
    count,
    halfWidth: 100,
    junctionClass: 'deletion',
    color: BLUE,
    ...more,
  }
}

function lay(
  anchors: JunctionCountAnchor[],
  regions?: { leftPx: number; rightPx: number }[],
) {
  return layOutJunctionCounts(anchors, CANVAS, regions)
}

function keysOf(anchors: JunctionCountAnchor[]) {
  return lay(anchors).map(l => l.key)
}

function unmoved(anchors: readonly JunctionCountAnchor[]) {
  return [...anchors]
    .sort((a, b) => a.x - b.x || a.y - b.y)
    .map(({ key, x, y, count }) => ({
      key,
      x,
      y,
      count,
      width: width(count),
    }))
}

test('green 54 at 1000, blue 33 at 1005 and blue 20 at 1016 all show in anchor order, none overprinting', () => {
  const placed = lay([
    label('g54', 1000, 54, { color: GREEN }),
    label('b33', 1005, 33),
    label('b20', 1016, 20),
  ])
  expect(placed.map(l => [l.key, l.x])).toEqual([
    ['g54', 1000],
    ['b33', 1014.484375],
    ['b20', 1028.96875],
  ])
})

test('two neighbouring groups, heaviest at 100 and 135, trail right in anchor order, and the last, which would stand 52px from its arc, is dropped', () => {
  const placed = lay([
    label('a1', 95, 120),
    label('a2', 100, 543, { color: GREEN }),
    label('a3', 105, 210, { junctionClass: 'inversion' }),
    label('b1', 130, 130),
    label('b2', 135, 654, { color: GREEN }),
    label('b3', 140, 140, { junctionClass: 'inversion' }),
  ])
  expect(placed.map(l => [l.key, l.x])).toEqual([
    ['a1', 95],
    ['a2', 114.4765625],
    ['a3', 133.953125],
    ['b1', 153.4296875],
    ['b2', 172.90625],
  ])
})

test('a count pushed past its reach and dropped blocks nothing: the count after it stands just clear of the last one shown', () => {
  const placed = lay([
    label('s0', 700, 54),
    label('s1', 700, 55, { color: GREEN }),
    label('s2', 700, 56, { color: ORANGE }),
    label('s3', 700, 57, { junctionClass: 'inversion' }),
    label('next', 740, 33, { junctionClass: 'splice' }),
  ])
  expect(placed.map(l => [l.key, l.x])).toEqual([
    ['s0', 700],
    ['s1', 714.484375],
    ['s2', 728.96875],
    ['next', 743.453125],
  ])
})

test('blue 5 at 993 beside green 54 at 1000 and blue 33 at 1012 is kept', () => {
  const placed = lay([
    label('g54', 1000, 54, { color: GREEN }),
    label('b33', 1012, 33),
    label('b5', 993, 5),
  ])
  expect(placed.map(l => l.key)).toEqual(['b5', 'g54', 'b33'])
  expect(overprintingPairs(placed)).toEqual([])
})

test('"1234" anchored at x 2 stays on the canvas, its neighbour pushed clear', () => {
  const placed = lay([label('big', 2, 1234), label('small', 6, 56)])
  expect(placed[0]!.x).toBe(width(1234) / 2)
  expect(overprintingPairs(placed)).toEqual([])
})

test('a count under a chip row at its level stands just right of the row; one at another level, or past its reach, is left alone or dropped', () => {
  const chips = [{ right: 107, top: 30, bottom: 46 }]
  const placed = layOutJunctionCounts(
    [
      label('under', 93, 2),
      label('below', 93, 7, { y: 60 }),
      label('far', 20, 3, { y: 35, halfWidth: 5 }),
    ],
    CANVAS,
    [],
    chips,
  )
  expect(placed).toEqual([
    { key: 'under', x: 107 + width(2) / 2, y: 40, count: 2, width: width(2) },
    { key: 'below', x: 93, y: 60, count: 7, width: width(7) },
  ])
})

test('two counts 1px apart are set the gap apart, both marked', () => {
  const placed = lay([
    label('a', 100, 33),
    label('b', 100 + (width(33) + width(54)) / 2 + 1, 54, { color: GREEN }),
  ])
  expect(placed).toEqual([
    { key: 'a', x: 100, y: 40, count: 33, width: width(33), mark: BLUE },
    {
      key: 'b',
      x: 100 + (width(33) + width(54)) / 2 + JUNCTION_LABEL_GAP_PX,
      y: 40,
      count: 54,
      width: width(54),
      mark: GREEN,
    },
  ])
})

test('two counts 13px apart vertically are left alone', () => {
  const anchors = [
    label('upper', 700, 33, { color: GREEN, y: 20 }),
    label('lower', 702, 54, { y: 33 }),
  ]
  expect(lay(anchors)).toEqual(unmoved(anchors))
})

test('a count that overprints nothing, 5px clear of a pushed count, stands at its anchor unmarked; the pushed pair is marked in its arcs colors', () => {
  expect(
    lay([
      label('g', 500, 54, { color: GREEN }),
      label('b', 501, 33, { y: 46 }),
      label('lone', 502, 7, { color: ORANGE, y: 54 }),
    ]),
  ).toEqual([
    { key: 'g', x: 500, y: 40, count: 54, width: width(54), mark: GREEN },
    { key: 'b', x: 514.484375, y: 46, count: 33, width: width(33), mark: BLUE },
    { key: 'lone', x: 502, y: 54, count: 7, width: width(7) },
  ])
})

test('a count pushed against a narrow region right edge and pulled back, its blocker then dropped at the left edge, keeps its mark', () => {
  expect(
    lay(
      [label('blocker', 713, 33), label('pushed', 714, 54, { color: GREEN })],
      [
        { leftPx: -500, rightPx: 698 },
        { leftPx: 702, rightPx: 725 },
        { leftPx: 729, rightPx: 2000 },
      ],
    ),
  ).toEqual([
    {
      key: 'pushed',
      x: 725 - JUNCTION_LABEL_DIVIDER_CLEARANCE_PX - width(54) / 2,
      y: 40,
      count: 54,
      width: width(54),
      mark: GREEN,
    },
  ])
})

test('a wide count whose narrow neighbour is pushed past its reach and dropped stays unmarked', () => {
  expect(
    lay([
      label('wide', 500, 12_345_678),
      label('narrow', 501, 7, { color: GREEN }),
    ]),
  ).toEqual([
    { key: 'wide', x: 500, y: 40, count: 12_345_678, width: width(12_345_678) },
  ])
})

test('counts either side of a divider keep their own region, off the divider', () => {
  expect(
    lay(
      [label('rr', 697, 33), label('ll', 703, 54, { color: GREEN })],
      TWO_REGIONS,
    ),
  ).toEqual([
    { key: 'rr', x: 690.5078125, y: 40, count: 33, width: width(33) },
    { key: 'll', x: 709.4921875, y: 40, count: 54, width: width(54) },
  ])
})

test('arcs of one color and class that coincide across a divider keep both counts', () => {
  expect(
    lay([label('r1', 699, 33), label('r2', 701, 54)], TWO_REGIONS).map(
      l => l.key,
    ),
  ).toEqual(['r1', 'r2'])
})

test('a group against the divider is pulled back inside its region, and a region narrower than its count drops it', () => {
  const placed = lay(
    [
      label('a', 690, 54, { color: GREEN }),
      label('b', 691, 33),
      label('c', 692, 20, { color: ORANGE }),
      label('narrow', 705, 1234),
    ],
    [
      { leftPx: -500, rightPx: 698 },
      { leftPx: 702, rightPx: 715 },
      { leftPx: 719, rightPx: 2000 },
    ],
  )
  expect(placed.map(l => l.key)).toEqual(['a', 'b', 'c'])
  expect(overprintingPairs(placed)).toEqual([])
  expect(placed[2]!.x).toBe(
    698 - JUNCTION_LABEL_DIVIDER_CLEARANCE_PX - width(20) / 2,
  )
})

test('of two arcs that coincide in one color, class and level, apex and half-span within 2px, only the heavier count shows', () => {
  const heavy = (x: number, halfWidth = 565) =>
    label('heavy', x, 32, { halfWidth })
  const near = { halfWidth: 565 }
  expect(
    keysOf([heavy(300, 20), label('tiny', 302, 2, { halfWidth: 21 })]),
  ).toEqual(['heavy'])
  expect(
    keysOf([heavy(300, 20), label('tiny', 298.5, 2, { halfWidth: 21 })]),
  ).toEqual(['heavy'])
  expect(keysOf([heavy(700), label('apart', 703, 2, near)])).toEqual([
    'heavy',
    'apart',
  ])
  expect(
    lay([heavy(200), label('pten', 207, 6, { y: 41, halfWidth: 558 })]).map(
      l => [l.key, l.mark !== undefined],
    ),
  ).toEqual([
    ['heavy', true],
    ['pten', true],
  ])
  expect(
    keysOf([heavy(400), label('inner', 410, 20, { y: 44, halfWidth: 290 })]),
  ).toEqual(['heavy', 'inner'])
  expect(
    keysOf([heavy(500), label('lower', 501, 4, { ...near, y: 52 })]),
  ).toEqual(['heavy', 'lower'])
  expect(
    keysOf([
      heavy(600),
      label('other', 599, 3, { ...near, junctionClass: 'inversion' }),
    ]),
  ).toEqual(['other', 'heavy'])
  expect(
    keysOf([heavy(800), label('green', 799, 5, { ...near, color: GREEN })]),
  ).toEqual(['green', 'heavy'])
})

function seededRandom(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

test('the order the anchors come in changes nothing', () => {
  const anchors = [
    label('a', 500, 33, { color: GREEN }),
    label('b', 500, 54),
    label('c', 500, 54, { color: ORANGE }),
    label('d', 504, 7, { color: GREEN, y: 46 }),
  ]
  const placed = lay(anchors)
  expect(lay([...anchors].reverse())).toEqual(placed)
  expect(lay([anchors[2]!, anchors[0]!, anchors[3]!, anchors[1]!])).toEqual(
    placed,
  )
})

test('for random sets over one to four regions, some saturated, half under a chip row, no placed counts overprint, each stays inside its region and its reach and off the chips, and a set with nothing to move comes back unchanged', () => {
  const random = seededRandom(20261129)
  const pick = (n: number) => Math.floor(random() * n)
  let untouched = 0
  for (let trial = 0; trial < 1500; trial++) {
    const canvasWidth = 100 + random() * 1500
    const cuts = Array.from({ length: Math.floor(random() * 4) }, () =>
      Math.round(random() * canvasWidth),
    ).sort((a, b) => a - b)
    const edges = [-random() * 300, ...cuts, canvasWidth + random() * 300]
    const regions = edges.slice(1).map((right, i) => ({
      leftPx: i === 0 ? edges[0]! : edges[i]! + 2,
      rightPx: i === edges.length - 2 ? right : right - 2,
    }))
    const spans = spansOf(canvasWidth, regions)
    const inside = (x: number, count: number, anchorX = x) => {
      const span = nearestSpan(spans, anchorX)
      const half = width(count) / 2
      return x - half >= span.left - 1e-9 && x + half <= span.right + 1e-9
    }
    const anchors = Array.from(
      { length: trial % 100 === 0 ? 300 : 1 + pick(30) },
      (_, i) =>
        label(
          `k${i}`,
          random() * canvasWidth,
          Math.floor(10 ** (random() * 5)) || 1,
          {
            color: [BLUE, GREEN, ORANGE][pick(3)],
            y: [8, 14, 20, 30][pick(4)]! + random() * 4,
            junctionClass: CLASSES[pick(3)],
            halfWidth: 50 * pick(3),
          },
        ),
    )
    const chipTop = [0, 10, 25][pick(3)]!
    const keepouts =
      trial % 2 === 0
        ? [{ right: random() * 150, top: chipTop, bottom: chipTop + 16 }]
        : []
    const underChips = (l: { x: number; y: number; count: number }) =>
      keepouts.some(
        k =>
          l.y + JUNCTION_DIGIT_HALF_PX > k.top &&
          l.y - JUNCTION_DIGIT_HALF_PX < k.bottom &&
          l.x - width(l.count) / 2 < k.right - 1e-9,
      )
    const placed = layOutJunctionCounts(anchors, canvasWidth, regions, keepouts)
    expect(overprintingPairs(placed)).toEqual([])
    expect(placed.filter(underChips)).toEqual([])
    for (const l of placed) {
      const anchorX = anchors.find(a => a.key === l.key)!.x
      expect(inside(l.x, l.count, anchorX)).toBe(true)
      expect(Math.abs(l.x - anchorX)).toBeLessThanOrEqual(
        JUNCTION_LABEL_REACH * (width(l.count) + JUNCTION_LABEL_GAP_PX),
      )
    }
    if (
      anchors.every(a => inside(a.x, a.count) && !underChips(a)) &&
      overprintingPairs(anchors).length === 0
    ) {
      untouched++
      expect(placed).toEqual(unmoved(anchors))
    }
  }
  expect(untouched).toBeGreaterThan(100)
})

function junction(
  start: number,
  end: number,
  kind: JunctionKind,
  count: number,
  strand = 0,
) {
  const key = `${junctionKey({ refName: 'chr7', start, end, kind })}:${strand}`
  return {
    key,
    refName: 'chr7',
    start,
    endRefName: 'chr7',
    end,
    feet: kindFootDirections(kind),
    count,
    fwd: 0,
    rev: 0,
    strand,
    motif: 0,
    kind,
    split: splitClassOf(kind),
    splitFraction: undefined,
    mapq0: [0, 0] as const,
    readGap: undefined,
  }
}

function labelsOf(
  junctions: ReturnType<typeof junction>[],
  colors: ColorPalette,
  [viewStart, viewBp, canvasWidth]: [number, number, number],
) {
  const displayed = [
    { refName: 'chr7', start: 0, end: 160_000_000, displayedRegionIndex: 0 },
  ]
  const feeds = buildJunctionsBandFeeds({
    junctions,
    downJunctionKeys: new Set(),
    displayed,
    colors,
  })
  const state = makeTestRenderState({
    colors,
    canvasWidth,
    canvasHeight: 600,
    coverage: { height: 45 },
    linkRegions: [
      { anchorPx: 0, anchorBp: viewStart, signedPxPerBp: canvasWidth / viewBp },
    ],
    sections: [
      {
        pileupTopOffset: 45,
        coverageTopOffset: 0,
        pileupClipTop: 45,
        pileupClipHeight: 500,
        connectorClipHeight: 0,
      },
    ],
  })
  return junctionLabels(state, [feeds])
}

test('COLO829 chr7:126,527,390: two arcs leaving one foot for far off screen show both counts, marked; a lone arc and a gap deletion under a split-read one show one count each', () => {
  const colors = makeTestPalette({
    readCategoryColors: { splitSameStrand: [1, 0.5, 0], pairLL: [0, 0.6, 0] },
  })
  const labels = labelsOf(
    [
      junction(126_458_433, 126_527_386, 'splitInvRR', 32),
      junction(126_527_390, 144_242_725, 'splitInvLL', 16),
      junction(126_527_390, 144_308_253, 'splitForward', 19),
      junction(126_524_000, 126_526_000, 'splitForward', 32),
      junction(126_524_000, 126_526_002, 'gapDeletion', 6),
    ],
    colors,
    [126_523_000, 9000, 1385],
  )
  expect(labels.map(l => [l.count, l.mark])).toEqual([
    [32, undefined],
    [32, undefined],
    [16, GREEN],
    [19, ORANGE],
  ])
  expect(overprintingPairs(labels)).toEqual([])
})

test('nested plus-strand splice arcs sharing a midpoint keep both counts', () => {
  const labels = labelsOf(
    [
      junction(1_003_000, 1_007_000, 'splice', 500, 1),
      junction(1_004_500, 1_005_500, 'splice', 20, 1),
    ],
    makeTestPalette({}),
    [999_000, 12_000, 1400],
  )
  expect(labels.map(l => l.count)).toEqual([500, 20])
  expect(overprintingPairs(labels)).toEqual([])
})

test('in an 8kb view a shared donor with a 5kb intron and an alternative acceptor 120bp on show both counts, marked', () => {
  const labels = labelsOf(
    [
      junction(1_000_000, 1_005_000, 'splice', 812, 1),
      junction(1_000_000, 1_005_120, 'splice', 40, 1),
    ],
    makeTestPalette({}),
    [998_500, 8000, 1400],
  )
  expect(labels.map(l => [l.count, l.mark !== undefined])).toEqual([
    [812, true],
    [40, true],
  ])
  expect(overprintingPairs(labels)).toEqual([])
})

test('a count just below a chip row stays at its apex', () => {
  const at = (y: number) =>
    layOutJunctionCounts(
      [label('a', 100, 7, { y })],
      800,
      [],
      [{ right: 300, top: 1, bottom: 17 }],
    ).map(l => l.x)
  expect(at(20.99)).toEqual([100])
  expect(at(18)).toEqual([])
})
