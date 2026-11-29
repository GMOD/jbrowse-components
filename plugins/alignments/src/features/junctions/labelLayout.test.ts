import { measureText } from '@jbrowse/core/util'
import { normalizedRgbToABGR } from '@jbrowse/core/util/colorBits'

import { junctionLabels } from '../../LinearAlignmentsDisplay/renderers/junctionMarks.ts'
import {
  makeTestPalette,
  makeTestRenderState,
} from '../../LinearAlignmentsDisplay/testUtils.ts'
import { buildJunctionsBandFeeds } from './bandFeed.ts'
import { JUNCTION_LABEL_FONT_SIZE } from './computeOverlay.ts'
import { splitClassOf } from './junctionClass.ts'
import { junctionKey } from './junctions.ts'
import {
  JUNCTION_LABEL_DIVIDER_CLEARANCE_PX,
  JUNCTION_LABEL_GAP_PX,
  JUNCTION_LABEL_REACH,
  layOutJunctionCounts,
} from './labelLayout.ts'

import type { ColorPalette } from '../../shaders/colors.ts'
import type { JunctionClass, JunctionKind } from './junctionClass.ts'
import type { JunctionCountAnchor, PlacedJunctionCount } from './labelLayout.ts'

const GREEN = normalizedRgbToABGR(0, 0.6, 0)
const BLUE = normalizedRgbToABGR(0, 0, 0.8)
const ORANGE = normalizedRgbToABGR(1, 0.5, 0)
const CANVAS = 1400
const CLASSES: JunctionClass[] = ['deletion', 'inversion', 'splice']

function width(count: number) {
  return measureText(count, JUNCTION_LABEL_FONT_SIZE)
}

function overprint(
  a: Pick<PlacedJunctionCount, 'x' | 'y' | 'count'>,
  b: Pick<PlacedJunctionCount, 'x' | 'y' | 'count'>,
) {
  return (
    Math.abs(a.y - b.y) < JUNCTION_LABEL_FONT_SIZE &&
    Math.abs(a.x - b.x) < (width(a.count) + width(b.count)) / 2
  )
}

function overprintingPairs(labels: readonly PlacedJunctionCount[]) {
  return labels.flatMap((a, i) =>
    labels
      .slice(i + 1)
      .filter(b => overprint(a, b))
      .map(b => [a.key, b.key]),
  )
}

function label(
  key: string,
  x: number,
  count: number,
  color = BLUE,
  y = 40,
  junctionClass: JunctionClass = 'deletion',
  halfWidth = 100,
): JunctionCountAnchor {
  return { key, x, y, count, halfWidth, junctionClass, color }
}

function byKey<T extends { key: string }>(labels: readonly T[]) {
  return [...labels].sort((a, b) => a.key.localeCompare(b.key))
}

function unmoved(anchors: readonly JunctionCountAnchor[]) {
  return byKey(anchors.map(({ key, x, y, count }) => ({ key, x, y, count })))
}

function xOf(placed: readonly PlacedJunctionCount[], key: string) {
  return placed.find(l => l.key === key)!.x
}

test('green 54 at 1000, blue 33 at 1005 and blue 20 at 1016 all show, none overprinting, in anchor order', () => {
  const placed = layOutJunctionCounts(
    [
      label('g54', 1000, 54, GREEN),
      label('b33', 1005, 33),
      label('b20', 1016, 20),
    ],
    CANVAS,
  )
  expect(placed.map(l => l.key)).toEqual(['g54', 'b33', 'b20'])
  expect(overprintingPairs(placed)).toEqual([])
  expect(xOf(placed, 'g54')).toBe(1000)
})

test('two neighbouring groups, heaviest at 100 and 135, trail right in anchor order, and the last, which would stand 52px from its arc, is dropped', () => {
  const placed = layOutJunctionCounts(
    [
      label('a1', 95, 120),
      label('a2', 100, 543, GREEN),
      label('a3', 105, 210, BLUE, 40, 'inversion'),
      label('b1', 130, 130),
      label('b2', 135, 654, GREEN),
      label('b3', 140, 140, BLUE, 40, 'inversion'),
    ],
    CANVAS,
  )
  expect(placed.map(l => [l.key, l.x])).toEqual([
    ['a1', 95],
    ['a2', 114.4765625],
    ['a3', 133.953125],
    ['b1', 153.4296875],
    ['b2', 172.90625],
  ])
})

test('blue 5 at 993 beside green 54 at 1000 and blue 33 at 1012 is kept', () => {
  const placed = layOutJunctionCounts(
    [
      label('g54', 1000, 54, GREEN),
      label('b33', 1012, 33),
      label('b5', 993, 5),
    ],
    CANVAS,
  )
  expect(placed.map(l => l.key)).toEqual(['b5', 'g54', 'b33'])
  expect(overprintingPairs(placed)).toEqual([])
})

test('"1234" anchored at x 2 stays on the canvas, its neighbour pushed clear', () => {
  const placed = layOutJunctionCounts(
    [label('big', 2, 1234), label('small', 6, 56, GREEN)],
    CANVAS,
  )
  expect(xOf(placed, 'big')).toBe(width(1234) / 2)
  expect(overprintingPairs(placed)).toEqual([])
})

test('two counts 13px apart vertically are left alone', () => {
  const anchors = [
    label('upper', 700, 33, GREEN, 20),
    label('lower', 702, 54, BLUE, 33),
  ]
  expect(byKey(layOutJunctionCounts(anchors, CANVAS))).toEqual(unmoved(anchors))
})

test('a count that overprints nothing, just clear of a pushed pair, stands at its anchor unmarked; the pair is marked in its arcs colors', () => {
  const placed = layOutJunctionCounts(
    [
      label('g', 500, 54, GREEN),
      label('b', 500, 33),
      label('lone', 500 + width(54) / 2 + 2 + width(7) / 2, 7, ORANGE, 52),
    ],
    CANVAS,
  )
  expect(placed.map(l => [l.key, l.mark])).toEqual([
    ['b', BLUE],
    ['g', GREEN],
    ['lone', undefined],
  ])
  expect(xOf(placed, 'lone')).toBe(500 + width(54) / 2 + 2 + width(7) / 2)
})

const TWO_REGIONS = [
  { leftPx: -500, rightPx: 698 },
  { leftPx: 702, rightPx: 2000 },
]

test('counts either side of a divider keep their own region, off the divider', () => {
  expect(
    layOutJunctionCounts(
      [label('rr', 697, 33), label('ll', 703, 54, GREEN)],
      CANVAS,
      TWO_REGIONS,
    ),
  ).toEqual([
    { key: 'rr', x: 690.5078125, y: 40, count: 33 },
    { key: 'll', x: 709.4921875, y: 40, count: 54 },
  ])
})

test('arcs of one color and class that coincide across a divider keep both counts', () => {
  const placed = layOutJunctionCounts(
    [label('r1', 699, 33), label('r2', 701, 54)],
    CANVAS,
    TWO_REGIONS,
  )
  expect(placed.map(l => l.key)).toEqual(['r1', 'r2'])
})

test('a group against the divider is pulled back inside its region, and a region narrower than its count drops it', () => {
  const placed = layOutJunctionCounts(
    [
      label('a', 690, 54, GREEN),
      label('b', 691, 33),
      label('c', 692, 20, ORANGE),
      label('narrow', 705, 1234),
    ],
    CANVAS,
    [
      { leftPx: -500, rightPx: 698 },
      { leftPx: 702, rightPx: 715 },
      { leftPx: 719, rightPx: 2000 },
    ],
  )
  expect(placed.map(l => l.key)).toEqual(['a', 'b', 'c'])
  expect(overprintingPairs(placed)).toEqual([])
  expect(xOf(placed, 'c')).toBe(
    698 - JUNCTION_LABEL_DIVIDER_CLEARANCE_PX - width(20) / 2,
  )
})

test('of counts whose arcs coincide in one color and class only the heaviest shows: apex and half-span within 2px, or a 25th of the half-span up to 12px', () => {
  const placed = layOutJunctionCounts(
    [
      label('heavy', 500, 32, BLUE, 40, 'deletion', 565),
      label('light', 507, 6, BLUE, 41, 'deletion', 558),
      label('inner', 500, 20, BLUE, 44, 'deletion', 290),
      label('other', 500, 3, BLUE, 40, 'inversion', 565),
      label('small', 300, 9, BLUE, 40, 'deletion', 20),
      label('smallLight', 302, 2, BLUE, 40, 'deletion', 21),
      label('far', 1100, 40, BLUE, 40, 'deletion', 50_000),
      label('farLight', 1115, 4, BLUE, 40, 'deletion', 50_000),
    ],
    CANVAS,
  )
  expect(placed.map(l => l.key).sort()).toEqual(
    ['far', 'farLight', 'heavy', 'inner', 'other', 'small'].sort(),
  )
})

test('a saturated band leaves nothing past the reach from its anchor, off the canvas or overprinting', () => {
  const random = seededRandom(300)
  const anchors = Array.from({ length: 300 }, (_, i) =>
    label(
      `f${i}`,
      random() * CANVAS,
      1 + Math.floor(10 ** (random() * 3)),
      i,
      8 + random() * 5,
    ),
  )
  const placed = layOutJunctionCounts(anchors, CANVAS)
  expect(overprintingPairs(placed)).toEqual([])
  for (const l of placed) {
    const anchor = anchors.find(a => a.key === l.key)!
    expect(Math.abs(l.x - anchor.x)).toBeLessThanOrEqual(
      JUNCTION_LABEL_REACH * (width(l.count) + JUNCTION_LABEL_GAP_PX),
    )
    expect(l.x - width(l.count) / 2).toBeGreaterThanOrEqual(0)
    expect(l.x + width(l.count) / 2).toBeLessThanOrEqual(CANVAS)
  }
})

test('the order the anchors come in changes nothing', () => {
  const anchors = [
    label('a', 500, 33, GREEN),
    label('b', 500, 54, BLUE),
    label('c', 500, 54, ORANGE),
    label('d', 504, 7, GREEN, 46),
  ]
  const placed = layOutJunctionCounts(anchors, CANVAS)
  expect(layOutJunctionCounts([...anchors].reverse(), CANVAS)).toEqual(placed)
  expect(
    layOutJunctionCounts(
      [anchors[2]!, anchors[0]!, anchors[3]!, anchors[1]!],
      CANVAS,
    ),
  ).toEqual(placed)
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

function randomCase(random: () => number) {
  const canvasWidth = 100 + random() * 1500
  const cuts = Array.from(
    { length: Math.floor(random() * 4) },
    () => random() * canvasWidth,
  ).sort((a, b) => a - b)
  const edges = [-random() * 300, ...cuts, canvasWidth + random() * 300]
  const regions = edges.slice(1).map((right, i) => ({
    leftPx: i === 0 ? edges[0]! : edges[i]! + 2,
    rightPx: i === edges.length - 2 ? right : right - 2,
  }))
  const spans = regions
    .filter(({ leftPx, rightPx }) => leftPx < canvasWidth && rightPx > 0)
    .map(({ leftPx, rightPx }) => ({
      left: leftPx > 0 ? leftPx + JUNCTION_LABEL_DIVIDER_CLEARANCE_PX : 0,
      right:
        rightPx < canvasWidth
          ? rightPx - JUNCTION_LABEL_DIVIDER_CLEARANCE_PX
          : canvasWidth,
    }))
  const anchors = Array.from(
    { length: 1 + Math.floor(random() * 30) },
    (_, i) =>
      label(
        `k${i}`,
        random() * canvasWidth,
        Math.floor(10 ** (random() * 5)) || 1,
        Math.floor(random() * 3),
        [8, 14, 20, 30][Math.floor(random() * 4)]! + random() * 4,
        CLASSES[Math.floor(random() * 3)],
        Math.floor(random() * 3) * 50,
      ),
  )
  return { canvasWidth, regions, spans, anchors }
}

test('for random sets over one to four regions no placed counts overprint, each stays inside its region, and a set with nothing to move comes back unchanged', () => {
  const random = seededRandom(20261129)
  let untouched = 0
  for (let trial = 0; trial < 1500; trial++) {
    const { canvasWidth, regions, spans, anchors } = randomCase(random)
    const spanOf = (x: number) =>
      spans.reduce((best, span) =>
        Math.max(span.left - x, x - span.right, 0) <
        Math.max(best.left - x, x - best.right, 0)
          ? span
          : best,
      )
    const placed = layOutJunctionCounts(anchors, canvasWidth, regions)
    expect(overprintingPairs(placed)).toEqual([])
    for (const l of placed) {
      const span = spanOf(anchors.find(a => a.key === l.key)!.x)
      expect(l.x - width(l.count) / 2).toBeGreaterThanOrEqual(span.left - 1e-9)
      expect(l.x + width(l.count) / 2).toBeLessThanOrEqual(span.right + 1e-9)
    }
    const fits = anchors.every(a => {
      const span = spanOf(a.x)
      return (
        a.x - width(a.count) / 2 >= span.left &&
        a.x + width(a.count) / 2 <= span.right
      )
    })
    if (fits && overprintingPairs(anchors).length === 0) {
      untouched++
      expect(byKey(placed)).toEqual(unmoved(anchors))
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
  return {
    key: `${junctionKey('chr7', start, end, kind)}:${strand}`,
    refName: 'chr7',
    start,
    end,
    count,
    strand,
    motif: 0,
    kind,
    split: splitClassOf(kind),
  }
}

function labelsOf(
  junctions: ReturnType<typeof junction>[],
  colors: ColorPalette,
  viewStart: number,
  viewBp: number,
  canvasWidth: number,
) {
  const feeds = buildJunctionsBandFeeds({
    junctions,
    downJunctionKeys: new Set(),
    displayed: [
      { refName: 'chr7', start: 0, end: 160_000_000, displayedRegionIndex: 0 },
    ],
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

const COLO829_COLORS = makeTestPalette({
  readCategoryColors: { splitSameStrand: [1, 0.5, 0], pairLL: [0, 0.6, 0] },
})

test('COLO829 chr7:126,527,390: two arcs leaving one foot for far off screen show both counts, marked; a lone arc and a gap deletion under a split-read one show one count each', () => {
  const labels = labelsOf(
    [
      junction(126_458_433, 126_527_386, 'splitInvRR', 32),
      junction(126_527_390, 144_242_725, 'splitInvLL', 16),
      junction(126_527_390, 144_308_253, 'splitForward', 19),
      junction(126_524_000, 126_526_000, 'splitForward', 32),
      junction(126_524_000, 126_526_002, 'gapDeletion', 6),
    ],
    COLO829_COLORS,
    126_523_000,
    9000,
    1385,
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
    999_000,
    12_000,
    1400,
  )
  expect(labels.map(l => l.count).sort()).toEqual([20, 500])
  expect(overprintingPairs(labels)).toEqual([])
})
