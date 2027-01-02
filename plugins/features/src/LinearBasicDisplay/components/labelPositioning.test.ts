import { resolvePalette } from '@jbrowse/core/ui/palette'
import { measureText } from '@jbrowse/core/util'

import {
  LABEL_EDGE_GUTTER_PX,
  LABEL_PADDING_PX,
} from '../../RenderFeatureDataRPC/constants.ts'
import {
  makeFeatureData,
  makeFlatbushItem,
} from '../../RenderFeatureDataRPC/testUtils.ts'
import {
  keptOverhangWidthPx,
  renderedLabelWidths,
} from '../labelReservation.ts'
import { labelColors } from './labelColors.ts'
import {
  LABEL_CULL_BUCKET_PX,
  forEachDisplayLabel,
  exactCullBand,
  forEachRenderedLabel,
  labelCullBand,
  labelScrollBucket,
  labelStackHeightPx,
  labelsWithinEdges,
  forEachFittedLabel,
  placeGeneBars,
  viewportBand,
} from './labelPositioning.ts'

const TEST_LABEL_COLORS = labelColors(resolvePalette())

import type {
  FeatureDataResult,
  FeatureLabelData,
  LabelItem,
} from '../../RenderFeatureDataRPC/rpcTypes.ts'
import type {
  FittedLabel,
  LabelCullBand,
  RegionWithData,
  ResolvedLabel,
} from './labelPositioning.ts'
import type { BpRegionBounds } from '@jbrowse/render-core/renderBlock'

function makeLabel(overrides: Partial<LabelItem> = {}): LabelItem {
  return {
    text: 'NAME',
    textWidth: 30,
    ...overrides,
  }
}

function makeLabelData(
  featureId: string,
  overrides: Partial<FeatureLabelData> = {},
): FeatureLabelData {
  return {
    featureId,
    minX: 100,
    maxX: 200,
    topY: 0,
    featureHeight: 10,
    ...overrides,
  }
}

function makeData(labels: Record<string, FeatureLabelData>): FeatureDataResult {
  return {
    floatingLabelsData: new Map(Object.entries(labels)),
    labelKinds: { name: true, description: true, subfeature: true },
  } as FeatureDataResult
}

const FULL_REGION: BpRegionBounds = {
  start: 0,
  end: 1000,
  screenStartPx: 0,
  screenEndPx: 1000,
}

const LABEL_FONT = 11

function collect(
  data: FeatureDataResult,
  vr: BpRegionBounds,
  visibility: {
    showLabels: boolean
    showDescriptions: boolean
    showSubfeatureLabels?: boolean
  },
  cullBand?: LabelCullBand,
) {
  const out: { featureId: string; labels: ResolvedLabel[] }[] = []
  forEachRenderedLabel(
    data,
    vr,
    {
      showSubfeatureLabels: true,
      ...visibility,
      fontSize: LABEL_FONT,
      colors: TEST_LABEL_COLORS,
    },
    (featureId, labels) => {
      out.push({ featureId, labels })
    },
    undefined,
    cullBand,
  )
  return out
}

// A name wider than its feature sits on the feature's left edge, here 50px off
// screen, so the name is dropped and its badge with it.
test('drops the isoform badge with a name that would start left of the view', () => {
  const data = makeData({
    gene: makeLabelData('gene', {
      minX: 100,
      maxX: 220,
      nameLabel: makeLabel({ textWidth: 95 }),
      moreIsoformsLabel: {
        ...makeLabel({ text: '+3 more', textWidth: 38 }),
        hidden: 3,
        expanded: false,
      },
    }),
  })
  const [emitted] = collect(
    data,
    { start: 150, end: 1150, screenStartPx: 0, screenEndPx: 1000 },
    { showLabels: true, showDescriptions: false },
  )
  expect(emitted!.labels).toEqual([])
})

test.each([
  ['at a second region, clear of the divider', 400, 100, 404],
  ['past the divider, on its feature', 400, 110, 410],
  ['at the view edge, which has no divider', 0, 100, 0],
])('a name wider than its feature starts %s', (_, screenStartPx, minX, x) => {
  const data = makeData({
    bnd: makeLabelData('bnd', {
      minX,
      maxX: minX + 1,
      nameLabel: makeLabel({ textWidth: 95 }),
    }),
  })
  const [emitted] = collect(
    data,
    { start: 100, end: 700, screenStartPx, screenEndPx: screenStartPx + 600 },
    { showLabels: true, showDescriptions: false },
  )
  expect(emitted!.labels.map(l => l.labelX)).toEqual([x])
})

// The slow path and the fast path both emit nothing, so a container that throws
// when iterated is the only way to tell them apart — and the walk itself is what
// costs 20% of a dense frame.
describe('the label walk is skipped outright when no kind can render', () => {
  const trapData = (labelKinds: FeatureDataResult['labelKinds']) => {
    const floatingLabelsData = new Map([['f1', makeLabelData('f1')]])
    floatingLabelsData[Symbol.iterator] = () => {
      throw new Error('walked the label map when no label could render')
    }
    return { floatingLabelsData, labelKinds } as FeatureDataResult
  }

  test('skips the walk when the region baked no label of any held kind', () => {
    const data = trapData({ name: false, description: true, subfeature: false })
    expect(
      collect(data, FULL_REGION, {
        showLabels: true,
        showDescriptions: false,
        showSubfeatureLabels: true,
      }),
    ).toHaveLength(0)
  })

  test('still walks when a held flag matches a kind the region baked', () => {
    const data = trapData({ name: true, description: false, subfeature: false })
    expect(() =>
      collect(data, FULL_REGION, {
        showLabels: true,
        showDescriptions: false,
        showSubfeatureLabels: false,
      }),
    ).toThrow('walked the label map')
  })
})

describe('forEachRenderedLabel', () => {
  test('skips features whose bp span is outside the region', () => {
    const data = makeData({
      f1: makeLabelData('f1', { minX: 600, maxX: 700 }),
    })
    const result = collect(
      data,
      { ...FULL_REGION, start: 0, end: 500 },
      { showLabels: true, showDescriptions: true },
    )
    expect(result).toHaveLength(0)
  })

  // 1bp per px: the feature has left the region and its 80px name would start
  // left of it, so no label shows, forward or flipped.
  test('draws no label for a feature that has left the region', () => {
    const overhanging = (minX: number, maxX: number) =>
      makeData({
        f1: makeLabelData('f1', {
          minX,
          maxX,
          nameLabel: makeLabel({ textWidth: 80 }),
        }),
      })
    const visibility = { showLabels: true, showDescriptions: false }
    expect(
      collect(
        overhanging(90, 95),
        { ...FULL_REGION, start: 96, end: 1096 },
        visibility,
      ).flatMap(e => e.labels),
    ).toEqual([])
    expect(
      collect(
        overhanging(1002, 1007),
        { ...FULL_REGION, reversed: true },
        visibility,
      ).flatMap(e => e.labels),
    ).toEqual([])
  })

  test('does not emit when no labels would render', () => {
    const data = makeData({
      f1: makeLabelData('f1', { nameLabel: makeLabel() }),
    })
    const result = collect(data, FULL_REGION, {
      showLabels: false,
      showDescriptions: false,
    })
    expect(result).toHaveLength(0)
  })

  test('places the description one label-line below the name when both shown', () => {
    const data = makeData({
      f1: makeLabelData('f1', {
        nameLabel: makeLabel({ text: 'name' }),
        descriptionLabel: makeLabel({ text: 'desc' }),
      }),
    })
    const [emitted] = collect(data, FULL_REGION, {
      showLabels: true,
      showDescriptions: true,
    })
    expect(emitted!.labels.map(l => l.kind)).toEqual(['name', 'desc'])
    expect(emitted!.labels[1]!.labelY - emitted!.labels[0]!.labelY).toBe(
      LABEL_FONT,
    )
  })

  test('lifts the description into the name row when the name is hidden', () => {
    const data = makeData({
      f1: makeLabelData('f1', {
        nameLabel: makeLabel({ text: 'name' }),
        descriptionLabel: makeLabel({ text: 'desc' }),
      }),
    })
    const [emitted] = collect(data, FULL_REGION, {
      showLabels: false,
      showDescriptions: true,
    })
    const [named] = collect(data, FULL_REGION, {
      showLabels: true,
      showDescriptions: true,
    })
    expect(emitted!.labels.map(l => l.kind)).toEqual(['desc'])
    expect(emitted!.labels[0]!.labelY).toBe(named!.labels[0]!.labelY)
  })

  test('does not mutate the source descriptionLabel when collapsing', () => {
    const description = makeLabel({ text: 'desc' })
    const data = makeData({
      f1: makeLabelData('f1', {
        descriptionLabel: description,
      }),
    })
    collect(data, FULL_REGION, { showLabels: false, showDescriptions: true })
    expect(description).toEqual(makeLabel({ text: 'desc' }))
  })

  test('passes through subfeature label with isOverlay flag', () => {
    const data = makeData({
      f1: makeLabelData('f1', {
        subfeatureLabel: {
          ...makeLabel({ text: 'sub' }),
          isOverlay: true,
        },
      }),
    })
    const [emitted] = collect(data, FULL_REGION, {
      showLabels: true,
      showDescriptions: true,
    })
    const resolved = emitted!.labels[0]!
    if (resolved.kind === 'more') {
      throw new Error('expected the subfeature label, got the isoform badge')
    }
    expect(resolved.kind).toBe('sub')
    expect(resolved.label.isOverlay).toBe(true)
  })

  // The backing rect is fontSize + 1 tall from the body's top, so the text may
  // be no taller than the body plus the row's padding.
  test('sizes an overlay label to the body it sits on', () => {
    const overlayOn = (topY: number, featureHeight: number) =>
      makeLabelData('f1', {
        topY,
        featureHeight,
        subfeatureLabel: { ...makeLabel({ text: 'sub' }), isOverlay: true },
      })
    const placed = (labelData: FeatureLabelData) =>
      collect(makeData({ f1: labelData }), FULL_REGION, {
        showLabels: false,
        showDescriptions: false,
      })[0]?.labels[0]

    expect(placed(overlayOn(40, 20))).toMatchObject({
      labelY: 40,
      fontSize: LABEL_FONT,
    })
    expect(placed(overlayOn(40, 8))).toMatchObject({ labelY: 40, fontSize: 9 })
    expect(placed(overlayOn(40, 5))).toBeUndefined()
  })

  // A subfeature label outlives both feature-label flags but not the fit squeeze,
  // which scales the row it was reserved in while the text keeps its font size.
  test('drops the subfeature label when the fit squeeze has hidden it', () => {
    const data = makeData({
      f1: makeLabelData('f1', {
        subfeatureLabel: { ...makeLabel({ text: 'sub' }), isOverlay: false },
      }),
    })
    expect(
      collect(data, FULL_REGION, {
        showLabels: false,
        showDescriptions: false,
      }),
    ).toHaveLength(1)
    expect(
      collect(data, FULL_REGION, {
        showLabels: false,
        showDescriptions: false,
        showSubfeatureLabels: false,
      }),
    ).toEqual([])
  })

  test('left-aligns labels wider than the feature', () => {
    const data = makeData({
      f1: makeLabelData('f1', {
        minX: 100,
        maxX: 110,
        nameLabel: makeLabel({ textWidth: 500 }),
      }),
    })
    const [emitted] = collect(data, FULL_REGION, {
      showLabels: true,
      showDescriptions: true,
    })
    expect(emitted!.labels[0]!.labelX).toBe(100)
  })

  test('clamps left edge of label to screenStartPx when feature starts off-screen', () => {
    const data = makeData({
      f1: makeLabelData('f1', {
        minX: 0,
        maxX: 500,
        nameLabel: makeLabel({ textWidth: 30 }),
      }),
    })
    const [emitted] = collect(
      data,
      { ...FULL_REGION, screenStartPx: 50 },
      { showLabels: true, showDescriptions: true },
    )
    expect(emitted!.labels[0]!.labelX).toBeGreaterThanOrEqual(50)
  })

  // For a gene wider than the window the clamp alone decides where its name goes,
  // and at 0 it lands on the panel border.
  test('a feature running off the left holds its label inside the edge', () => {
    const data = makeData({
      f1: makeLabelData('f1', {
        minX: -400,
        maxX: 900,
        nameLabel: makeLabel({ textWidth: 30 }),
      }),
    })
    const [emitted] = collect(data, FULL_REGION, {
      showLabels: true,
      showDescriptions: true,
    })
    expect(emitted!.labels[0]!.labelX).toBe(LABEL_EDGE_GUTTER_PX)
  })

  // The right-edge clamp would start this label 28px left of the view, where
  // only its tail would show.
  test('drops a label the visible slice of its feature cannot hold', () => {
    const data = makeData({
      f1: makeLabelData('f1', {
        minX: -400,
        maxX: 2,
        nameLabel: makeLabel({ textWidth: 30 }),
      }),
    })
    const [emitted] = collect(data, FULL_REGION, {
      showLabels: true,
      showDescriptions: true,
    })
    expect(emitted!.labels).toEqual([])
  })

  test('drops only the label that would be cut, keeping a name that fits', () => {
    const data = makeData({
      f1: makeLabelData('f1', {
        minX: -400,
        maxX: 60,
        nameLabel: makeLabel({ textWidth: 30 }),
        descriptionLabel: makeLabel({
          text: 'uncharacterized protein',
          textWidth: 120,
        }),
      }),
    })
    const [emitted] = collect(data, FULL_REGION, {
      showLabels: true,
      showDescriptions: true,
    })
    expect(emitted!.labels.map(l => l.kind)).toEqual(['name'])
    expect(emitted!.labels[0]!.labelX).toBe(LABEL_EDGE_GUTTER_PX)
  })

  test('culls a feature whose row is outside the cull band', () => {
    const data = makeData({
      near: makeLabelData('near', {
        topY: 100,
        nameLabel: makeLabel({ text: 'near' }),
      }),
      far: makeLabelData('far', {
        topY: 5000,
        nameLabel: makeLabel({ text: 'far' }),
      }),
    })
    const result = collect(
      data,
      FULL_REGION,
      { showLabels: true, showDescriptions: true },
      { top: 0, bottom: 400 },
    )
    expect(result.map(r => r.featureId)).toEqual(['near'])
  })

  test('keeps a feature within the cull band', () => {
    const data = makeData({
      f1: makeLabelData('f1', {
        topY: 300,
        nameLabel: makeLabel(),
      }),
    })
    const result = collect(
      data,
      FULL_REGION,
      { showLabels: true, showDescriptions: true },
      { top: 200, bottom: 700 },
    )
    expect(result).toHaveLength(1)
  })
})

describe('a stacked gene’s name moves up to the rows drawn over it', () => {
  // Three rows, the lower two starting further right each time
  const stackRows = [
    { minX: 100, maxX: 400, bottomPx: 10, textWidth: 0 },
    { minX: 300, maxX: 600, bottomPx: 22, textWidth: 0 },
    { minX: 500, maxX: 900, bottomPx: 34, textWidth: 0 },
  ]
  const context = {
    showLabels: true,
    showDescriptions: true,
    showSubfeatureLabels: true,
    fontSize: 11,
    colors: TEST_LABEL_COLORS,
  }
  const gene = (overrides: Partial<FeatureLabelData> = {}) =>
    makeLabelData('g', {
      minX: 100,
      maxX: 900,
      topY: 50,
      featureHeight: 34,
      nameLabel: makeLabel(),
      stackRows,
      ...overrides,
    })
  const nameY = (
    labelData: FeatureLabelData,
    region: BpRegionBounds = FULL_REGION,
    geneBars = false,
    showSubfeatureLabels = true,
  ) => {
    let y: number | undefined
    forEachRenderedLabel(
      makeData({ g: labelData }),
      region,
      { ...context, geneBars, showSubfeatureLabels },
      (_id, labels) => {
        y = labels[0]?.labelY
      },
    )
    return y
  }
  const panned = (start: number) => ({
    ...FULL_REGION,
    start,
    end: start + 1000,
  })

  test('to the first row at the gene’s start, and down a row as it slides under each', () => {
    expect(nameY(gene())).toBe(62)
    expect(nameY(gene(), panned(300))).toBe(74)
    expect(nameY(gene(), panned(550))).toBe(86)
  })

  test('to the last row in a flipped region, where that row is over it', () => {
    expect(nameY(gene(), { ...FULL_REGION, reversed: true })).toBe(86)
  })

  test('stays on the last line with a gene bar, or with no row over it', () => {
    expect(nameY(gene(), FULL_REGION, true)).toBe(86)
    expect(nameY(gene({ stackRows: stackRows.slice(1) }))).toBe(86)
  })

  test('stays on the last line under rows named underneath, while those names draw', () => {
    const named = gene({
      stackRows: stackRows.map(row => ({ ...row, namedBelow: true })),
    })
    expect(nameY(named)).toBe(86)
    expect(nameY(named, FULL_REGION, false, false)).toBe(62)
  })

  test('clears a row whose own label or strand arrow reaches it', () => {
    const labelled = { minX: 60, maxX: 70, bottomPx: 34, textWidth: 40 }
    expect(nameY(gene({ stackRows: [stackRows[0]!, labelled] }))).toBe(86)
    const arrowed = { minX: 60, maxX: 95, bottomPx: 34, textWidth: 0 }
    expect(nameY(gene({ stackRows: [stackRows[0]!, arrowed] }))).toBe(86)
  })

  test('counts a description wider than the name', () => {
    const descriptionLabel = makeLabel({ textWidth: 250 })
    expect(nameY(gene({ descriptionLabel }))).toBe(74)
  })

  test('is placed again where the right edge moves it under other rows', () => {
    const labelData = gene({
      minX: 960,
      maxX: 1400,
      nameLabel: makeLabel({ text: 'LONGGENENAME', textWidth: 80 }),
      stackRows: [
        { minX: 960, maxX: 1400, bottomPx: 10, textWidth: 0 },
        { minX: 920, maxX: 930, bottomPx: 22, textWidth: 0 },
        { minX: 1200, maxX: 1400, bottomPx: 34, textWidth: 0 },
      ],
    })
    const ys: number[] = []
    forEachFittedLabel(
      [{ ...FULL_REGION, displayedRegionIndex: 0 }],
      new Map([
        [
          0,
          makeFeatureData({ floatingLabelsData: new Map([['g', labelData]]) }),
        ],
      ]),
      context,
      { right: 1000, bottom: 500 },
      undefined,
      labels => {
        ys.push(...labels.map(l => l.labelY))
      },
    )
    expect(ys).toEqual([74])
  })
})

describe('placeGeneBars', () => {
  const stackRows = [
    { minX: 100, maxX: 200, bottomPx: 10, textWidth: 0 },
    { minX: 100, maxX: 200, bottomPx: 34, textWidth: 0 },
  ]
  const bars = (labelData: Partial<FeatureLabelData>, geneBars = true) =>
    placeGeneBars(
      [{ ...FULL_REGION, start: 150, end: 1150, displayedRegionIndex: 0 }],
      new Map([
        [
          0,
          makeFeatureData({
            floatingLabelsData: new Map([
              [
                'g',
                makeLabelData('g', { nameLabel: makeLabel(), ...labelData }),
              ],
            ]),
          }),
        ],
      ]),
      {
        showLabels: true,
        showDescriptions: true,
        showSubfeatureLabels: true,
        fontSize: 11,
        geneBars,
      },
      { top: 0, bottom: 500 },
    )

  test('spans the visible part of a stacked gene on its name’s line', () => {
    expect(bars({ stackRows, topY: 50, featureHeight: 34 })).toEqual([
      expect.objectContaining({ left: 0, width: 50, top: 86, height: 11 }),
    ])
  })

  test('draws none with the setting off, or for a gene of one row', () => {
    expect(bars({ stackRows }, false)).toEqual([])
    expect(bars({})).toEqual([])
  })
})

describe('labelCullBand', () => {
  test('spans one bucket of margin on each side of the viewport', () => {
    const band = labelCullBand(0, 800)
    expect(band.top).toBe(-LABEL_CULL_BUCKET_PX)
    expect(band.bottom).toBe(800 + 2 * LABEL_CULL_BUCKET_PX)
  })

  test('covers the visible viewport for every scrollTop within a bucket', () => {
    const viewportHeight = 700
    const bucket = 3
    const band = labelCullBand(bucket, viewportHeight)
    // The extremes of scrollTop that still map to this bucket.
    const minScroll = bucket * LABEL_CULL_BUCKET_PX
    const maxScroll = (bucket + 1) * LABEL_CULL_BUCKET_PX
    expect(band.top).toBeLessThanOrEqual(minScroll)
    expect(band.bottom).toBeGreaterThanOrEqual(maxScroll + viewportHeight)
  })
})

describe('exactCullBand', () => {
  test('is the viewport, padded above by the label stack only', () => {
    const band = exactCullBand(500, 300, LABEL_FONT)
    expect(band.top).toBe(500 - labelStackHeightPx(LABEL_FONT))
    expect(band.bottom).toBe(800)
    expect(viewportBand(500, 300)).toEqual({ top: 500, bottom: 800 })
  })

  test('is narrower than the bucketed band at every scrollTop', () => {
    const bucket = 1
    const bucketed = labelCullBand(bucket, 300)
    const first = bucket * LABEL_CULL_BUCKET_PX
    for (const scrollTop of [
      first,
      first + 1,
      first + LABEL_CULL_BUCKET_PX / 2,
      first + LABEL_CULL_BUCKET_PX - 1,
    ]) {
      expect(labelScrollBucket(scrollTop)).toBe(bucket)
      const exact = exactCullBand(scrollTop, 300, LABEL_FONT)
      expect(exact.top).toBeGreaterThan(bucketed.top)
      expect(exact.bottom).toBeLessThan(bucketed.bottom)
    }
  })
})

describe('forEachDisplayLabel', () => {
  function regionWithData(displayedRegionIndex: number): RegionWithData {
    return { ...FULL_REGION, displayedRegionIndex }
  }

  const everyKind = {
    showLabels: true,
    showDescriptions: true,
    showSubfeatureLabels: true,
    fontSize: LABEL_FONT,
    colors: TEST_LABEL_COLORS,
  }

  function emittedIds(
    regions: RegionWithData[],
    data: Record<string, FeatureLabelData>[],
  ) {
    const emitted: string[] = []
    forEachDisplayLabel(
      regions,
      new Map(data.map((d, i) => [i, makeData(d)])),
      everyKind,
      featureId => {
        emitted.push(featureId)
      },
    )
    return emitted
  }

  const named = (id: string, minX: number, maxX: number) =>
    makeLabelData(id, { minX, maxX, nameLabel: makeLabel() })

  test('emits a feature label once when it spans back-to-back regions', () => {
    // A collapsed-intron feature is laid out into both exons' data.
    const spanning = { f1: named('f1', 400, 1600) }
    const exons = [
      { start: 0, end: 500, screenStartPx: 0, screenEndPx: 500 },
      { start: 1500, end: 2000, screenStartPx: 500, screenEndPx: 1000 },
    ].map((r, displayedRegionIndex) => ({ ...r, displayedRegionIndex }))
    expect(emittedIds(exons, [spanning, spanning])).toEqual(['f1'])
  })

  test('labels a feature again in a region that goes back over its sequence', () => {
    const contig = { f1: named('f1', 100, 200) }
    expect(
      emittedIds([regionWithData(0), regionWithData(1)], [contig, contig]),
    ).toEqual(['f1', 'f1'])
  })

  test.each([false, true])(
    'labels a breakend both halves of a split hold once, past the divider (reversed: %s)',
    reversed => {
      const low = { start: 0, end: 501 }
      const high = { start: 500, end: 1000 }
      const halves = (reversed ? [high, low] : [low, high]).map((r, i) => ({
        ...r,
        reversed,
        screenStartPx: i * 500,
        screenEndPx: (i + 1) * 500,
        displayedRegionIndex: i,
      }))
      const data = makeData({
        bnd: named('bnd', 500, 501),
        gene: named('gene', 450, 550),
      })
      const emitted: [string, number][] = []
      forEachDisplayLabel(
        halves,
        new Map([0, 1].map(i => [i, data])),
        everyKind,
        (featureId, _labels, region) => {
          emitted.push([featureId, region.displayedRegionIndex])
        },
      )
      expect(emitted).toEqual([
        ['gene', 0],
        ['bnd', 1],
        ['gene', 1],
      ])
    },
  )

  test('labels a feature cut at the origin once where its pieces meet at the seam', () => {
    const tail = { 'dloop-origin': named('dloop-origin', 0, 100) }
    const seam = [regionWithData(0), regionWithData(1)]
    expect(
      emittedIds(seam, [{ dloop: named('dloop', 900, 1000) }, tail]),
    ).toEqual(['dloop'])
    expect(
      emittedIds(seam, [{ other: named('other', 900, 1000) }, tail]),
    ).toEqual(['other', 'dloop-origin'])
  })

  test('still emits distinct features from different regions', () => {
    const laidOutDataMap = new Map([
      [0, makeData({ f1: makeLabelData('f1', { nameLabel: makeLabel() }) })],
      [1, makeData({ f2: makeLabelData('f2', { nameLabel: makeLabel() }) })],
    ])
    const emitted: string[] = []
    forEachDisplayLabel(
      [regionWithData(0), regionWithData(1)],
      laidOutDataMap,
      {
        showLabels: true,
        showDescriptions: true,
        showSubfeatureLabels: true,
        fontSize: LABEL_FONT,
        colors: TEST_LABEL_COLORS,
      },
      featureId => {
        emitted.push(featureId)
      },
    )
    expect(emitted.sort()).toEqual(['f1', 'f2'])
  })

  test('drops a part’s label meeting a sibling’s only where the two share a label row', () => {
    const drawnIds = (sharesLabelRow: boolean) => {
      const part = (id: string) =>
        makeLabelData(id, {
          parentFeatureId: 'parent',
          sharesLabelRow,
          subfeatureLabel: { ...makeLabel({ text: id }), isOverlay: false },
        })
      const drawn: string[] = []
      forEachDisplayLabel(
        [regionWithData(0)],
        new Map([[0, makeData({ a: part('a'), b: part('b') })]]),
        everyKind,
        (featureId, labels) => {
          if (labels.length > 0) {
            drawn.push(featureId)
          }
        },
      )
      return drawn
    }
    expect(drawnIds(true)).toEqual(['a'])
    expect(drawnIds(false)).toEqual(['a', 'b'])
  })

  test('emits nothing when the caller has hidden every label kind', () => {
    const data = makeData({
      f1: makeLabelData('f1', {
        nameLabel: makeLabel(),
        descriptionLabel: makeLabel({ text: 'desc' }),
      }),
    })
    const emitted: string[] = []
    forEachDisplayLabel(
      [regionWithData(0)],
      new Map([[0, data]]),
      {
        showLabels: false,
        showDescriptions: false,
        showSubfeatureLabels: false,
        fontSize: LABEL_FONT,
        colors: TEST_LABEL_COLORS,
      },
      featureId => {
        emitted.push(featureId)
      },
    )
    expect(emitted).toEqual([])
  })
})

describe('the width the packer reserves for a name and a description', () => {
  const sized = (text: string) =>
    makeLabel({ text, textWidth: measureText(text, LABEL_FONT) })
  const reservedPx = (name?: string, description?: string) =>
    keptOverhangWidthPx(
      renderedLabelWidths(
        makeLabelData('feat1', {
          nameLabel: name === undefined ? undefined : sized(name),
          descriptionLabel:
            description === undefined ? undefined : sized(description),
        }),
        true,
        true,
        LABEL_FONT,
      ),
      true,
      true,
    )

  test('is the padded label, whatever the feature under it spans', () => {
    expect(reservedPx('rs12345')).toBeCloseTo(
      measureText('rs12345', LABEL_FONT) + LABEL_PADDING_PX,
    )
  })

  test('is 0 with no labels', () => {
    expect(reservedPx()).toBe(0)
  })

  test('is the widest label where there are several', () => {
    const wide = 'LongLabelText_description'
    expect(reservedPx('X', wide)).toBe(reservedPx(wide))
    expect(reservedPx(wide, 'X')).toBe(reservedPx(wide))
  })
})

// Drift between the room reserved for a feature's labels and the labels emitted
// is silent, and costs either a strip of reserved whitespace with no text in it
// or a label overhanging the box the packer sized for it.
describe('the reservation and the ink agree', () => {
  const NAME = 'a-name-of-some-length'
  const DESC = 'a-description-that-is-much-longer-than-the-name'

  const sized = (text: string) => ({
    ...makeLabel({ text, textWidth: measureText(text, LABEL_FONT) }),
  })

  const present = [
    { name: false, desc: false },
    { name: true, desc: false },
    { name: false, desc: true },
    { name: true, desc: true },
  ]

  test.each([
    { showLabels: true, showDescriptions: true },
    { showLabels: true, showDescriptions: false },
    { showLabels: false, showDescriptions: true },
    { showLabels: false, showDescriptions: false },
  ])(
    'showLabels=$showLabels showDescriptions=$showDescriptions',
    visibility => {
      for (const p of present) {
        const labelData = makeLabelData('f1', {
          nameLabel: p.name ? sized(NAME) : undefined,
          descriptionLabel: p.desc ? sized(DESC) : undefined,
        })
        const emitted = collect(
          makeData({ f1: labelData }),
          FULL_REGION,
          visibility,
        )
        const labels = emitted[0]?.labels ?? []
        const reserved = keptOverhangWidthPx(
          renderedLabelWidths(
            labelData,
            visibility.showLabels,
            visibility.showDescriptions,
            LABEL_FONT,
          ),
          true,
          true,
        )

        expect(reserved > 0).toBe(labels.length > 0)
        if (labels.length > 0) {
          expect(reserved).toBeCloseTo(
            Math.max(...labels.map(l => l.label.textWidth)) + LABEL_PADDING_PX,
          )
        }
      }
    },
  )
})

describe('labelsWithinEdges', () => {
  const name = (labelX: number, text = 'GENE1'): ResolvedLabel => ({
    label: { text, textWidth: 30 },
    labelX,
    labelY: 0,
    fontSize: 11,
    kind: 'name',
    color: 'black',
  })
  const desc = (labelX: number, text: string): ResolvedLabel => ({
    label: { text, textWidth: 30 },
    labelX,
    labelY: 11,
    fontSize: 11,
    kind: 'desc',
    color: 'grey',
  })
  const badge = (labelX: number): ResolvedLabel => ({
    label: { text: '+3', textWidth: 10, hidden: 3, expanded: false },
    labelX,
    labelY: 0,
    kind: 'more',
    color: 'grey',
  })
  const overlaySub = (labelX: number): ResolvedLabel => ({
    label: { text: 'EXON 1', textWidth: 30, isOverlay: true },
    labelX,
    labelY: -10,
    fontSize: 11,
    kind: 'sub',
    color: 'white',
  })
  const edges = { left: 4, right: 100, bottom: 50 }
  const width = (text: string) => measureText(text, 11, 'sans-serif')
  const nameWidth = width('GENE1')

  test('keeps a name and badge that end inside the edges', () => {
    const labels = [name(0), badge(nameWidth + 4)]
    expect(labelsWithinEdges(labels, edges, 11, 'sans-serif')).toEqual(labels)
  })

  test('anchors a name the right edge would cut to end at it, its badge ending the row', () => {
    const badgeWidth = measureText('+3', 11 * 0.85, 'sans-serif')
    const start = 100 - nameWidth / 2
    const [movedName, movedBadge] = labelsWithinEdges(
      [name(start), badge(start + nameWidth + 4)],
      edges,
      11,
      'sans-serif',
    )
    expect(movedBadge?.endX).toBe(100)
    expect(movedName?.endX).toBeCloseTo(100 - 4 - badgeWidth)
    expect(movedName?.labelX).toBeCloseTo(100 - 4 - badgeWidth - nameWidth)
  })

  test('an expanded badge ends the row clear of its name', () => {
    const start = 100 - nameWidth / 2
    const [movedName, movedBadge] = labelsWithinEdges(
      [
        name(start),
        {
          label: { text: 'less', textWidth: 10, hidden: 3, expanded: true },
          labelX: start + nameWidth + 4,
          labelY: 0,
          kind: 'more',
          color: 'grey',
        },
      ],
      edges,
      11,
      'sans-serif',
    )
    expect(movedBadge?.endX).toBe(100)
    expect(movedName?.endX).toBeLessThan(movedBadge!.labelX)
  })

  test('drops a name wider than the room left of the right edge', () => {
    expect(
      labelsWithinEdges(
        [name(50), badge(0)],
        { ...edges, right: nameWidth },
        11,
        'sans-serif',
      ),
    ).toEqual([])
  })

  test('drops a moved name that would start left of the region', () => {
    const start = 100 - nameWidth / 2
    expect(
      labelsWithinEdges(
        [name(start)],
        { ...edges, left: 70 },
        11,
        'sans-serif',
      ),
    ).toEqual([])
  })

  test('drops a moved name whose new place is taken, and keeps one that stays', () => {
    const taken = () => false
    expect(
      labelsWithinEdges(
        [name(100 - nameWidth / 2)],
        edges,
        11,
        'sans-serif',
        taken,
      ),
    ).toEqual([])
    expect(
      labelsWithinEdges([name(0)], edges, 11, 'sans-serif', taken),
    ).toEqual([name(0)])
  })

  test('drops a label the bottom edge would cut', () => {
    expect(
      labelsWithinEdges([name(0)], { ...edges, bottom: 5 }, 11, 'sans-serif'),
    ).toEqual([])
  })

  // A short name that fits and a long description that does not move as one
  // stack: the widest line ends at the edge, and the name keeps their shared
  // left edge.
  test('moves a name with the description the edge would cut, sharing a left edge', () => {
    const long = 'LONGER DESC'
    const [movedName, movedDesc] = labelsWithinEdges(
      [name(40), desc(40, long)],
      edges,
      11,
      'sans-serif',
    )
    expect(movedDesc?.endX).toBe(100)
    expect(movedDesc?.labelX).toBeCloseTo(100 - width(long))
    expect(movedName?.labelX).toBeCloseTo(100 - width(long))
    expect(movedName?.endX).toBeUndefined()
  })

  test('moves nothing where the new place of the stack is taken, keeping the lines that fit', () => {
    expect(
      labelsWithinEdges(
        [name(40), desc(40, 'LONGER DESC')],
        edges,
        11,
        'sans-serif',
        () => false,
      ),
    ).toEqual([name(40)])
  })

  test('drops an overlay subfeature label the edge would cut rather than move it off its exon', () => {
    expect(
      labelsWithinEdges(
        [name(0), overlaySub(100 - width('EXON 1') / 2)],
        edges,
        11,
        'sans-serif',
      ),
    ).toEqual([name(0)])
  })
})

describe('forEachFittedLabel', () => {
  const region: RegionWithData = { ...FULL_REGION, displayedRegionIndex: 0 }
  const context = {
    showLabels: true,
    showDescriptions: false,
    showSubfeatureLabels: false,
    fontSize: LABEL_FONT,
    colors: TEST_LABEL_COLORS,
  }
  const text = 'A NAME WIDER THAN ITS FEATURE'
  const width = measureText(text, LABEL_FONT, 'sans-serif')
  const named = (featureId: string, minX: number, maxX: number, name = text) =>
    makeLabelData(featureId, {
      minX,
      maxX,
      nameLabel: makeLabel({ text: name, textWidth: 150 }),
    })

  function fitAll(
    regions: RegionWithData[],
    data: FeatureDataResult[],
    labelContext = context,
  ) {
    const out: FittedLabel[] = []
    forEachFittedLabel(
      regions,
      new Map(data.map((d, i) => [i, d])),
      labelContext,
      { right: 1000, bottom: 100 },
      'sans-serif',
      labels => {
        out.push(...labels)
      },
    )
    return out
  }

  // The feature at 960-990px names itself past the 1000px edge, so the name
  // moves left to end at 1000px, over where `neighbour` sits when it shares
  // the label's row or the row below.
  function fitted(neighbourTopPx: number) {
    return fitAll(
      [region],
      [
        makeFeatureData({
          flatbushItems: [
            makeFlatbushItem({
              featureId: 'edge',
              startBp: 960,
              endBp: 990,
              topPx: 0,
              bottomPx: 10,
            }),
            makeFlatbushItem({
              featureId: 'neighbour',
              startBp: 900,
              endBp: 950,
              topPx: neighbourTopPx,
              bottomPx: neighbourTopPx + 10,
            }),
          ],
          floatingLabelsData: new Map([['edge', named('edge', 960, 990)]]),
        }),
      ],
    )
  }

  test('anchors a label the right edge would cut to end at it', () => {
    const [moved] = fitted(60)
    expect(moved?.endX).toBe(1000)
    expect(moved?.labelX).toBeCloseTo(1000 - width)
  })

  test('drops it where the move would land on a feature in the row below', () => {
    expect(fitted(10)).toEqual([])
  })

  test('drops it where the move would put it under an unnamed feature in its own row', () => {
    expect(fitted(0)).toEqual([])
  })

  // chrA fills 0-890px and chrB 900-1000px: moved to end at the edge, a name
  // under chrB's 910-960px feature would start back over chrA.
  test('drops it where the move would carry it back past its region', () => {
    const chrA = { start: 0, end: 890, screenStartPx: 0, screenEndPx: 890 }
    const chrB = { start: 0, end: 100, screenStartPx: 900, screenEndPx: 1000 }
    expect(
      fitAll(
        [
          { ...chrA, displayedRegionIndex: 0 },
          { ...chrB, displayedRegionIndex: 1 },
        ],
        [
          makeFeatureData(),
          makeFeatureData({
            floatingLabelsData: new Map([['b', named('b', 10, 60)]]),
          }),
        ],
      ),
    ).toEqual([])
  })

  // `a` at 940-945px and `b` at 960-990px share a row and both name
  // themselves past the edge. Moved, either name would hang under the
  // other's body and read as its name, so neither moves, whichever arrives
  // first.
  test('moves no name under another body in its row, in either order', () => {
    const items = [
      makeFlatbushItem({
        featureId: 'a',
        startBp: 940,
        endBp: 945,
        topPx: 0,
        bottomPx: 10,
      }),
      makeFlatbushItem({
        featureId: 'b',
        startBp: 960,
        endBp: 990,
        topPx: 0,
        bottomPx: 10,
      }),
    ]
    const a = ['a', named('a', 940, 945, 'AAAAAAAAAAAA')] as const
    const b = ['b', named('b', 960, 990, 'BBBBBBBBBBBB')] as const
    const fit = (order: (typeof a | typeof b)[]) =>
      fitAll(
        [region],
        [
          makeFeatureData({
            flatbushItems: items,
            floatingLabelsData: new Map(order),
          }),
        ],
      )
    expect(fit([a, b])).toEqual([])
    expect(fit([b, a])).toEqual([])
  })

  // Neither wins by arriving first: both stay where the layout put them,
  // where the edge cuts them, so both are dropped.
  test('moves neither of two labels whose moves would land on each other', () => {
    const fitted = fitAll(
      [region],
      [
        makeFeatureData({
          floatingLabelsData: new Map([
            ['first', named('first', 960, 990, `FIRST ${text}`)],
            ['second', named('second', 970, 995, `SECOND ${text}`)],
          ]),
        }),
      ],
    )
    expect(fitted).toEqual([])
  })

  // `b` names itself where it is, in a line that fits, and moving `a` would
  // land on that name, which stays even when `b`'s own stack moves nowhere.
  test('does not move a label onto a name that fits where it is', () => {
    const bDesc = 'A DESCRIPTION OF B RUNS PAST THE EDGE'
    const fitted = fitAll(
      [region],
      [
        makeFeatureData({
          floatingLabelsData: new Map([
            ['a', named('a', 960, 990)],
            [
              'b',
              makeLabelData('b', {
                minX: 820,
                maxX: 830,
                nameLabel: makeLabel({ text: 'B', textWidth: 8 }),
                descriptionLabel: makeLabel({ text: bDesc, textWidth: 150 }),
              }),
            ],
          ]),
        }),
      ],
      { ...context, showDescriptions: true },
    )
    expect(fitted.map(l => l.label.text)).toEqual(['B', bDesc])
  })

  // The reversed-region golden: a point feature at 753px names itself in a
  // line that fits, but its description runs past the edge, and moving the
  // stack would land it on the description of `f07` to its left. Nothing
  // moves: the name stays where the layout put it, set by its start, and the
  // description the edge would cut is dropped.
  test('keeps a name that fits in place when its stack cannot move, in a reversed region', () => {
    const reversed: RegionWithData = { ...region, reversed: true }
    const data = makeFeatureData({
      floatingLabelsData: new Map([
        [
          'f07',
          makeLabelData('f07', {
            minX: 300,
            maxX: 400,
            nameLabel: makeLabel({ text: 'f07', textWidth: 18 }),
            descriptionLabel: makeLabel({
              text: 'This is an example',
              textWidth: 95,
            }),
          }),
        ],
        [
          'snp',
          makeLabelData('snp', {
            minX: 247,
            maxX: 248,
            nameLabel: makeLabel({ text: 'FakeSNP', textWidth: 48 }),
            descriptionLabel: makeLabel({
              text: 'This is a fake SNP that should appear at 1000 with length 1',
              textWidth: 300,
            }),
          }),
        ],
      ]),
    })
    const withDescriptions = { ...context, showDescriptions: true }
    const placed: ResolvedLabel[] = []
    forEachDisplayLabel(
      [reversed],
      new Map([[0, data]]),
      withDescriptions,
      (_, labels) => {
        placed.push(...labels)
      },
    )
    const fitted: FittedLabel[] = []
    forEachFittedLabel(
      [reversed],
      new Map([[0, data]]),
      withDescriptions,
      { right: 1000, bottom: 100 },
      'sans-serif',
      labels => {
        fitted.push(...labels)
      },
    )
    const fakeSnp = placed.find(l => l.label.text === 'FakeSNP')
    expect(fakeSnp?.labelX).toBeGreaterThan(700)
    expect(fitted.map(l => l.label.text)).toEqual([
      'f07',
      'This is an example',
      'FakeSNP',
    ])
    expect(fitted.find(l => l.label.text === 'FakeSNP')).toEqual(fakeSnp)
  })

  // The README's derivative-chromosome figure: a long segment named under
  // itself, then three short ones at the right edge, each a row lower, whose
  // names all move left under the long one's span. A row's `bottomPx` already
  // holds its label line, so nothing above reaches a moved name.
  test('keeps every name moved under a named feature in the rows above', () => {
    const rowPx = 24
    const segments = [
      ['chr3', 0, 818, 'chr3:25,326,821-25,359,568 (32.7 kb)'],
      ['chr10', 820, 830, 'chr10:58,717,463-58,717,662 (199 bp)'],
      ['chr12', 835, 843, 'chr12:72,273,111-72,273,294 (183 bp inverted)'],
      ['chr3b', 850, 1000, 'chr3:25,352,683-25,359,111 (6.4 kb inverted)'],
    ] as const
    const fitted = fitAll(
      [region],
      [
        makeFeatureData({
          flatbushItems: segments.map(([featureId, startBp, endBp], row) =>
            makeFlatbushItem({
              featureId,
              startBp,
              endBp,
              topPx: row * rowPx,
              bottomPx: (row + 1) * rowPx,
            }),
          ),
          floatingLabelsData: new Map(
            segments.map(([featureId, minX, maxX, name], row) => [
              featureId,
              makeLabelData(featureId, {
                minX,
                maxX,
                topY: row * rowPx,
                nameLabel: makeLabel({ text: name, textWidth: 150 }),
              }),
            ]),
          ),
        }),
      ],
    )
    expect(fitted.map(l => l.endX)).toEqual([undefined, 1000, 1000, 1000])
  })
})
