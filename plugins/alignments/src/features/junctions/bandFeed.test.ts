import {
  abgrAlpha,
  normalizedRgbToABGR,
  withAbgrAlpha,
} from '@jbrowse/core/util/colorBits'
import { linkFeet } from '@jbrowse/render-core/marks'

import { makeTestPalette } from '../../LinearAlignmentsDisplay/testUtils.ts'
import { arcCategoryColor } from '../../shaders/palettes.ts'
import {
  JUNCTION_MAX_STROKE_PX,
  JUNCTION_WIDEST_OPACITY,
  buildJunctionsBandFeeds,
  junctionColor,
  junctionOpacity,
  junctionStrokeWidth,
} from './bandFeed.ts'
import { splitClassOf } from './junctionClass.ts'
import { junctionKey } from './junctions.ts'

import type { JunctionKind } from './junctionClass.ts'
import type { MergedJunction } from './junctions.ts'

function junction(
  start: number,
  end: number,
  kind: JunctionKind = 'splice',
): MergedJunction {
  return {
    key: junctionKey('chr1', start, end, kind),
    refName: 'chr1',
    start,
    end,
    count: 5,
    strand: kind === 'splice' ? -1 : 0,
    motif: 0,
    kind,
    split: splitClassOf(kind),
    splitFraction: undefined,
  }
}

test('a split junction paints its read arc color, a gap deletion the deletion-type one, a splice junction its strand', () => {
  const colors = makeTestPalette({
    colorRevStrand: [0, 0, 1],
    colorPairLR: [0.5, 0.5, 0.5],
    readCategoryColors: { splitSameStrand: [1, 0.8, 0] },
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
  expect([...(feed.up.color as Uint32Array)]).toEqual([
    normalizedRgbToABGR(...colors.colorRevStrand),
    normalizedRgbToABGR(...arcCategoryColor(colors, 'splitBack')),
    normalizedRgbToABGR(...arcCategoryColor(colors, 'splitForward')),
    normalizedRgbToABGR(...arcCategoryColor(colors, 'splitForward')),
  ])
  expect(arcCategoryColor(colors, 'splitBack')).toEqual(
    colors.readCategoryColors.pairRL,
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
  expect([...feeds.get(0)!.up.feet!]).toEqual([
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
  const [thin, widest] = feeds.get(0)!.up.color as Uint32Array
  const hue = normalizedRgbToABGR(...colors.colorRevStrand)
  expect(junctionOpacity(1)).toBe(1)
  expect(junctionOpacity(1_000_000)).toBeCloseTo(JUNCTION_WIDEST_OPACITY, 12)
  expect(JUNCTION_WIDEST_OPACITY).toBe(0.55)
  expect(thin).toBe(hue)
  expect(widest).toBe(withAbgrAlpha(hue, Math.round(255 * 0.55)))
  expect(abgrAlpha(junctionColor(junction(200, 900), colors))).toBe(255)
})
