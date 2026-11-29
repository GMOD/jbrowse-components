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
import { layOutJunctionCounts } from './labelLayout.ts'

import type { JunctionKind } from './junctionClass.ts'
import type { PlacedJunctionCount } from './labelLayout.ts'

const GREEN = normalizedRgbToABGR(0, 0.6, 0)
const BLUE = normalizedRgbToABGR(0, 0, 0.8)

function halfWidth(count: number) {
  return measureText(count, JUNCTION_LABEL_FONT_SIZE) / 2
}

function overprint(a: PlacedJunctionCount, b: PlacedJunctionCount) {
  return (
    Math.abs(a.y - b.y) < JUNCTION_LABEL_FONT_SIZE &&
    Math.abs(a.x - b.x) < halfWidth(a.count) + halfWidth(b.count)
  )
}

test('two arcs of different colors whose counts crowd show both side by side, each in its arc color', () => {
  const placed = layOutJunctionCounts([
    { key: 'rr', x: 1020, y: 40, count: 33, color: BLUE },
    { key: 'll', x: 1033, y: 40, count: 54, color: GREEN },
  ])
  expect(placed.map(l => [l.key, l.count, l.color])).toEqual([
    ['rr', 33, BLUE],
    ['ll', 54, GREEN],
  ])
  expect(overprint(placed[0]!, placed[1]!)).toBe(false)
  expect((placed[0]!.x + placed[1]!.x) / 2).toBeCloseTo(1033)
  expect(placed.every(l => l.y === 40)).toBe(true)
})

test('a lighter count of a color already in the row is dropped, its arc lying under the heavier one', () => {
  const placed = layOutJunctionCounts([
    { key: 'one', x: 686, y: 18, count: 1, color: BLUE },
    { key: 'heavy', x: 686, y: 18, count: 48, color: BLUE },
    { key: 'other', x: 690, y: 18, count: 3, color: BLUE },
  ])
  expect(placed).toEqual([{ key: 'heavy', x: 686, y: 18, count: 48 }])
})

test('two counts of one color that crowd without overprinting both keep their anchors', () => {
  const gapPx = 3
  const anchors = [
    { key: 'major', x: 400, y: 18, count: 120, color: BLUE },
    {
      key: 'minor',
      x: 400 + halfWidth(120) + halfWidth(45) + gapPx,
      y: 18,
      count: 45,
      color: BLUE,
    },
  ]
  expect(layOutJunctionCounts(anchors)).toEqual(
    anchors.map(({ key, x, y, count }) => ({ key, x, y, count })),
  )
})

test('a label crowding a row member joins its row, not only one crowding the heaviest', () => {
  const placed = layOutJunctionCounts([
    { key: 'll', x: 1033, y: 40, count: 54, color: GREEN },
    { key: 'rr', x: 1020, y: 40, count: 33, color: BLUE },
    { key: 'rr3', x: 1014, y: 40, count: 3, color: BLUE },
  ])
  expect(placed.map(l => l.key)).toEqual(['rr', 'll'])
})

test('labels apart keep their anchors and the text color', () => {
  const anchors = [
    { key: 'a', x: 657, y: 18, count: 56, color: GREEN },
    { key: 'b', x: 686, y: 18, count: 48, color: BLUE },
    { key: 'c', x: 686, y: 40, count: 7, color: GREEN },
  ]
  expect(layOutJunctionCounts(anchors)).toEqual(
    anchors.map(({ key, x, y, count }) => ({ key, x, y, count })),
  )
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

test('two classes leaving one foot for far off screen show both counts, and a lone arc keeps the text color', () => {
  const colors = makeTestPalette({
    readCategoryColors: { splitSameStrand: [1, 0.5, 0], pairLL: [0, 0.6, 0] },
  })
  const feeds = buildJunctionsBandFeeds({
    junctions: [
      junction(126_458_433, 126_527_386, 'splitInvRR', 32),
      junction(126_527_390, 144_242_725, 'splitInvLL', 16),
      junction(126_527_390, 144_308_253, 'splitForward', 19),
    ],
    downJunctionKeys: new Set(),
    displayed: [
      { refName: 'chr7', start: 0, end: 160_000_000, displayedRegionIndex: 0 },
    ],
    colors,
  })
  const state = makeTestRenderState({
    colors,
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
  const labels = junctionLabels(state, [feeds])
  expect(labels.map(l => [l.count, l.color])).toEqual([
    [32, undefined],
    [19, normalizedRgbToABGR(1, 0.5, 0)],
    [16, GREEN],
  ])
  expect(overprint(labels[1]!, labels[2]!)).toBe(false)
})
