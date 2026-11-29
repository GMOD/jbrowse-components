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
  layOutJunctionCounts,
} from './labelLayout.ts'

import type { JunctionClass, JunctionKind } from './junctionClass.ts'
import type { JunctionCountAnchor, PlacedJunctionCount } from './labelLayout.ts'

const GREEN = normalizedRgbToABGR(0, 0.6, 0)
const BLUE = normalizedRgbToABGR(0, 0, 0.8)
const CANVAS = 1400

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

function insideCanvas(label: PlacedJunctionCount, canvasWidth = CANVAS) {
  const half = width(label.count) / 2
  return label.x - half >= 0 && label.x + half <= canvasWidth
}

function label(
  key: string,
  x: number,
  count: number,
  color = BLUE,
  y = 40,
  junctionClass: JunctionClass = 'deletion',
): JunctionCountAnchor {
  return { key, x, y, count, junctionClass, color }
}

function unmoved(anchors: readonly JunctionCountAnchor[]) {
  return anchors.map(({ key, x, y, count }) => ({ key, x, y, count }))
}

function xOf(placed: readonly PlacedJunctionCount[], key: string) {
  return placed.find(l => l.key === key)!.x
}

test('a label that overprints nothing stands at its anchor with no mark', () => {
  const anchors = [label('a', 500, 56)]
  expect(layOutJunctionCounts(anchors, CANVAS)).toEqual(unmoved(anchors))
})

test('labels that overprint nothing come back unchanged, in the order given, an edge label hanging off included', () => {
  const anchors = [
    label('b', 686, 48, BLUE, 18),
    label('a', 657, 56, GREEN, 18),
    label('c', 686, 7, GREEN, 40),
    label('edge', 2, 1234, BLUE, 80),
  ]
  expect(layOutJunctionCounts(anchors, CANVAS)).toEqual(unmoved(anchors))
})

test('two labels of different colors 13px apart vertically are left alone', () => {
  const anchors = [
    label('upper', 700, 33, GREEN, 20),
    label('lower', 702, 54, BLUE, 33),
  ]
  expect(layOutJunctionCounts(anchors, CANVAS)).toEqual(unmoved(anchors))
})

test('two overprinting counts of different colors stand side by side in anchor order, centred where they wanted to be, marked with their arc colors', () => {
  const placed = layOutJunctionCounts(
    [label('ll', 1003, 54, GREEN), label('rr', 1000, 33, BLUE)],
    CANVAS,
  )
  expect(placed.map(l => [l.key, l.mark, l.y])).toEqual([
    ['ll', GREEN, 40],
    ['rr', BLUE, 40],
  ])
  expect(xOf(placed, 'rr')).toBeLessThan(xOf(placed, 'll'))
  expect(overprintingPairs(placed)).toEqual([])
  expect((xOf(placed, 'rr') + xOf(placed, 'll')) / 2).toBeCloseTo(1001.5)
})

test('a run is checked against where it put its labels: green 54 at 1000, blue 33 at 1005 and blue 20 at 1016 all show, none overprinting', () => {
  const placed = layOutJunctionCounts(
    [
      label('g54', 1000, 54, GREEN),
      label('b33', 1005, 33, BLUE),
      label('b20', 1016, 20, BLUE),
    ],
    CANVAS,
  )
  expect(placed.map(l => l.key)).toEqual(['g54', 'b33', 'b20'])
  expect(overprintingPairs(placed)).toEqual([])
  expect(xOf(placed, 'g54')).toBeLessThan(xOf(placed, 'b33'))
  expect(xOf(placed, 'b33')).toBeLessThan(xOf(placed, 'b20'))
})

test('two neighbouring runs, heaviest at 100 and at 135, that collide once set out become one run', () => {
  const placed = layOutJunctionCounts(
    [
      label('a1', 95, 120, BLUE),
      label('a2', 100, 543, GREEN),
      label('a3', 105, 210, BLUE, 40, 'duplication'),
      label('b1', 130, 130, BLUE),
      label('b2', 135, 654, GREEN),
      label('b3', 140, 140, BLUE, 40, 'duplication'),
    ],
    CANVAS,
  )
  expect(placed).toHaveLength(6)
  expect(overprintingPairs(placed)).toEqual([])
  const xs = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'].map(k => xOf(placed, k))
  expect(xs).toEqual([...xs].sort((a, b) => a - b))
})

test('a run that grows back over the run before it takes that run in', () => {
  const classes: JunctionClass[] = [
    'deletion',
    'duplication',
    'inversion',
    'splice',
  ]
  const placed = layOutJunctionCounts(
    [
      label('a1', 98, 54, GREEN),
      label('a2', 100, 33, BLUE),
      ...[133, 134, 135, 136].map((x, i) =>
        label(`b${i}`, x, 980 - i, BLUE, 40, classes[i]),
      ),
    ],
    CANVAS,
  )
  expect(placed).toHaveLength(6)
  expect(overprintingPairs(placed)).toEqual([])
})

test('a count is never dropped for a label of another color: blue 5 at 993 beside green 54 at 1000 stays, blue 33 at 1012 being 19px off', () => {
  const placed = layOutJunctionCounts(
    [
      label('g54', 1000, 54, GREEN),
      label('b33', 1012, 33, BLUE),
      label('b5', 993, 5, BLUE),
    ],
    CANVAS,
  )
  expect(placed.map(l => l.key).sort()).toEqual(['b33', 'b5', 'g54'])
  expect(overprintingPairs(placed)).toEqual([])
})

test('a lighter count overprinting a heavier one of its color and class is dropped, one of another class is set beside it', () => {
  const placed = layOutJunctionCounts(
    [
      label('one', 686, 1),
      label('heavy', 686, 48),
      label('three', 690, 3),
      label('back', 688, 2, BLUE, 40, 'duplication'),
    ],
    CANVAS,
  )
  expect(placed.map(l => l.key)).toEqual(['heavy', 'back'])
  expect(overprintingPairs(placed)).toEqual([])
})

test('a run at the left edge stays on the canvas: "1234" anchored at x 2', () => {
  const placed = layOutJunctionCounts(
    [label('big', 2, 1234), label('small', 6, 56, GREEN)],
    CANVAS,
  )
  expect(placed.every(l => insideCanvas(l))).toBe(true)
  expect(overprintingPairs(placed)).toEqual([])
})

test('a run at the right edge stays on the canvas', () => {
  const placed = layOutJunctionCounts(
    [label('big', CANVAS - 6, 56, GREEN), label('small', CANVAS - 2, 1234)],
    CANVAS,
  )
  expect(placed.every(l => insideCanvas(l))).toBe(true)
  expect(overprintingPairs(placed)).toEqual([])
})

const TWO_REGIONS = [
  { leftPx: -500, rightPx: 698 },
  { leftPx: 702, rightPx: 2000 },
]

test('HG008-T chr7:361,636: counts either side of the divider between two regions each keep to their own region, off the divider', () => {
  const placed = layOutJunctionCounts(
    [label('rr', 697, 33, BLUE), label('ll', 706, 54, GREEN)],
    CANVAS,
    TWO_REGIONS,
  )
  expect(placed).toEqual([
    {
      key: 'rr',
      x: 698 - JUNCTION_LABEL_DIVIDER_CLEARANCE_PX - width(33) / 2,
      y: 40,
      count: 33,
    },
    {
      key: 'll',
      x: 702 + JUNCTION_LABEL_DIVIDER_CLEARANCE_PX + width(54) / 2,
      y: 40,
      count: 54,
    },
  ])
})

test('a run against the divider stays on its side, and a region edge past the canvas is no wall', () => {
  const placed = layOutJunctionCounts(
    [
      label('a', 690, 54, GREEN),
      label('b', 693, 33),
      label('c', 696, 20, BLUE, 40, 'duplication'),
      label('edge', 1, 1234, BLUE, 80),
    ],
    CANVAS,
    TWO_REGIONS,
  )
  expect(overprintingPairs(placed)).toEqual([])
  for (const l of placed.filter(p => p.key !== 'edge')) {
    expect(l.x + width(l.count) / 2).toBeLessThanOrEqual(
      698 - JUNCTION_LABEL_DIVIDER_CLEARANCE_PX,
    )
  }
  expect(xOf(placed, 'edge')).toBe(1)
})

test('a run pans with the view, and a heavier count entering it keeps the others in anchor order', () => {
  const anchors = [label('a', 500, 33), label('b', 505, 54, GREEN)]
  const before = layOutJunctionCounts(anchors, CANVAS)
  const panned = layOutJunctionCounts(
    anchors.map(a => ({ ...a, x: a.x + 137.25 })),
    CANVAS,
  )
  expect(panned.map(l => l.x - 137.25)).toEqual(before.map(l => l.x))
  expect(panned.map(l => l.mark)).toEqual(before.map(l => l.mark))

  const joined = layOutJunctionCounts(
    [...anchors, label('heavy', 512, 980, BLUE, 40, 'inversion')],
    CANVAS,
  )
  expect(xOf(joined, 'a')).toBeLessThan(xOf(joined, 'b'))
  expect(xOf(joined, 'b')).toBeLessThan(xOf(joined, 'heavy'))
  expect(joined.map(l => l.mark)).toEqual([BLUE, GREEN, BLUE])
})

function junction(
  start: number,
  end: number,
  kind: JunctionKind,
  count: number,
) {
  return {
    key: junctionKey('chr7', start, end, kind),
    refName: 'chr7',
    start,
    end,
    count,
    strand: 0,
    motif: 0,
    kind,
    split: splitClassOf(kind),
  }
}

const COLO829_COLORS = makeTestPalette({
  readCategoryColors: { splitSameStrand: [1, 0.5, 0], pairLL: [0, 0.6, 0] },
})
const ORANGE = normalizedRgbToABGR(1, 0.5, 0)

function colo829Labels(junctions: ReturnType<typeof junction>[]) {
  const feeds = buildJunctionsBandFeeds({
    junctions,
    downJunctionKeys: new Set(),
    displayed: [
      { refName: 'chr7', start: 0, end: 160_000_000, displayedRegionIndex: 0 },
    ],
    colors: COLO829_COLORS,
  })
  const state = makeTestRenderState({
    colors: COLO829_COLORS,
    canvasWidth: 1385,
    canvasHeight: 600,
    coverage: { height: 45 },
    linkRegions: [
      { anchorPx: 0, anchorBp: 126_523_000, signedPxPerBp: 1385 / 9000 },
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

test('COLO829 chr7:126,527,390: two classes leaving one foot for far off screen show both counts apart and marked, a lone arc unchanged', () => {
  const labels = colo829Labels([
    junction(126_458_433, 126_527_386, 'splitInvRR', 32),
    junction(126_527_390, 144_242_725, 'splitInvLL', 16),
    junction(126_527_390, 144_308_253, 'splitForward', 19),
  ])
  expect(labels.map(l => [l.count, l.mark])).toEqual([
    [16, GREEN],
    [19, ORANGE],
    [32, undefined],
  ])
  expect(overprintingPairs(labels)).toEqual([])
})

test('a gap deletion under a split-read deletion of the same breakpoints, one color and class, shows only the heavier count', () => {
  const labels = colo829Labels([
    junction(126_524_000, 126_529_000, 'splitForward', 32),
    junction(126_524_000, 126_529_002, 'gapDeletion', 6),
  ])
  expect(labels.map(l => [l.count, l.mark])).toEqual([[32, undefined]])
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

function randomAnchors(random: () => number, canvasWidth: number) {
  const colors = [BLUE, GREEN, normalizedRgbToABGR(1, 0.5, 0)]
  const classes: JunctionClass[] = ['deletion', 'inversion', 'splice']
  const n = 2 + Math.floor(random() * 40)
  return Array.from({ length: n }, (_, i) =>
    label(
      `l${i}`,
      random() * canvasWidth,
      1 + Math.floor(10 ** (random() * 4)),
      colors[Math.floor(random() * colors.length)],
      5 + random() * 40,
      classes[Math.floor(random() * classes.length)],
    ),
  )
}

test('for random anchors no two placed labels overprint, a moved label is on the canvas, an unmoved one at its anchor, and a dropped one lay under a heavier twin', () => {
  const random = seededRandom(20261128)
  for (let trial = 0; trial < 500; trial++) {
    const canvasWidth = 800 + random() * 600
    const anchors = randomAnchors(random, canvasWidth)
    const placed = layOutJunctionCounts(anchors, canvasWidth)
    expect(overprintingPairs(placed)).toEqual([])
    for (const l of placed) {
      const anchor = anchors.find(a => a.key === l.key)!
      expect(l.y).toBe(anchor.y)
      if (l.mark === undefined) {
        expect(l.x).toBe(anchor.x)
      } else {
        expect(l.mark).toBe(anchor.color)
        expect(insideCanvas(l, canvasWidth)).toBe(true)
      }
    }
    const shown = new Set(placed.map(l => l.key))
    for (const dropped of anchors.filter(a => !shown.has(a.key))) {
      expect(
        anchors.some(
          a =>
            a !== dropped &&
            shown.has(a.key) &&
            a.count >= dropped.count &&
            a.color === dropped.color &&
            a.junctionClass === dropped.junctionClass &&
            overprint(a, dropped),
        ),
      ).toBe(true)
    }
    const clear = overprintingPairs(unmoved(anchors)).length === 0
    if (clear) {
      expect(placed).toEqual(unmoved(anchors))
    }
  }
})

test('however crowded, no two placed labels overprint and an unmoved label stands at its anchor', () => {
  const random = seededRandom(7)
  for (let trial = 0; trial < 300; trial++) {
    const canvasWidth = 120 + random() * 200
    const anchors = randomAnchors(random, canvasWidth)
    const placed = layOutJunctionCounts(anchors, canvasWidth)
    expect(overprintingPairs(placed)).toEqual([])
    for (const l of placed.filter(p => p.mark === undefined)) {
      expect(l.x).toBe(anchors.find(a => a.key === l.key)!.x)
    }
  }
})

test('for random anchors over several regions no placed label overprints another or straddles a divider', () => {
  const random = seededRandom(361636)
  for (let trial = 0; trial < 300; trial++) {
    const canvasWidth = 800 + random() * 600
    const cuts = [0.2 + 0.1 * random(), 0.6 + 0.1 * random()].map(
      f => f * canvasWidth,
    )
    const regions = [
      { leftPx: -300, rightPx: cuts[0]! - 1 },
      { leftPx: cuts[0]! + 1, rightPx: cuts[1]! - 1 },
      { leftPx: cuts[1]! + 1, rightPx: canvasWidth + 300 },
    ]
    const anchors = randomAnchors(random, canvasWidth)
    const placed = layOutJunctionCounts(anchors, canvasWidth, regions)
    expect(overprintingPairs(placed)).toEqual([])
    for (const l of placed) {
      const half = width(l.count) / 2
      for (const cut of cuts) {
        expect(l.x + half <= cut - 1 || l.x - half >= cut + 1).toBe(true)
      }
    }
  }
})

test('within a run a label is pushed clear only of labels on its own level', () => {
  const placed = layOutJunctionCounts(
    [
      label('a', 500, 54, GREEN, 40),
      label('c', 502, 21, GREEN, 48, 'duplication'),
      label('b', 503, 33, BLUE, 40),
      label('d', 506, 12, BLUE, 56, 'duplication'),
    ],
    CANVAS,
  )
  expect(placed.every(l => l.mark !== undefined)).toBe(true)
  expect(overprintingPairs(placed)).toEqual([])
  expect(xOf(placed, 'd')).toBeCloseTo(xOf(placed, 'b'))
})
