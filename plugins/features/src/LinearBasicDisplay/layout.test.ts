import { GROUP_LABEL_HEIGHT } from '@jbrowse/display-kit/groupLabelStyle'

import { LABEL_FONT_SIZE } from '../RenderFeatureDataRPC/constants.ts'
import { ROW_PADDING } from '../RenderFeatureDataRPC/glyphs/glyphUtils.ts'
import {
  labelsMap,
  makeFeatureData as makeBaseFeatureData,
  makeFlatbushItem,
  packStackedGenes,
} from '../RenderFeatureDataRPC/testUtils.ts'
import { scaleLaidOutData } from './applyLayout.ts'
import { drawnRuns } from './drawnAxis.ts'
import { featureGroupSections } from './facet.ts'
import {
  keepNamesThatFit,
  solveLabelRoomFactor,
  solveLabelRoomFactors,
} from './fitLadder.ts'
import { namedLabelTiers } from './labelReservation.ts'
import {
  computeLaidOutData,
  createContentHeightProbe,
  createIncrementalLayout,
  createPackHeightProbe,
} from './layout.ts'
import { rowMetrics } from './layoutInputs.ts'
import { featureIdsTouchingBlocks, maxBottom } from './layoutQueries.ts'
import { prepareRunPack } from './packRef.ts'
import { WHOLE_REF, packedContentHeight } from './testUtils.ts'

import type { Compactness } from '../RenderFeatureDataRPC/renderConfig.ts'
import type {
  FeatureDataResult,
  FloatingLabelsDataMap,
} from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { LayoutRegionData } from './layoutInputs.ts'

function makeFeatureData(opts: {
  features: {
    featureId: string
    startBp: number
    endBp: number
    height: number
    strand?: number
    densityFade?: boolean
    gene?: boolean
  }[]
  regionKey?: string
  bounds?: [number, number]
  drawnFromBp?: number
  reversed?: boolean
}): LayoutRegionData {
  const { features } = opts
  const [regionStart, regionEnd] = opts.bounds ?? [
    WHOLE_REF.regionStart,
    WHOLE_REF.regionEnd,
  ]
  return {
    regionKey: opts.regionKey ?? 'v:ctgA',
    ...WHOLE_REF,
    regionStart,
    regionEnd,
    // a contig of its own draws past the first
    drawnFromBp: opts.drawnFromBp ?? (opts.regionKey ? 100_000 : 0),
    reversed: opts.reversed === true,
    ...makeBaseFeatureData({
      flatbushItems: features.map(f =>
        makeFlatbushItem({
          featureId: f.featureId,
          type: 'feature',
          startBp: f.startBp,
          endBp: f.endBp,
          bottomPx: f.height,
          featureHeightPx: f.height,
          strand: f.strand,
          densityFade: !!f.densityFade,
          gene: f.gene,
        }),
      ),
      rectPositions: new Uint32Array(
        features.flatMap(f => [f.startBp, f.endBp]),
      ),
      rectYs: new Float32Array(features.length),
      rectHeights: new Float32Array(features.map(f => f.height)),
      rectColors: new Uint32Array(features.length),
      rectStrands: new Float32Array(features.length),
      rectDensityFade: new Uint32Array(
        features.map(f => (f.densityFade ? 1 : 0)),
      ),
      rectFeatureIndices: new Uint32Array(features.map((_, i) => i)),
    }),
  }
}

function layout(
  raw: Map<number, LayoutRegionData>,
  bpPerPx: number,
  showLabels = true,
  showDescriptions = true,
  reversed = false,
  compactness: Compactness = 'normal',
  collapsed = false,
) {
  const stamped = new Map(
    [...raw].map(([idx, data]) => [idx, { ...data, reversed }]),
  )
  return computeLaidOutData(stamped, {
    bpPerPx,
    showLabels,
    showDescriptions,
    compactness,
    collapsed,
    pinnedFeatureIds: new Set<string>(),
  })
}

function labeledFeatureData(
  features: {
    featureId: string
    startBp: number
    endBp: number
    height: number
    gene?: boolean
  }[],
  nameWidthPx = 40,
): LayoutRegionData {
  const base = makeFeatureData({ features })
  const floatingLabelsData: FeatureDataResult['floatingLabelsData'] = new Map()
  for (const f of features) {
    floatingLabelsData.set(f.featureId, {
      featureId: f.featureId,
      minX: f.startBp,
      maxX: f.endBp,
      topY: 0,
      featureHeight: f.height,
      nameLabel: {
        text: f.featureId,
        textWidth: nameWidthPx,
      },
    })
  }
  return { ...base, floatingLabelsData }
}

describe('fitWidth label decimation', () => {
  function decimate(
    data: LayoutRegionData,
    pinnedFeatureIds = new Set<string>(),
  ) {
    return computeLaidOutData(new Map([[0, data]]), {
      bpPerPx: 1,
      showLabels: true,
      showDescriptions: false,
      compactness: 'normal',
      collapsed: false,
      pinnedFeatureIds,
      labelDecimation: 'fitWidth',
    }).get(0)!
  }

  const keptName = (labels: FloatingLabelsDataMap, featureId: string) =>
    labels.get(featureId)?.nameLabel !== undefined

  const mixed = () =>
    labeledFeatureData([
      { featureId: 'crowded', startBp: 100, endBp: 110, height: 20 },
      { featureId: 'blocker', startBp: 115, endBp: 125, height: 20 },
    ])

  it('drops a crowded narrow name but keeps one with overhang room', () => {
    const labels = decimate(mixed()).floatingLabelsData
    expect(keptName(labels, 'crowded')).toBe(false)
    expect(keptName(labels, 'blocker')).toBe(true)
  })

  it('keeps a narrow name that has open whitespace to overhang into', () => {
    const labels = decimate(
      labeledFeatureData([
        { featureId: 'lonely', startBp: 100, endBp: 110, height: 20 },
      ]),
    ).floatingLabelsData
    expect(keptName(labels, 'lonely')).toBe(true)
  })

  it('keeps a pinned name even when a neighbor crowds it', () => {
    const labels = decimate(mixed(), new Set(['crowded'])).floatingLabelsData
    expect(keptName(labels, 'crowded')).toBe(true)
  })

  it('keeps every name under the default `all` policy', () => {
    const out = layout(new Map([[0, mixed()]]), 1, true, false).get(0)!
    expect(out.floatingLabelsData.get('crowded')).toBeDefined()
    expect(out.floatingLabelsData.get('blocker')).toBeDefined()
  })

  it('packs a shorter stack than `all` by dropping decimated name rows', () => {
    const narrowStack = () =>
      labeledFeatureData(
        Array.from({ length: 6 }, (_, i) => ({
          featureId: `n${i}`,
          startBp: 100 + i * 5,
          endBp: 110 + i * 5,
          height: 20,
        })),
      )
    const allH = maxBottom(
      new Map([
        [0, layout(new Map([[0, narrowStack()]]), 1, true, false).get(0)!],
      ]),
    )
    const decimatedH = maxBottom(new Map([[0, decimate(narrowStack())]]))
    expect(decimatedH).toBeLessThan(allH)
  })

  it('keeps a name at exactly its reserved width of room, drops one below it', () => {
    const atThreshold = decimate(
      labeledFeatureData([
        { featureId: 'probe', startBp: 100, endBp: 110, height: 20 },
        { featureId: 'next', startBp: 146, endBp: 156, height: 20 }, // room 46
      ]),
    ).floatingLabelsData
    expect(keptName(atThreshold, 'probe')).toBe(true)

    const belowThreshold = decimate(
      labeledFeatureData([
        { featureId: 'probe', startBp: 100, endBp: 110, height: 20 },
        { featureId: 'next', startBp: 145, endBp: 155, height: 20 }, // room 45
      ]),
    ).floatingLabelsData
    expect(keptName(belowThreshold, 'probe')).toBe(false)
  })

  it('decimation is monotone in overhang room', () => {
    const keptAt = (gap: number) =>
      keptName(
        decimate(
          labeledFeatureData([
            { featureId: 'probe', startBp: 100, endBp: 110, height: 20 },
            {
              featureId: 'next',
              startBp: 100 + gap,
              endBp: 110 + gap,
              height: 20,
            },
          ]),
        ).floatingLabelsData,
        'probe',
      )
    const kept = [10, 30, 45, 46, 60, 100].map(keptAt)
    expect(kept).toStrictEqual([...kept].sort((a, b) => Number(a) - Number(b)))
    expect(kept.at(-1)).toBe(true)
    expect(kept[0]).toBe(false)
  })

  it('keeps fewer names as labelRoomFactor rises', () => {
    const decimateAt = (factor: number, gap: number) =>
      keptName(
        computeLaidOutData(
          new Map([
            [
              0,
              labeledFeatureData([
                { featureId: 'probe', startBp: 100, endBp: 110, height: 20 },
                {
                  featureId: 'next',
                  startBp: 100 + gap,
                  endBp: 110 + gap,
                  height: 20,
                },
              ]),
            ],
          ]),
          {
            bpPerPx: 1,
            showLabels: true,
            showDescriptions: false,
            compactness: 'normal',
            collapsed: false,
            pinnedFeatureIds: new Set<string>(),
            labelDecimation: 'fitWidth',
            labelRoomFactor: factor,
          },
        ).get(0)!.floatingLabelsData,
        'probe',
      )
    expect(decimateAt(1, 46)).toBe(true)
    expect(decimateAt(2, 46)).toBe(false)
    expect(decimateAt(2, 100)).toBe(true)
    expect(decimateAt(4, 100)).toBe(false)
    expect(decimateAt(1, 30)).toBe(false)
    expect(decimateAt(0.5, 30)).toBe(true)
    expect(decimateAt(0.25, 30)).toBe(true)
  })

  it('keeps a pinned name at any labelRoomFactor', () => {
    const labels = computeLaidOutData(new Map([[0, mixed()]]), {
      bpPerPx: 1,
      showLabels: true,
      showDescriptions: false,
      compactness: 'normal',
      collapsed: false,
      pinnedFeatureIds: new Set(['crowded']),
      labelDecimation: 'fitWidth',
      labelRoomFactor: 4,
    }).get(0)!.floatingLabelsData
    expect(keptName(labels, 'crowded')).toBe(true)
  })

  it('measures overhang room leftward in a reversed region', () => {
    const out = computeLaidOutData(
      new Map([
        [
          0,
          {
            ...labeledFeatureData([
              { featureId: 'edge', startBp: 100, endBp: 110, height: 20 },
              { featureId: 'blockerL', startBp: 60, endBp: 105, height: 20 }, // ends 5 left of edge
            ]),
            reversed: true,
          },
        ],
      ]),
      {
        bpPerPx: 1,
        showLabels: true,
        showDescriptions: false,
        compactness: 'normal',
        collapsed: false,
        pinnedFeatureIds: new Set<string>(),
        labelDecimation: 'fitWidth',
      },
    ).get(0)!.floatingLabelsData
    expect(keptName(out, 'edge')).toBe(false) // crowded 5px on its left
    expect(keptName(out, 'blockerL')).toBe(true) // leftmost end, open to the left
  })

  it('a pile sharing one start thins to its leader under decimation, a lone feature keeps its own', () => {
    const pile = Array.from({ length: 20 }, (_, i) => ({
      featureId: `pile${i}`,
      startBp: 1000,
      endBp: 1001,
      height: 20,
    }))
    const data = new Map([
      [
        0,
        labeledFeatureData([
          ...pile,
          { featureId: 'lone', startBp: 5000, endBp: 5001, height: 20 },
        ]),
      ],
    ])
    const inputs = {
      bpPerPx: 1,
      showLabels: true,
      showDescriptions: false,
      compactness: 'normal' as const,
      collapsed: false,
      pinnedFeatureIds: new Set<string>(),
      labelDecimation: 'fitWidth' as const,
    }
    const heightAt = createContentHeightProbe(data, inputs)
    expect(heightAt(8)).toBeLessThan(heightAt(0))

    const labels = computeLaidOutData(data, {
      ...inputs,
      labelRoomFactor: 8,
    }).get(0)!.floatingLabelsData
    expect(keptName(labels, 'pile0')).toBe(true)
    expect(keptName(labels, 'pile1')).toBe(false)
    expect(keptName(labels, 'pile19')).toBe(false)
    expect(keptName(labels, 'lone')).toBe(true)
  })

  it('a pile sharing one end thins to its longest member in a reversed region', () => {
    const labels = computeLaidOutData(
      new Map([
        [
          0,
          {
            ...labeledFeatureData([
              { featureId: 'a', startBp: 900, endBp: 1000, height: 20 },
              { featureId: 'b', startBp: 950, endBp: 1000, height: 20 },
              { featureId: 'lone', startBp: 100, endBp: 110, height: 20 },
            ]),
            reversed: true,
          },
        ],
      ]),
      {
        bpPerPx: 1,
        showLabels: true,
        showDescriptions: false,
        compactness: 'normal',
        collapsed: false,
        pinnedFeatureIds: new Set<string>(),
        labelDecimation: 'fitWidth',
      },
    ).get(0)!.floatingLabelsData
    expect(keptName(labels, 'a')).toBe(true)
    expect(keptName(labels, 'b')).toBe(false)
    expect(keptName(labels, 'lone')).toBe(true)
  })
})

test('layout is pure: raw data is not mutated', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 500, height: 20 },
      { featureId: 'f2', startBp: 200, endBp: 600, height: 20 },
    ],
  })
  const raw = new Map([[0, data]])

  const out = layout(raw, 1)

  expect(out).not.toBe(raw)
  expect(out.get(0)).not.toBe(data)
  expect(data.flatbushItems[0]!.topPx).toBe(0)
  expect(data.flatbushItems[1]!.topPx).toBe(0)
  expect(data.rectYs[0]).toBe(0)
  expect(data.rectYs[1]).toBe(0)
})

test('overlapping features on same chromosome get different rows', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 500, height: 20 },
      { featureId: 'f2', startBp: 200, endBp: 600, height: 20 },
    ],
  })
  const out = layout(new Map([[0, data]]), 1)

  const r = out.get(0)!
  expect(r.flatbushItems[0]!.topPx).toBe(0)
  expect(r.flatbushItems[1]!.topPx).toBeGreaterThan(0)
})

test('collapsed mode stacks overlapping features onto a single row', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 500, height: 20 },
      { featureId: 'f2', startBp: 200, endBp: 600, height: 20 },
    ],
  })
  const out = layout(
    new Map([[0, data]]),
    1,
    false,
    false,
    false,
    'normal',
    true,
  )

  const r = out.get(0)!
  expect(r.flatbushItems[0]!.topPx).toBe(0)
  expect(r.flatbushItems[1]!.topPx).toBe(0)
})

test('collapsed at a compact size draws one shorter row than collapsed at normal', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 500, height: 20 },
      { featureId: 'f2', startBp: 200, endBp: 600, height: 20 },
    ],
  })
  const at = (compactness: Compactness) =>
    layout(new Map([[0, data]]), 1, false, false, false, compactness, true)
  const normal = at('normal')
  const compact = at('compact')
  expect(new Set(compact.get(0)!.flatbushItems.map(i => i.topPx))).toEqual(
    new Set([0]),
  )
  expect(maxBottom(compact)).toBeLessThan(maxBottom(normal))
})

const collapsedModeLayout = (data: LayoutRegionData, bpPerPx: number) =>
  layout(
    new Map([[0, data]]),
    bpPerPx,
    false,
    false,
    false,
    'normal',
    true,
  ).get(0)!

test('collapsed mode fades sub-pixel marks piled on one pixel', () => {
  const data = makeFeatureData({
    features: Array.from({ length: 5 }, (_, i) => ({
      featureId: `snp${i}`,
      startBp: 100 + i,
      endBp: 101 + i,
      height: 10,
      densityFade: true,
    })),
  })
  const r = collapsedModeLayout(data, 26)
  expect(r.flatbushItems.every(it => it.topPx === 0)).toBe(true)
  expect([...r.rectDensityFade].every(v => v === 1)).toBe(true)
})

test('collapsed mode leaves marks with room around them opaque', () => {
  const data = makeFeatureData({
    features: Array.from({ length: 5 }, (_, i) => ({
      featureId: `snp${i}`,
      startBp: 100 + i * 100,
      endBp: 101 + i * 100,
      height: 10,
      densityFade: true,
    })),
  })
  expect(
    [...collapsedModeLayout(data, 1).rectDensityFade].every(v => v === 0),
  ).toBe(true)
})

test('collapsed mode leaves abutting repeat-style elements opaque', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'rep0', startBp: 1000, endBp: 1200, height: 10 },
      { featureId: 'rep1', startBp: 1200, endBp: 1400, height: 10 },
      { featureId: 'rep2', startBp: 1600, endBp: 1800, height: 10 },
    ].map(f => ({ ...f, densityFade: true })),
  })
  const r = collapsedModeLayout(data, 150)
  expect(r.flatbushItems.every(it => it.topPx === 0)).toBe(true)
  expect([...r.rectDensityFade].every(v => v === 0)).toBe(true)
})

test('collapsed mode fades the same elements once a third lands on them', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'rep0', startBp: 1000, endBp: 1200, height: 10 },
      { featureId: 'rep1', startBp: 1100, endBp: 1300, height: 10 },
      { featureId: 'rep2', startBp: 1200, endBp: 1400, height: 10 },
    ].map(f => ({ ...f, densityFade: true })),
  })
  const r = collapsedModeLayout(data, 150)
  expect([...r.rectDensityFade].every(v => v === 1)).toBe(true)
})

test('collapsed mode leaves three overlapping wide boxes opaque', () => {
  const data = makeFeatureData({
    features: [0, 1, 2].map(i => ({
      featureId: `wide${i}`,
      startBp: 100 + i * 10,
      endBp: 400 + i * 10,
      height: 10,
      densityFade: true,
    })),
  })
  const r = collapsedModeLayout(data, 1)
  expect(r.flatbushItems.every(it => it.topPx === 0)).toBe(true)
  expect([...r.rectDensityFade].every(v => v === 0)).toBe(true)
})

test('collapsed mode does not fade a wide feature it overlaps another with', () => {
  const data = makeFeatureData({
    features: [
      {
        featureId: 'geneA',
        startBp: 100,
        endBp: 500,
        height: 20,
        densityFade: true,
      },
      {
        featureId: 'geneB',
        startBp: 200,
        endBp: 600,
        height: 20,
        densityFade: true,
      },
    ],
  })
  const r = collapsedModeLayout(data, 1)
  expect(r.flatbushItems.every(it => it.topPx === 0)).toBe(true)
  expect([...r.rectDensityFade].every(v => v === 0)).toBe(true)
})

test('different chromosomes get independent layouts', () => {
  const a = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 500, height: 20 },
      { featureId: 'f2', startBp: 200, endBp: 600, height: 20 },
    ],
  })
  const b = makeFeatureData({
    features: [
      { featureId: 'f3', startBp: 100, endBp: 500, height: 20 },
      { featureId: 'f4', startBp: 200, endBp: 600, height: 20 },
    ],
    regionKey: 'v:ctgB',
  })
  const out = layout(
    new Map([
      [0, a],
      [1, b],
    ]),
    1,
  )

  expect(out.get(0)!.flatbushItems[0]!.topPx).toBe(0)
  expect(out.get(1)!.flatbushItems[0]!.topPx).toBe(0)
})

test('same-chromosome discontiguous regions share spanning feature Y', () => {
  const r1 = makeFeatureData({
    features: [
      { featureId: 'spanning', startBp: 50, endBp: 250, height: 20 },
      { featureId: 'local1', startBp: 10, endBp: 90, height: 20 },
    ],
  })
  const r2 = makeFeatureData({
    features: [
      { featureId: 'spanning', startBp: 50, endBp: 250, height: 20 },
      { featureId: 'local2', startBp: 210, endBp: 290, height: 20 },
    ],
  })
  const out = layout(
    new Map([
      [0, r1],
      [1, r2],
    ]),
    1,
  )

  const s1 = out.get(0)!.flatbushItems.find(f => f.featureId === 'spanning')!
  const s2 = out.get(1)!.flatbushItems.find(f => f.featureId === 'spanning')!
  expect(s1.topPx).toBe(s2.topPx)
})

// Collapsed introns: ctgA:0-100 and ctgA:1000-1100 draw side by side.
describe('features meeting at a seam between regions of one ref', () => {
  const rowsOf = (left: [number, number], right: [number, number]) => {
    const out = layout(
      new Map([
        [
          0,
          makeFeatureData({
            features: [
              {
                featureId: 'left',
                startBp: left[0],
                endBp: left[1],
                height: 20,
              },
            ],
            bounds: [0, 100],
          }),
        ],
        [
          1,
          makeFeatureData({
            features: [
              {
                featureId: 'right',
                startBp: right[0],
                endBp: right[1],
                height: 20,
              },
            ],
            bounds: [1000, 1100],
            drawnFromBp: 100,
          }),
        ],
      ]),
      1,
    )
    return [
      out.get(0)!.flatbushItems[0]!.topPx,
      out.get(1)!.flatbushItems[0]!.topPx,
    ]
  }

  it('stack when they touch on screen, however far apart in bp', () => {
    const [left, right] = rowsOf([20, 100], [1000, 1080])
    expect(left).not.toBe(right)
  })

  it('stack when one runs on into the hidden intron', () => {
    const [left, right] = rowsOf([20, 600], [1000, 1080])
    expect(left).not.toBe(right)
  })

  it('share a row when the screen leaves room between them', () => {
    const [left, right] = rowsOf([20, 60], [1040, 1080])
    expect(left).toBe(right)
  })
})

// ctgA:0-100 then ctgA:1000-1500: whatever is reserved from a feature or label
// in the second region has to be measured from where it draws, past the seam.
describe('labels and trims across a seam between regions of one ref', () => {
  const pad = makeFeatureData({
    features: [{ featureId: 'pad', startBp: 10, endBp: 20, height: 10 }],
    bounds: [0, 100],
  })
  const topOf = (data: FeatureDataResult, id: string) =>
    data.flatbushItems.find(item => item.featureId === id)!.topPx

  it('spans a label from the seam when its feature starts in the hidden stretch', () => {
    const out = layout(
      new Map([
        [
          0,
          {
            ...labeledFeatureData([
              { featureId: 'span', startBp: 50, endBp: 1050, height: 10 },
            ]),
            regionStart: 0,
            regionEnd: 100,
          },
        ],
        [
          1,
          {
            ...labeledFeatureData([
              { featureId: 'span', startBp: 50, endBp: 1050, height: 10 },
              { featureId: 'late', startBp: 950, endBp: 1080, height: 10 },
            ]),
            regionStart: 1000,
            regionEnd: 1500,
            drawnFromBp: 100,
          },
        ],
      ]),
      1,
    )
    const labels = out.get(1)!.floatingLabelsData
    expect(labels.get('late')).toMatchObject({ minX: 1000, maxX: 1080 })
    // Each region's copy spans the feature as drawn, in that region's frame:
    // 50bp before the seam and 50bp after it.
    expect(labels.get('span')).toMatchObject({ minX: 950, maxX: 1050 })
    expect(out.get(0)!.floatingLabelsData.get('span')).toMatchObject({
      minX: 50,
      maxX: 150,
    })
  })

  // `sliver` shows 3bp of 43 past the seam; `snp` is whole and 2bp wide.
  const sliverRegions = () => {
    const second = labeledFeatureData([
      { featureId: 'sliver', startBp: 960, endBp: 1003, height: 10 },
      { featureId: 'snp', startBp: 1100, endBp: 1102, height: 10 },
    ])
    const sliverLabel = second.floatingLabelsData.get('sliver')!
    sliverLabel.descriptionLabel = {
      text: 'a repeat',
      textWidth: 40,
    }
    return new Map([
      [0, pad],
      [1, { ...second, regionStart: 1000, regionEnd: 1500, drawnFromBp: 100 }],
    ])
  }
  const labelsAt = (bpPerPx: number, pinned: string[] = []) =>
    computeLaidOutData(sliverRegions(), {
      bpPerPx,
      showLabels: true,
      showDescriptions: true,
      compactness: 'normal',
      collapsed: false,
      pinnedFeatureIds: new Set(pinned),
    }).get(1)!.floatingLabelsData

  it('names no sliver a seam cuts, and names a whole feature however small', () => {
    const labels = labelsAt(1)
    expect(labels.get('sliver')!.nameLabel).toBeUndefined()
    expect(labels.get('sliver')!.descriptionLabel).toBeUndefined()
    expect(labels.get('snp')!.nameLabel).toBeDefined()
  })

  it('cuts the stretch beside a region with nothing in it', () => {
    const empty = makeFeatureData({ features: [], bounds: [0, 100] })
    const second = {
      ...labeledFeatureData([
        { featureId: 'late', startBp: 950, endBp: 1080, height: 10 },
      ]),
      regionStart: 1000,
      regionEnd: 1500,
      drawnFromBp: 100,
    }
    const out = layout(
      new Map([
        [0, empty],
        [1, second],
      ]),
      1,
    )
    expect(out.get(1)!.floatingLabelsData.get('late')).toMatchObject({
      minX: 1000,
    })
  })

  // `blk` pushes `tail`, which runs into the hidden stretch and so ends on the
  // seam, down a row.
  const acrossSeam = (startBp: number) => {
    const out = layout(
      new Map([
        [
          0,
          makeFeatureData({
            features: [
              { featureId: 'blk', startBp: 40, endBp: 90, height: 10 },
              { featureId: 'tail', startBp: 50, endBp: 600, height: 10 },
            ],
            bounds: [0, 100],
          }),
        ],
        [
          1,
          {
            ...labeledFeatureData([
              { featureId: 'head', startBp, endBp: 1300, height: 10 },
            ]),
            regionStart: 1000,
            regionEnd: 1500,
            drawnFromBp: 100,
          },
        ],
      ]),
      1,
    )
    return {
      blk: topOf(out.get(0)!, 'blk'),
      tail: topOf(out.get(0)!, 'tail'),
      head: topOf(out.get(1)!, 'head'),
    }
  }

  it('hangs a name starting just past a seam beside what ends there', () => {
    const { blk, tail, head } = acrossSeam(1002)
    expect(head).toBe(blk)
    expect(tail).toBeGreaterThan(blk)
  })

  it.each([950, 1000])(
    'stacks a named gene starting at %i, drawn from the seam, below what ends there',
    startBp => {
      const { tail, head } = acrossSeam(startBp)
      expect(head).toBeGreaterThan(tail)
    },
  )

  it('names the sliver again once zooming in draws enough of it', () => {
    const labels = labelsAt(0.5)
    expect(labels.get('sliver')!.nameLabel).toBeDefined()
    expect(labels.get('sliver')!.descriptionLabel).toBeDefined()
  })

  it('names a pinned sliver', () => {
    expect(labelsAt(1, ['sliver']).get('sliver')!.nameLabel).toBeDefined()
  })

  it("reserves a part's label from where the part draws", () => {
    const base = makeFeatureData({
      features: [
        { featureId: 'gene', startBp: 1010, endBp: 1090, height: 10 },
        { featureId: 'far', startBp: 1200, endBp: 1300, height: 10 },
      ],
      bounds: [1000, 1500],
      drawnFromBp: 100,
    })
    const second = {
      ...base,
      floatingLabelsData: labelsMap({
        'gene-late': {
          featureId: 'gene-late',
          minX: 1060,
          maxX: 1090,
          topY: 0,
          featureHeight: 10,
          parentFeatureId: 'gene',
          subfeatureLabel: {
            text: 'gene-late',
            textWidth: 20,
            isOverlay: false,
          },
        },
      }),
    }
    const out = layout(
      new Map([
        [0, pad],
        [1, second],
      ]),
      1,
    ).get(1)!
    expect(topOf(out, 'gene')).toBe(topOf(out, 'far'))
  })

  it('packs a trimmed gene by the isoforms it keeps, where they draw', () => {
    const second: LayoutRegionData = {
      regionKey: 'v:ctgA',
      ...WHOLE_REF,
      regionStart: 1000,
      regionEnd: 2000,
      drawnFromBp: 100,
      ...packStackedGenes([
        {
          featureId: 'gene',
          startBp: 1010,
          endBp: 1100,
          isoforms: 2,
          spans: [
            [1010, 1050],
            [1010, 1100],
          ],
        },
        { featureId: 'far', startBp: 1910, endBp: 1950, isoforms: 1 },
      ]),
    }
    const out = computeLaidOutData(
      new Map([
        [0, pad],
        [1, second],
      ]),
      {
        bpPerPx: 1,
        showLabels: false,
        showDescriptions: false,
        compactness: 'normal',
        collapsed: false,
        pinnedFeatureIds: new Set<string>(),
        maxIsoformsPerGene: 1,
      },
    ).get(1)!
    expect(topOf(out, 'gene')).toBe(topOf(out, 'far'))
  })
})

test('the two pieces of a feature cut at a circular origin share a row', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'nearOrigin', startBp: 0, endBp: 600, height: 20 },
      { featureId: 'dloop', startBp: 16024, endBp: 16569, height: 20 },
      { featureId: 'dloop-origin', startBp: 0, endBp: 576, height: 20 },
    ],
  })
  const r = layout(new Map([[0, data]]), 1).get(0)!
  const top = (id: string) =>
    r.flatbushItems.find(f => f.featureId === id)!.topPx

  expect(top('dloop-origin')).toBeGreaterThan(0)
  expect(top('dloop')).toBe(top('dloop-origin'))
})

test('non-overlapping features on same chromosome share the first row', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 200, height: 20 },
      { featureId: 'f2', startBp: 300, endBp: 400, height: 20 },
    ],
  })
  const out = layout(new Map([[0, data]]), 1)
  const r = out.get(0)!
  expect(r.flatbushItems[0]!.topPx).toBe(0)
  expect(r.flatbushItems[1]!.topPx).toBe(0)
})

test('a wide feature offscreen leaves the visible row free', () => {
  const data = makeFeatureData({
    features: [
      {
        featureId: 'offscreen',
        startBp: 153_748_132,
        endBp: 154_894_285,
        height: 150,
      },
      {
        featureId: 'onscreen',
        startBp: 155_288_595,
        endBp: 155_298_980,
        height: 30,
      },
    ],
  })
  const out = layout(new Map([[0, data]]), 13.6)
  const top = (id: string) =>
    out.get(0)!.flatbushItems.find(it => it.featureId === id)!.topPx

  expect(top('offscreen')).toBe(0)
  expect(top('onscreen')).toBe(0)
})

test('same inputs produce identical output (deterministic)', () => {
  const mk = () =>
    makeFeatureData({
      features: [
        { featureId: 'f1', startBp: 100, endBp: 500, height: 20 },
        { featureId: 'f2', startBp: 200, endBp: 600, height: 25 },
      ],
    })
  const a = layout(new Map([[0, mk()]]), 1)
  const b = layout(new Map([[0, mk()]]), 1)

  for (let i = 0; i < 2; i++) {
    expect(a.get(0)!.flatbushItems[i]!.topPx).toBe(
      b.get(0)!.flatbushItems[i]!.topPx,
    )
  }
})

test('rectYs are offset by the layout top for each feature', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 500, height: 20 },
      { featureId: 'f2', startBp: 200, endBp: 600, height: 20 },
    ],
  })
  const out = layout(new Map([[0, data]]), 1)
  const r = out.get(0)!
  for (let i = 0; i < r.rectYs.length; i++) {
    expect(r.rectYs[i]).toBe(r.flatbushItems[r.rectFeatureIndices[i]!]!.topPx)
  }
})

test('bpPerPx changes label-driven packing', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 200, height: 20 },
      { featureId: 'f2', startBp: 300, endBp: 400, height: 20 },
    ],
  })
  data.floatingLabelsData = labelsMap({
    f1: {
      featureId: 'f1',
      minX: 100,
      maxX: 200,
      topY: 0,
      featureHeight: 20,
      nameLabel: { text: 'L1', textWidth: 300 },
    },
    f2: {
      featureId: 'f2',
      minX: 300,
      maxX: 400,
      topY: 0,
      featureHeight: 20,
      nameLabel: { text: 'L2', textWidth: 300 },
    },
  })
  const zoomedOut = layout(new Map([[0, data]]), 1)
  const zo = zoomedOut.get(0)!
  expect(zo.flatbushItems[0]!.topPx).not.toBe(zo.flatbushItems[1]!.topPx)

  const zoomedIn = layout(new Map([[0, data]]), 0.1)
  const zi = zoomedIn.get(0)!
  expect(zi.flatbushItems[0]!.topPx).toBe(0)
  expect(zi.flatbushItems[1]!.topPx).toBe(0)
})

test('subfeatures and floating labels inherit their parent feature offset', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'gene1', startBp: 100, endBp: 500, height: 30 },
      { featureId: 'gene2', startBp: 200, endBp: 600, height: 30 },
    ],
  })
  data.subfeatureInfos = [
    {
      kind: 'subfeature',
      featureId: 'exon2',
      parentFeatureId: 'gene2',
      type: 'exon',
      startBp: 300,
      endBp: 350,
      topPx: 5,
      bottomPx: 15,
    },
  ]
  data.floatingLabelsData = labelsMap({
    gene2: {
      featureId: 'gene2',
      minX: 200,
      maxX: 600,
      topY: 0,
      featureHeight: 30,
      nameLabel: {
        text: 'Gene 2',
        textWidth: 50,
      },
    },
  })

  const out = layout(new Map([[0, data]]), 1)
  const r = out.get(0)!
  const gene2Top = r.flatbushItems[1]!.topPx
  expect(gene2Top).toBeGreaterThan(0)
  expect(r.subfeatureInfos[0]!.topPx).toBe(5 + gene2Top)
  expect(r.subfeatureInfos[0]!.bottomPx).toBe(15 + gene2Top)
  expect(r.floatingLabelsData.get('gene2')!.topY).toBe(gene2Top)
})

test('lines and arrows are offset by parent feature top', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 500, height: 20 },
      { featureId: 'f2', startBp: 200, endBp: 600, height: 20 },
    ],
  })
  data.linePositions = new Uint32Array([200, 400])
  data.lineYs = new Float32Array([10])
  data.lineColors = new Uint32Array([0xff000000])
  data.lineHeights = new Float32Array([10])
  data.lineDirections = new Int8Array([1])
  data.lineFeatureIndices = new Uint32Array([1])
  data.arrowXs = new Uint32Array([600])
  data.arrowYs = new Float32Array([10])
  data.arrowHeights = new Float32Array([20])
  data.arrowDirections = new Int8Array([1])
  data.arrowColors = new Uint32Array([0xff000000])
  data.arrowFeatureIndices = new Uint32Array([1])

  const out = layout(new Map([[0, data]]), 1)
  const r = out.get(0)!
  const f2Top = r.flatbushItems[1]!.topPx
  expect(f2Top).toBeGreaterThan(0)
  expect(r.lineYs[0]).toBe(10 + f2Top)
  expect(r.arrowYs[0]).toBe(10 + f2Top)
})

test('showLabels adds label height to the feature row', () => {
  const mk = () => {
    const data = makeFeatureData({
      features: [
        { featureId: 'f1', startBp: 100, endBp: 500, height: 10 },
        { featureId: 'f2', startBp: 200, endBp: 600, height: 10 },
      ],
    })
    data.floatingLabelsData = labelsMap({
      f1: {
        featureId: 'f1',
        minX: 100,
        maxX: 500,
        topY: 0,
        featureHeight: 10,
        nameLabel: {
          text: 'Gene 1',
          textWidth: 50,
        },
        descriptionLabel: {
          text: 'A description',
          textWidth: 80,
        },
      },
    })
    return data
  }

  const featureHeight = 10
  const withLabels = layout(new Map([[0, mk()]]), 1, true, true)
  expect(withLabels.get(0)!.flatbushItems[0]!.bottomPx).toBe(
    featureHeight + ROW_PADDING.normal + LABEL_FONT_SIZE * 2,
  )

  const withoutLabels = layout(new Map([[0, mk()]]), 1, false, false)
  expect(withoutLabels.get(0)!.flatbushItems[0]!.bottomPx).toBe(
    featureHeight + ROW_PADDING.normal,
  )

  const descOnly = layout(new Map([[0, mk()]]), 1, false, true)
  expect(descOnly.get(0)!.flatbushItems[0]!.bottomPx).toBe(
    featureHeight + ROW_PADDING.normal + LABEL_FONT_SIZE,
  )
})

test("forward feature's right arrow overhang pushes a feature in its gap to another row", () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 200, height: 20, strand: 1 },
      { featureId: 'f2', startBp: 204, endBp: 300, height: 20, strand: 1 },
    ],
  })
  const out = layout(new Map([[0, data]]), 1)
  expect(out.get(0)!.flatbushItems[1]!.topPx).toBeGreaterThan(0)
})

test('arrow padding is directional: forward features just past the arrow share a row', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 200, height: 20, strand: 1 },
      { featureId: 'f2', startBp: 220, endBp: 300, height: 20, strand: 1 },
    ],
  })
  const out = layout(new Map([[0, data]]), 1)
  expect(out.get(0)!.flatbushItems[0]!.topPx).toBe(0)
  expect(out.get(0)!.flatbushItems[1]!.topPx).toBe(0)
})

test.each([
  ['forward', false],
  ['flipped', true],
])(
  'a %s region reserves each arrow past its own 3′ end',
  (_label, reversed) => {
    const tops = (a: 1 | -1, b: 1 | -1) =>
      layout(
        new Map([
          [
            0,
            makeFeatureData({
              features: [
                {
                  featureId: 'f1',
                  startBp: 100,
                  endBp: 200,
                  height: 20,
                  strand: a,
                },
                {
                  featureId: 'f2',
                  startBp: 204,
                  endBp: 300,
                  height: 20,
                  strand: b,
                },
              ],
            }),
          ],
        ]),
        1,
        true,
        true,
        reversed,
      )
        .get(0)!
        .flatbushItems.map(f => f.topPx)

    expect(tops(1, -1)[1]).toBeGreaterThan(0)
    expect(tops(-1, 1)).toEqual([0, 0])
  },
)

test('a feature too narrow to draw its arrow reserves no room for one', () => {
  const tops = (widthBp: number) =>
    layout(
      new Map([
        [
          0,
          makeFeatureData({
            features: [
              {
                featureId: 'f1',
                startBp: 100,
                endBp: 100 + widthBp,
                height: 20,
                strand: 1,
              },
              {
                featureId: 'f2',
                startBp: 103 + widthBp,
                endBp: 103 + 2 * widthBp,
                height: 20,
                strand: 1,
              },
            ],
          }),
        ],
      ]),
      1,
    )
      .get(0)!
      .flatbushItems.map(f => f.topPx)

  expect(tops(20)[1]).toBeGreaterThan(0)
  expect(tops(10)).toEqual([0, 0])
})

test('a gene reserves arrow room down to one arrow length, a repeat does not', () => {
  const tops = (widthBp: number, gene: boolean) =>
    layout(
      new Map([
        [
          0,
          makeFeatureData({
            features: [
              {
                featureId: 'f1',
                startBp: 100,
                endBp: 100 + widthBp,
                height: 20,
                strand: 1,
                gene,
              },
              {
                featureId: 'f2',
                startBp: 103 + widthBp,
                endBp: 103 + 2 * widthBp,
                height: 20,
                strand: 1,
                gene,
              },
            ],
          }),
        ],
      ]),
      1,
    )
      .get(0)!
      .flatbushItems.map(f => f.topPx)

  expect(tops(10, true)[1]).toBeGreaterThan(0)
  expect(tops(10, false)).toEqual([0, 0])
  expect(tops(6, true)).toEqual([0, 0])
})

test('unstranded features without arrow padding can share a row when close', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 200, height: 20 },
      { featureId: 'f2', startBp: 220, endBp: 300, height: 20 },
    ],
  })
  const out = layout(new Map([[0, data]]), 1)
  const r = out.get(0)!
  expect(r.flatbushItems[0]!.topPx).toBe(0)
  expect(r.flatbushItems[1]!.topPx).toBe(0)
})

test('reversed region reserves label overhang on the lower-bp side', () => {
  const mk = () => {
    const data = makeFeatureData({
      features: [
        { featureId: 'fLeft', startBp: 50, endBp: 100, height: 10 },
        { featureId: 'fLabel', startBp: 200, endBp: 250, height: 10 },
      ],
    })
    data.floatingLabelsData = labelsMap({
      fLabel: {
        featureId: 'fLabel',
        minX: 200,
        maxX: 250,
        topY: 0,
        featureHeight: 10,
        nameLabel: { text: 'L', textWidth: 300 },
      },
    })
    return data
  }

  const fwd = layout(new Map([[0, mk()]]), 1, true, true)
  expect(fwd.get(0)!.flatbushItems[0]!.topPx).toBe(0)
  expect(fwd.get(0)!.flatbushItems[1]!.topPx).toBe(0)

  const rev = layout(new Map([[0, mk()]]), 1, true, true, true)
  const rLeft = rev.get(0)!.flatbushItems[0]!
  const rLabel = rev.get(0)!.flatbushItems[1]!
  expect(rLeft.topPx).not.toBe(rLabel.topPx)
})

// The arrow paints past the body's end, which a longer name already covers.
test.each([
  ['forward', false, 1, { startBp: 100, endBp: 130 }, 168],
  ['flipped', true, -1, { startBp: 200, endBp: 230 }, 100],
])(
  'a %s name reaching past its arrow reserves nothing more for it',
  (_label, reversed, strand, span, neighbourStart) => {
    const data = makeFeatureData({
      features: [
        { featureId: 'named', ...span, height: 10, strand },
        {
          featureId: 'neighbour',
          startBp: neighbourStart,
          endBp: neighbourStart + 62,
          height: 10,
        },
      ],
    })
    data.floatingLabelsData = labelsMap({
      named: {
        featureId: 'named',
        minX: span.startBp,
        maxX: span.endBp,
        topY: 0,
        featureHeight: 10,
        nameLabel: { text: 'named', textWidth: 60 },
      },
    })
    const tops = layout(new Map([[0, data]]), 1, true, false, reversed)
      .get(0)!
      .flatbushItems.map(f => f.topPx)
    expect(tops).toEqual([0, 0])
  },
)

// RBM33 beside AC009403.2 in GENCODE: the neighbour's isoform stack ends a
// pixel before RBM33 starts and reaches down past RBM33's one row, so the name
// under that row sat a pixel from the neighbour's exons.
describe.each([
  ['forward', false, { startBp: 100, endBp: 199 }],
  ['flipped', true, { startBp: 401, endBp: 500 }],
])('in a %s region, a name', (_label, reversed, neighbourSpan) => {
  const laidOut = (neighbourHeight: number) => {
    const data = makeFeatureData({
      features: [
        { featureId: 'neighbour', ...neighbourSpan, height: neighbourHeight },
        { featureId: 'named', startBp: 200, endBp: 400, height: 10 },
      ],
    })
    data.floatingLabelsData = labelsMap({
      named: {
        featureId: 'named',
        minX: 200,
        maxX: 400,
        topY: 0,
        featureHeight: 10,
        nameLabel: { text: 'RBM33', textWidth: 40 },
      },
    })
    const [neighbour, named] = layout(
      new Map([[0, data]]),
      1,
      true,
      false,
      reversed,
    ).get(0)!.flatbushItems
    return { neighbour: neighbour!, named: named! }
  }

  it('sits in no row the neighbour beside it draws in', () => {
    const { neighbour, named } = laidOut(40)
    const nameTop = named.topPx + 10
    const nameBottom = nameTop + LABEL_FONT_SIZE
    const neighbourBottom = neighbour.topPx + 40
    expect(nameBottom <= neighbour.topPx || nameTop >= neighbourBottom).toBe(
      true,
    )
  })

  it('keeps its whole box clear of a neighbour no taller', () => {
    const { neighbour, named } = laidOut(10)
    const [upper, lower] = [neighbour, named].sort((a, b) => a.topPx - b.topPx)
    expect(upper!.topPx).toBe(0)
    expect(lower!.topPx).toBeGreaterThanOrEqual(upper!.bottomPx)
  })
})

describe('gene names claim the height first', () => {
  // EDEN's shape in volvox's gene track at ctgA:1050-9000: a gene sharing its
  // start with two EST alignments, and a remark with the room after them.
  const volvoxEden = () =>
    new Map([
      [
        0,
        labeledFeatureData([
          {
            featureId: 'EDEN',
            startBp: 1050,
            endBp: 9000,
            height: 20,
            gene: true,
          },
          { featureId: 'est1', startBp: 1050, endBp: 3202, height: 20 },
          { featureId: 'est2', startBp: 1050, endBp: 7300, height: 20 },
          { featureId: 'f06', startBp: 3014, endBp: 6130, height: 20 },
        ]),
      ],
    ])
  const inputs = {
    bpPerPx: 6.6,
    showLabels: true,
    showDescriptions: false,
    compactness: 'normal' as const,
    collapsed: false,
    pinnedFeatureIds: new Set<string>(),
    labelDecimation: 'fitWidth' as const,
  }
  const keptNames = (
    data: Map<number, LayoutRegionData>,
    factors: { labelRoomFactor: number; geneLabelRoomFactor?: number },
  ) =>
    [
      ...computeLaidOutData(data, { ...inputs, ...factors })
        .get(0)!
        .floatingLabelsData.values(),
    ]
      .filter(l => l.nameLabel)
      .map(l => l.featureId)
      .sort()

  it('decimates each tier by its own factor, and the genes by the shared one when they have none', () => {
    const data = volvoxEden()
    expect(keptNames(data, { labelRoomFactor: 8 })).toEqual(['f06'])
    expect(
      keptNames(data, { labelRoomFactor: 8, geneLabelRoomFactor: 0 }),
    ).toEqual(['EDEN', 'f06'])
    expect(
      keptNames(data, { labelRoomFactor: Infinity, geneLabelRoomFactor: 0 }),
    ).toEqual(['EDEN'])
  })

  it('names the longer of two genes sharing a start', () => {
    const data = new Map([
      [
        0,
        labeledFeatureData([
          {
            featureId: 'G1',
            startBp: 1000,
            endBp: 9000,
            height: 20,
            gene: true,
          },
          {
            featureId: 'G2',
            startBp: 1000,
            endBp: 5000,
            height: 20,
            gene: true,
          },
          { featureId: 'rem', startBp: 20000, endBp: 21000, height: 20 },
        ]),
      ],
    ])
    expect(
      keptNames(data, {
        labelRoomFactor: Infinity,
        geneLabelRoomFactor: 1,
      }),
    ).toEqual(['G1'])
  })

  it('leads a pile with its longest named member when the longest has no name', () => {
    const region = labeledFeatureData([
      { featureId: 'region', startBp: 1050, endBp: 9000, height: 20 },
      { featureId: 'est1', startBp: 1050, endBp: 3202, height: 20 },
      { featureId: 'est2', startBp: 1050, endBp: 7300, height: 20 },
      { featureId: 'lone', startBp: 20000, endBp: 21000, height: 20 },
    ])
    region.floatingLabelsData.delete('region')
    expect(keptNames(new Map([[0, region]]), { labelRoomFactor: 1 })).toEqual([
      'est2',
      'lone',
    ])
  })

  it('drops the most isolated other names past the factor cap rather than all of them', () => {
    const data = new Map([
      [
        0,
        labeledFeatureData([
          {
            featureId: 'G',
            startBp: 1000,
            endBp: 9000,
            height: 20,
            gene: true,
          },
          { featureId: 'est', startBp: 1000, endBp: 5000, height: 20 },
          { featureId: 'O1', startBp: 6000, endBp: 8000, height: 20 },
          { featureId: 'O2', startBp: 30000, endBp: 31000, height: 20 },
        ]),
      ],
    ])
    const at10 = { ...inputs, bpPerPx: 10 }
    const heightAt = createContentHeightProbe(data, at10)
    const trackHeight = heightAt(100, 0)
    expect(heightAt(8, 0)).toBeGreaterThan(trackHeight)
    const factors = solveLabelRoomFactors(
      heightAt,
      trackHeight,
      namedLabelTiers(data.values()),
    )!
    expect(factors.labelRoomFactor).toBeLessThan(Infinity)
    const kept = [
      ...computeLaidOutData(data, { ...at10, ...factors })
        .get(0)!
        .floatingLabelsData.values(),
    ]
      .filter(l => l.nameLabel)
      .map(l => l.featureId)
      .sort()
    expect(kept).toEqual(['G', 'O2'])
  })

  it('keeps the gene name where the height holds one name and the gene is crowded', () => {
    const data = volvoxEden()
    const heightAt = createContentHeightProbe(data, inputs)
    const trackHeight = heightAt(Infinity, 0)
    expect(trackHeight).toBeLessThan(heightAt(0))
    const factors = solveLabelRoomFactors(
      heightAt,
      trackHeight,
      namedLabelTiers(data.values()),
    )!
    expect(keptNames(data, factors)).toContain('EDEN')
    expect(
      heightAt(factors.labelRoomFactor, factors.geneLabelRoomFactor),
    ).toBeLessThanOrEqual(trackHeight)
  })

  it('still names a feature whose label costs no height when no gene name fits', () => {
    const data = new Map([
      [
        0,
        labeledFeatureData([
          { featureId: 'p1', startBp: 100, endBp: 400, height: 20 },
          { featureId: 'p2', startBp: 100, endBp: 400, height: 20 },
          {
            featureId: 'gene',
            startBp: 100,
            endBp: 400,
            height: 20,
            gene: true,
          },
          { featureId: 'lone', startBp: 900, endBp: 1200, height: 20 },
        ]),
      ],
    ])
    const at1 = { ...inputs, bpPerPx: 1 }
    const heightAt = createContentHeightProbe(data, at1)
    const bodies = heightAt(Infinity, Infinity)
    expect(heightAt(Infinity, 0)).toBeGreaterThan(bodies)
    expect(heightAt(Infinity, Infinity)).toBe(bodies)
    const factors = solveLabelRoomFactors(
      heightAt,
      bodies,
      namedLabelTiers(data.values()),
    )!
    expect(
      [
        ...computeLaidOutData(data, { ...at1, ...factors })
          .get(0)!
          .floatingLabelsData.values(),
      ]
        .filter(l => l.nameLabel)
        .map(l => l.featureId),
    ).toEqual(['lone'])
  })

  it('keeps a lone gene name that costs no height when a roomier piled gene name costs a row', () => {
    const region = labeledFeatureData([
      { featureId: 'first', startBp: 0, endBp: 50, height: 20 },
      { featureId: 'p1', startBp: 100, endBp: 400, height: 20 },
      { featureId: 'p2', startBp: 100, endBp: 400, height: 20 },
      {
        featureId: 'piled',
        startBp: 100,
        endBp: 400,
        height: 20,
        gene: true,
      },
      { featureId: 'before', startBp: 700, endBp: 880, height: 20 },
      {
        featureId: 'lone',
        startBp: 900,
        endBp: 1000,
        height: 20,
        gene: true,
      },
      { featureId: 'after', startBp: 1020, endBp: 1100, height: 20 },
    ])
    for (const id of ['first', 'p1', 'p2', 'before', 'after']) {
      region.floatingLabelsData.delete(id)
    }
    const data = new Map([[0, region]])
    const at1 = { ...inputs, bpPerPx: 1 }
    const heightAt = createContentHeightProbe(data, at1)
    const bodies = heightAt(Infinity)
    const factors = solveLabelRoomFactors(
      heightAt,
      bodies,
      namedLabelTiers(data.values()),
    )!
    expect(keptNames(data, factors)).toEqual([])

    const packHeight = createPackHeightProbe(data, at1, undefined)
    const fits = (keptNameIds: ReadonlySet<string>) =>
      packHeight({
        bodyScale: undefined,
        maxIsoformsPerGene: undefined,
        descriptionRoomFactor: undefined,
        labelRoomFactor: factors.labelRoomFactor,
        geneLabelRoomFactor: factors.geneLabelRoomFactor,
        keptNameIds,
      }) <= bodies
    expect(fits(new Set(['piled']))).toBe(false)
    const keptNameIds = keepNamesThatFit(['piled', 'lone'], fits)
    expect([...keptNameIds]).toEqual(['lone'])
    const withKept = { ...factors, keptNameIds }
    expect(keptNames(data, withKept)).toEqual(['lone'])
  })

  it('solves names of one tier alone with the one factor every track used before', () => {
    const heightAt = (f: number) => 100 - 10 * f
    const oneTier = solveLabelRoomFactor(heightAt, 50)
    expect(
      solveLabelRoomFactors(heightAt, 50, { gene: true, other: false }),
    ).toEqual({ labelRoomFactor: oneTier })
    expect(
      solveLabelRoomFactors(heightAt, 50, { gene: false, other: true }),
    ).toEqual({ labelRoomFactor: oneTier })
  })

  it('reads the tiers off the names on screen', () => {
    const data = volvoxEden()
    expect(namedLabelTiers(data.values())).toEqual({ gene: true, other: true })
    expect(namedLabelTiers(data.values(), new Set(['EDEN']))).toEqual({
      gene: true,
      other: false,
    })
    expect(namedLabelTiers(data.values(), new Set(['f06']))).toEqual({
      gene: false,
      other: true,
    })
  })
})

describe('subfeature-label overhang is reserved even with no name line', () => {
  function data() {
    const base = makeFeatureData({
      features: [
        { featureId: 'geneA', startBp: 0, endBp: 10, height: 10 },
        { featureId: 'geneB', startBp: 20, endBp: 30, height: 10 },
      ],
    })
    const floatingLabelsData: FloatingLabelsDataMap = labelsMap({
      'geneA-mRNA1': {
        featureId: 'geneA-mRNA1',
        minX: 0,
        maxX: 10,
        topY: 0,
        featureHeight: 10,
        parentFeatureId: 'geneA',
        subfeatureLabel: {
          text: 'geneA-mRNA1',
          textWidth: 100,
          isOverlay: false,
        },
      },
    })
    return { ...base, floatingLabelsData }
  }

  it.each([
    ['names on', true],
    ['names off (fit bodies rung)', false],
  ])('%s', (_name, showLabels) => {
    const out = layout(new Map([[0, data()]]), 1, showLabels, false)
    const [a, b] = out.get(0)!.flatbushItems
    expect(a!.topPx).toBe(0)
    expect(b!.topPx).toBeGreaterThan(0)
  })
})

// The label draws from the part's own start, so a transcript starting late in
// its gene reaches past the gene's end where a reservation from the gene's
// start would not.
describe("a part's label is reserved from the part, not the feature", () => {
  function data() {
    const base = makeFeatureData({
      features: [
        { featureId: 'gene', startBp: 0, endBp: 200, height: 10 },
        { featureId: 'next', startBp: 210, endBp: 300, height: 10 },
      ],
    })
    const floatingLabelsData: FloatingLabelsDataMap = labelsMap({
      'gene-late': {
        featureId: 'gene-late',
        minX: 150,
        maxX: 200,
        topY: 0,
        featureHeight: 10,
        parentFeatureId: 'gene',
        subfeatureLabel: {
          text: 'gene-late',
          textWidth: 100,
          isOverlay: false,
        },
      },
    })
    return { ...base, floatingLabelsData }
  }

  it('past the end in a forward region', () => {
    const [gene, next] = layout(new Map([[0, data()]]), 1).get(0)!.flatbushItems
    expect(gene!.topPx).not.toBe(next!.topPx)
  })

  it('before the start in a flipped one', () => {
    const base = data()
    const flipped = {
      ...base,
      floatingLabelsData: labelsMap({
        'next-early': {
          featureId: 'next-early',
          minX: 210,
          maxX: 240,
          topY: 0,
          featureHeight: 10,
          parentFeatureId: 'next',
          subfeatureLabel: {
            text: 'next-early',
            textWidth: 100,
            isOverlay: false,
          },
        },
      }),
    }
    const [gene, next] = layout(
      new Map([[0, flipped]]),
      1,
      true,
      true,
      true,
    ).get(0)!.flatbushItems
    expect(gene!.topPx).not.toBe(next!.topPx)
  })
})

// A stable empty set: the incremental memo compares the pinned set by
// reference, so a fresh set per call would bust the cache.
const NO_PINNED: ReadonlySet<string> = new Set<string>()

function incInputs(
  bpPerPx = 1,
  pinnedFeatureIds: ReadonlySet<string> = NO_PINNED,
) {
  return {
    bpPerPx,
    showLabels: true,
    showDescriptions: true,
    compactness: 'normal' as const,
    collapsed: false,
    pinnedFeatureIds,
  }
}

test('incremental memo matches the pure layout values', () => {
  const a = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 500, height: 20 },
      { featureId: 'f2', startBp: 200, endBp: 600, height: 20 },
    ],
  })
  const b = makeFeatureData({
    features: [{ featureId: 'f3', startBp: 100, endBp: 500, height: 20 }],
    regionKey: 'v:ctgB',
  })
  const raw = new Map([
    [0, a],
    [1, b],
  ])
  const pure = computeLaidOutData(raw, incInputs())
  const inc = createIncrementalLayout()(raw, incInputs())

  for (const idx of [0, 1]) {
    expect(inc.get(idx)!.flatbushItems.map(f => f.topPx)).toEqual(
      pure.get(idx)!.flatbushItems.map(f => f.topPx),
    )
  }
})

test('incremental memo: a new chromosome leaves existing groups reference-stable', () => {
  const memo = createIncrementalLayout()
  const a = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 500, height: 20 },
      { featureId: 'f2', startBp: 200, endBp: 600, height: 20 },
    ],
  })
  const first = memo(new Map([[0, a]]), incInputs())
  const aOut = first.get(0)

  const b = makeFeatureData({
    features: [{ featureId: 'f3', startBp: 100, endBp: 500, height: 20 }],
    regionKey: 'v:ctgB',
  })
  const second = memo(
    new Map([
      [0, a],
      [1, b],
    ]),
    incInputs(),
  )

  expect(second.get(0)).toBe(aOut)
  expect(second.get(1)).toBeDefined()
})

test('incremental memo: changing a region recomputes its group', () => {
  const memo = createIncrementalLayout()
  const mk = () =>
    makeFeatureData({
      features: [{ featureId: 'f1', startBp: 100, endBp: 500, height: 20 }],
    })
  const first = memo(new Map([[0, mk()]]), incInputs())
  const second = memo(new Map([[0, mk()]]), incInputs())
  expect(second.get(0)).not.toBe(first.get(0))
})

test('incremental memo: bpPerPx change recomputes every group', () => {
  const memo = createIncrementalLayout()
  const a = makeFeatureData({
    features: [{ featureId: 'f1', startBp: 100, endBp: 500, height: 20 }],
  })
  const first = memo(new Map([[0, a]]), incInputs(1))
  const second = memo(new Map([[0, a]]), incInputs(2))
  expect(second.get(0)).not.toBe(first.get(0))
})

// Contigs of 100 bp side by side at 1 bp/px, each holding genes whose 40 px
// names run into the next contig from bp 60 on.
function contigs(...starts: number[][]) {
  return starts.map((bps, n) => ({
    ...labeledFeatureData(
      bps.map((startBp, i) => ({
        featureId: `c${n}-${i}`,
        startBp,
        endBp: startBp + 5,
        height: 10,
      })),
    ),
    regionKey: `v:c${n}`,
    regionStart: 0,
    regionEnd: 100,
    drawnFromBp: n * 100,
    atLeftEnd: true,
    atRightEnd: true,
  }))
}

const rowsOf = (out: ReadonlyMap<number, FeatureDataResult>) =>
  new Map(
    [...out.values()].flatMap(data =>
      data.flatbushItems.map(item => [item.featureId, item.topPx]),
    ),
  )

test('incremental memo: a contig arriving re-uploads only the contigs whose rows it moves', () => {
  const [a, b, c] = contigs([80], [5], [5])
  const memo = createIncrementalLayout({ covered: () => false })
  const first = memo(
    new Map([
      [1, b!],
      [2, c!],
    ]),
    incInputs(),
  )
  expect(first.get(1)!.flatbushItems[0]!.topPx).toBe(0)

  const all = new Map([
    [0, a!],
    [1, b!],
    [2, c!],
  ])
  const second = memo(all, incInputs())
  expect(second.get(1)!.flatbushItems[0]!.topPx).toBeGreaterThan(0)
  expect(second.get(2)).toBe(first.get(2))
  expect(rowsOf(second)).toEqual(rowsOf(computeLaidOutData(all, incInputs())))
})

// A whole genome arrives a contig at a time, and re-uploading what had arrived
// each time once cost it O(N²) uploads.
test.each([
  ['their names hidden', false],
  ['names running into the next', true],
])(
  'a genome of contigs arriving in order, %s, uploads each once',
  (_, showLabels) => {
    const genome = contigs(...Array.from({ length: 24 }, () => [5, 40, 80]))
    const memo = createIncrementalLayout()
    const uploaded = new Set<FeatureDataResult>()
    for (const n of genome.keys()) {
      const out = memo(new Map([...genome.entries()].slice(0, n + 1)), {
        ...incInputs(),
        showLabels,
      })
      for (const data of out.values()) {
        uploaded.add(data)
      }
    }
    expect(uploaded.size).toBe(24)
  },
)

// Feeds `memo` the regions of `genome` in `order`, one more each time.
function arrive(
  memo: ReturnType<typeof createIncrementalLayout>,
  genome: readonly LayoutRegionData[],
  order: readonly number[],
) {
  const arrived = new Map<number, LayoutRegionData>()
  let out = new Map<number, FeatureDataResult>()
  for (const n of order) {
    arrived.set(n, genome[n]!)
    out = memo(new Map(arrived), incInputs())
  }
  return { arrived, out }
}

const everyFifth = Array.from({ length: 12 }, (_, i) => (i * 5) % 12)

test('a genome of contigs draws the same whatever order they arrive in', () => {
  const genome = contigs(...Array.from({ length: 12 }, () => [5, 40, 80]))
  const cold = rowsOf(
    computeLaidOutData(new Map(genome.entries()), incInputs()),
  )
  for (const step of [1, 5, 7, 11]) {
    const memo = createIncrementalLayout({ covered: () => false })
    const order = everyFifth.map((_, i) => (i * step) % 12)
    expect(rowsOf(arrive(memo, genome, order).out)).toEqual(cold)
  }
})

test('a contig a pan brings in moves no gene already placed', () => {
  const [a, b] = contigs([80], [5])
  let covered = false
  const memo = createIncrementalLayout({ covered: () => covered })
  covered = true
  const before = memo(new Map([[1, b!]]), incInputs())
  // the view has moved on to a, which is on its way
  covered = false
  const after = memo(
    new Map([
      [0, a!],
      [1, b!],
    ]),
    incInputs(),
  )
  expect(after.get(1)).toBe(before.get(1))
  expect(after.get(0)!.flatbushItems[0]!.topPx).toBeGreaterThan(0)
})

test('a contig refetched just before a pan brings in its neighbour moves nothing', () => {
  const [a, b] = contigs([80], [5])
  let covered = true
  const memo = createIncrementalLayout({ covered: () => covered })
  memo(new Map([[1, b!]]), incInputs())
  covered = false
  const refetched = { ...b! }
  const before = memo(new Map([[1, refetched]]), incInputs())
  const after = memo(
    new Map([
      [0, a!],
      [1, refetched],
    ]),
    incInputs(),
  )
  expect(after.get(1)).toBe(before.get(1))
  expect(after.get(0)!.flatbushItems[0]!.topPx).toBeGreaterThan(0)
})

test('a view moved to another genome draws it the same whatever order it arrives in', () => {
  const genome = contigs(...Array.from({ length: 12 }, () => [5, 40, 80]))
  let covered = true
  const memo = createIncrementalLayout({ covered: () => covered })
  memo(
    new Map([[0, { ...contigs([5])[0]!, regionKey: 'v:other' }]]),
    incInputs(),
  )
  covered = false
  expect(rowsOf(arrive(memo, genome, everyFifth).out)).toEqual(
    rowsOf(computeLaidOutData(new Map(genome.entries()), incInputs())),
  )
})

test('incremental memo: flipping a region reversed recomputes its group', () => {
  const memo = createIncrementalLayout()
  const a = makeFeatureData({
    features: [{ featureId: 'f1', startBp: 100, endBp: 500, height: 20 }],
  })
  const first = memo(new Map([[0, a]]), incInputs())
  const second = memo(new Map([[0, { ...a, reversed: true }]]), incInputs())
  expect(second.get(0)).not.toBe(first.get(0))
})

test('incremental memo: toggling dropBelowLabelRows recomputes its group', () => {
  const memo = createIncrementalLayout()
  const a = makeFeatureData({
    features: [{ featureId: 'f1', startBp: 100, endBp: 500, height: 20 }],
  })
  const first = memo(new Map([[0, a]]), incInputs())
  const second = memo(new Map([[0, a]]), {
    ...incInputs(),
    dropBelowLabelRows: true,
  })
  expect(second.get(0)).not.toBe(first.get(0))
})

test('incremental memo: a new expandedGeneIds set recomputes its group, the same set reuses it', () => {
  const memo = createIncrementalLayout()
  const a = makeFeatureData({
    features: [{ featureId: 'f1', startBp: 100, endBp: 500, height: 20 }],
  })
  const expandedGeneIds: ReadonlySet<string> = new Set(['f1'])
  const first = memo(new Map([[0, a]]), { ...incInputs(), expandedGeneIds })
  const same = memo(new Map([[0, a]]), { ...incInputs(), expandedGeneIds })
  expect(same.get(0)).toBe(first.get(0))
  const fresh = memo(new Map([[0, a]]), {
    ...incInputs(),
    expandedGeneIds: new Set(['f1']),
  })
  expect(fresh.get(0)).not.toBe(first.get(0))
})

test('incremental memo: changing maxIsoformsPerGene recomputes its group, the same count reuses it', () => {
  const memo = createIncrementalLayout()
  const a = makeFeatureData({
    features: [{ featureId: 'f1', startBp: 100, endBp: 500, height: 20 }],
  })
  const first = memo(new Map([[0, a]]), {
    ...incInputs(),
    maxIsoformsPerGene: 3,
  })
  const same = memo(new Map([[0, a]]), {
    ...incInputs(),
    maxIsoformsPerGene: 3,
  })
  expect(same.get(0)).toBe(first.get(0))
  const fewer = memo(new Map([[0, a]]), {
    ...incInputs(),
    maxIsoformsPerGene: 2,
  })
  expect(fewer.get(0)).not.toBe(first.get(0))
})

test('incremental: adding a new region does not move features in existing regions', () => {
  const a = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 500, height: 20 },
      { featureId: 'f2', startBp: 200, endBp: 600, height: 20 },
    ],
  })
  const first = layout(new Map([[0, a]]), 1)
  const aFirst = first.get(0)!
  const f1Top = aFirst.flatbushItems[0]!.topPx
  const f2Top = aFirst.flatbushItems[1]!.topPx

  const b = makeFeatureData({
    features: [{ featureId: 'f3', startBp: 100, endBp: 500, height: 20 }],
    regionKey: 'v:ctgB',
  })
  const second = layout(
    new Map([
      [0, a],
      [1, b],
    ]),
    1,
  )

  expect(second.get(0)!.flatbushItems[0]!.topPx).toBe(f1Top)
  expect(second.get(0)!.flatbushItems[1]!.topPx).toBe(f2Top)
  expect(second.get(1)!.flatbushItems[0]!.topPx).toBe(0)
})

test('a feature compacts up to a freed row on zoom-in (no downward hold)', () => {
  const withNameLabel = (data: LayoutRegionData, id: string, width: number) => {
    data.floatingLabelsData.set(id, {
      featureId: id,
      minX: 0,
      maxX: 0,
      topY: 0,
      featureHeight: 10,
      nameLabel: { text: id, textWidth: width },
    })
    return data
  }
  const mk = () =>
    withNameLabel(
      withNameLabel(
        makeFeatureData({
          features: [
            { featureId: 'A', startBp: 1000, endBp: 1100, height: 10 },
            { featureId: 'B', startBp: 1500, endBp: 1600, height: 10 },
          ],
        }),
        'A',
        300,
      ),
      'B',
      1,
    )
  const bTop = (r: Map<number, FeatureDataResult>) =>
    r.get(0)!.flatbushItems.find(it => it.featureId === 'B')!.topPx
  const memo = createIncrementalLayout()

  expect(bTop(memo(new Map([[0, mk()]]), incInputs(2)))).toBeGreaterThan(0)
  expect(bTop(memo(new Map([[0, mk()]]), incInputs(1)))).toBe(0)
})

test('re-pack orders by prior y so a top feature keeps its low row', () => {
  const mk = () =>
    makeFeatureData({
      features: [
        { featureId: 'A', startBp: 1000, endBp: 2000, height: 20 },
        { featureId: 'B', startBp: 1500, endBp: 2500, height: 20 },
      ],
    })
  const topOf = (r: Map<number, FeatureDataResult>, id: string) =>
    r.get(0)!.flatbushItems.find(it => it.featureId === id)!.topPx

  const fresh = computeLaidOutData(new Map([[0, mk()]]), incInputs(1))
  expect(topOf(fresh, 'A')).toBe(0)
  expect(topOf(fresh, 'B')).toBeGreaterThan(0)

  const primed = computeLaidOutData(
    new Map([[0, mk()]]),
    incInputs(1),
    new Map([
      ['B', 0],
      ['A', 100],
    ]),
  )
  expect(topOf(primed, 'B')).toBe(0)
  expect(topOf(primed, 'A')).toBeGreaterThan(0)
})

test('a pinned feature claims the top row over its overlappers', () => {
  const mk = () =>
    makeFeatureData({
      features: [
        { featureId: 'A', startBp: 1000, endBp: 2000, height: 20 },
        { featureId: 'B', startBp: 1500, endBp: 2500, height: 20 },
      ],
    })
  const topOf = (r: Map<number, FeatureDataResult>, id: string) =>
    r.get(0)!.flatbushItems.find(it => it.featureId === id)!.topPx

  const unpinned = computeLaidOutData(new Map([[0, mk()]]), incInputs(1))
  expect(topOf(unpinned, 'A')).toBe(0)
  expect(topOf(unpinned, 'B')).toBeGreaterThan(0)

  const pinnedB = computeLaidOutData(
    new Map([[0, mk()]]),
    incInputs(1, new Set(['B'])),
  )
  expect(topOf(pinnedB, 'B')).toBe(0)
  expect(topOf(pinnedB, 'A')).toBeGreaterThan(0)
})

test('incremental memo busts when the pinned set reference changes', () => {
  const mk = () =>
    makeFeatureData({
      features: [
        { featureId: 'A', startBp: 1000, endBp: 2000, height: 20 },
        { featureId: 'B', startBp: 1500, endBp: 2500, height: 20 },
      ],
    })
  const topOf = (r: Map<number, FeatureDataResult>, id: string) =>
    r.get(0)!.flatbushItems.find(it => it.featureId === id)!.topPx
  const memo = createIncrementalLayout()

  const before = memo(new Map([[0, mk()]]), incInputs(1))
  const beforeOut = before.get(0)
  expect(topOf(before, 'A')).toBe(0)

  const after = memo(new Map([[0, mk()]]), incInputs(1, new Set(['B'])))
  expect(after.get(0)).not.toBe(beforeOut)
  expect(topOf(after, 'B')).toBe(0)
})

test('a pile that stops collapsing on zoom-in does not outrank the gene it pushed down', () => {
  const marks = Array.from({ length: 25 }, (_, i) => ({
    featureId: `snp${i}`,
    startBp: 5000 + i,
    endBp: 5001 + i,
    height: 10,
    densityFade: true,
  }))
  const gene = {
    featureId: 'gene',
    startBp: 4000,
    endBp: 6000,
    height: 10,
    densityFade: false,
  }
  const data = new Map([[0, makeFeatureData({ features: [gene, ...marks] })]])
  const memo = createIncrementalLayout()
  const topOf = (r: Map<number, FeatureDataResult>, id: string) =>
    r.get(0)!.flatbushItems.find(it => it.featureId === id)!.topPx

  const before = memo(data, incInputs(20))
  expect(topOf(before, 'snp0')).toBe(0)
  expect(topOf(before, 'gene')).toBeGreaterThan(0)

  const after = memo(data, incInputs(0.25))
  expect(topOf(after, 'gene')).toBe(0)
  expect(topOf(after, 'snp0')).toBeGreaterThan(0)
})

const pileRows = (spanBp: number, densityFade: boolean) => {
  const data = makeFeatureData({
    features: Array.from({ length: 25 }, (_, i) => ({
      featureId: `f${i}`,
      startBp: 100 + i,
      endBp: 100 + i + spanBp,
      height: 10,
      densityFade,
    })),
  })
  const out = layout(new Map([[0, data]]), 20, false)
  return Array.from(
    { length: 25 },
    (_, i) =>
      out.get(0)!.flatbushItems.find(it => it.featureId === `f${i}`)!.topPx,
  )
}

test('a pile deeper than a track collapses onto row 0, but only when sub-pixel', () => {
  expect(pileRows(1, true).every(t => t === 0)).toBe(true)
  expect(Math.max(...pileRows(1, false))).toBeGreaterThan(0)
  expect(Math.max(...pileRows(100, true))).toBeGreaterThan(0)
})

test('a pile one short of the bar keeps its rows', () => {
  const data = makeFeatureData({
    features: Array.from({ length: 24 }, (_, i) => ({
      featureId: `f${i}`,
      startBp: 100 + i,
      endBp: 101 + i,
      height: 10,
      densityFade: true,
    })),
  })
  const out = layout(new Map([[0, data]]), 20, false)
  const tops = out.get(0)!.flatbushItems.map(it => it.topPx)
  expect(new Set(tops).size).toBe(24)
})

test('a pair of sub-pixel fade boxes stacks instead of collapsing', () => {
  const data = makeFeatureData({
    features: [100, 101].map((startBp, i) => ({
      featureId: `f${i}`,
      startBp,
      endBp: startBp + 1,
      height: 10,
      densityFade: true,
    })),
  })
  const r = layout(new Map([[0, data]]), 1, false).get(0)!
  const top = (id: string) =>
    r.flatbushItems.find(it => it.featureId === id)!.topPx
  expect(top('f0')).toBe(0)
  expect(top('f1')).toBeGreaterThan(0)
  expect([...r.rectDensityFade].every(v => v === 0)).toBe(true)
})

test('a pile books row 0, so a neighbour stacks above it instead of into it', () => {
  const data = makeFeatureData({
    features: [
      ...Array.from({ length: 25 }, (_, i) => ({
        featureId: `f${i}`,
        startBp: 100 + i,
        endBp: 101 + i,
      })),
      { featureId: 'edge', startBp: 160, endBp: 161 },
    ].map(f => ({ ...f, height: 10, densityFade: true })),
  })
  const r = layout(new Map([[0, data]]), 20, false).get(0)!
  const top = (id: string) =>
    r.flatbushItems.find(it => it.featureId === id)!.topPx
  expect(top('f0')).toBe(0)
  expect(top('edge')).toBeGreaterThan(0)
})

const bottomOfPile = (items: FeatureDataResult['flatbushItems']) =>
  Math.max(
    ...items
      .filter(it => it.featureId.startsWith('snv'))
      .map(it => it.bottomPx),
  )

test('a wide feature over a pile stacks below it, never into it', () => {
  const data = makeFeatureData({
    features: [
      ...Array.from({ length: 25 }, (_, i) => ({
        featureId: `snv${i}`,
        startBp: 2000 + i,
        endBp: 2001 + i,
        densityFade: true,
      })),
      { featureId: 'wideGene', startBp: 100, endBp: 5000, densityFade: false },
    ].map(f => ({ ...f, height: 10 })),
  })
  const items = layout(new Map([[0, data]]), 26, false).get(0)!.flatbushItems
  const top = (id: string) => items.find(it => it.featureId === id)!.topPx
  expect(
    items
      .filter(it => it.featureId.startsWith('snv'))
      .every(it => it.topPx === 0),
  ).toBe(true)
  expect(top('wideGene')).toBeGreaterThanOrEqual(bottomOfPile(items))
})

test('ClinVar-shaped: SNV hotspots under multi-kb deletions collapse, the deletions stack below', () => {
  const hotspots = [1000, 2500, 4000, 5500, 7000, 8500]
  const snvs = hotspots.flatMap(hotspot =>
    Array.from({ length: 40 }, (_, i) => ({
      featureId: `snv${hotspot}-${i}`,
      startBp: hotspot + (i % 8),
      endBp: hotspot + (i % 8) + 1,
      densityFade: true,
    })),
  )
  const deletions = [
    { startBp: 0, endBp: 6000 },
    { startBp: 3000, endBp: 10_000 },
    { startBp: 500, endBp: 9500 },
  ].map((d, i) => ({ ...d, featureId: `del${i}`, densityFade: true }))
  const data = makeFeatureData({
    features: [...deletions, ...snvs].map(f => ({ ...f, height: 10 })),
  })
  const out = layout(new Map([[0, data]]), 11, false).get(0)!
  const items = out.flatbushItems
  const snvItems = items.filter(it => it.featureId.startsWith('snv'))
  expect(snvItems.every(it => it.topPx === 0)).toBe(true)
  const pileBottom = bottomOfPile(items)
  const delTops = items
    .filter(it => it.featureId.startsWith('del'))
    .map(it => it.topPx)
  expect(delTops.every(t => t >= pileBottom)).toBe(true)
  expect(new Set(delTops).size).toBe(3)
  const fadeOf = (id: string) =>
    out.rectDensityFade[items.findIndex(it => it.featureId === id)]
  expect(fadeOf('snv1000-0')).toBe(1)
  expect(fadeOf('del0')).toBe(0)
})

test('a hotspot does not drag the marks chained to it onto row 0', () => {
  const spread = Array.from({ length: 60 }, (_, i) => ({
    featureId: `s${i}`,
    startBp: 10000 + i * 75,
  }))
  const hotspot = Array.from({ length: 25 }, (_, i) => ({
    featureId: `h${i}`,
    startBp: 10000 + 30 * 75,
  }))
  const r = layout(
    new Map([
      [
        0,
        makeFeatureData({
          features: [...spread, ...hotspot].map(f => ({
            ...f,
            endBp: f.startBp + 1,
            height: 10,
            densityFade: true,
          })),
        }),
      ],
    ]),
    50,
    false,
  ).get(0)!
  const spreadTops = r.flatbushItems
    .filter(it => it.featureId.startsWith('s'))
    .map(it => it.topPx)
  expect(new Set(spreadTops).size).toBeGreaterThan(1)
  expect(spreadTops.filter(t => t > 0).length).toBeGreaterThan(20)
})

// A collapsed pack spends no rows, so a density collapse plan is work with
// nowhere to go.
test('a collapsed pack plans no density collapse', () => {
  const features = Array.from({ length: 40 }, (_, i) => ({
    featureId: `d${i}`,
    startBp: 500,
    endBp: 501,
    height: 10,
    densityFade: true,
  }))
  const run = drawnRuns(new Map([[0, makeFeatureData({ features })]]))[0]!
  const inputs = {
    bpPerPx: 100,
    showLabels: false,
    showDescriptions: false,
    compactness: 'normal' as const,
    collapsed: false,
    pinnedFeatureIds: new Set<string>(),
  }
  const stacked = prepareRunPack(run, inputs, rowMetrics(inputs))
  expect(stacked.collapsedFeatureIds.size).toBeGreaterThan(0)

  const collapsed = { ...inputs, collapsed: true }
  const packed = prepareRunPack(run, collapsed, rowMetrics(collapsed))
  expect(packed.collapsedFeatureIds.size).toBe(0)
  expect(packed.collapsedSpansPx).toEqual([])
})

test('a collapsed pack seeds no rows into the pack after it', () => {
  const overlapping = (ids: string[]) =>
    new Map([
      [
        0,
        makeFeatureData({
          features: ids.map((featureId, i) => ({
            featureId,
            startBp: 1000 - i * 10,
            endBp: 2000,
            height: 10,
          })),
        }),
      ],
    ])
  const base = {
    bpPerPx: 1,
    showLabels: false,
    showDescriptions: false,
    compactness: 'normal' as const,
    collapsed: false,
    pinnedFeatureIds: new Set<string>(),
  }
  const rows = (m: Map<number, FeatureDataResult>) =>
    Object.fromEntries(
      m.get(0)!.flatbushItems.map(it => [it.featureId, it.topPx]),
    )

  const memo = createIncrementalLayout()
  memo(overlapping(['a', 'b']), { ...base, collapsed: true })
  const afterSingleRow = memo(overlapping(['a', 'b', 'late']), base)

  const cold = createIncrementalLayout()(overlapping(['a', 'b', 'late']), base)
  // `late` starts earliest, so a cold pack inserts it first and it takes row 0
  expect(rows(cold).late).toBe(0)
  expect(rows(afterSingleRow)).toEqual(rows(cold))
})

test('two piles whose painted spans merely touch stay two piles', () => {
  const pile = (n: number, at: number) =>
    Array.from({ length: 13 }, (_, i) => ({
      featureId: `p${n}_${i}`,
      startBp: at,
      endBp: at + 1,
      height: 10,
      densityFade: true,
    }))
  const data = makeFeatureData({
    features: [...pile(0, 1000), ...pile(1, 1000 + 2 * 20)],
  })
  const r = layout(new Map([[0, data]]), 20, false).get(0)!
  expect(new Set(r.flatbushItems.map(it => it.topPx)).size).toBeGreaterThan(1)
})

test('a shallow run beside a deep one keeps its rows, on either side', () => {
  const pile = Array.from({ length: 25 }, (_, i) => ({
    featureId: `f${i}`,
    startBp: 100 + i,
    endBp: 101 + i,
  }))
  for (const at of [20, 4000]) {
    const features = [
      ...pile,
      { featureId: 'p0', startBp: at, endBp: at + 1 },
      { featureId: 'p1', startBp: at + 10, endBp: at + 11 },
    ].map(f => ({ ...f, height: 10, densityFade: true }))
    const r = layout(
      new Map([[0, makeFeatureData({ features })]]),
      20,
      false,
    ).get(0)!
    const top = (id: string) =>
      r.flatbushItems.find(it => it.featureId === id)!.topPx
    expect(top('f0')).toBe(0)
    expect(top('p0')).toBe(0)
    expect(top('p1')).toBeGreaterThan(0)
  }
})

test('labeled sub-pixel fade boxes stack instead of collapsing onto row 0', () => {
  const data = makeFeatureData({
    features: [
      {
        featureId: 'mir1',
        startBp: 1000,
        endBp: 1070,
        height: 10,
        densityFade: true,
      },
      {
        featureId: 'mir2',
        startBp: 1100,
        endBp: 1170,
        height: 10,
        densityFade: true,
      },
    ],
  })
  data.floatingLabelsData = labelsMap({
    mir1: {
      featureId: 'mir1',
      minX: 1000,
      maxX: 1070,
      topY: 0,
      featureHeight: 10,
      nameLabel: {
        text: 'MIR6088',
        textWidth: 60,
      },
    },
    mir2: {
      featureId: 'mir2',
      minX: 1100,
      maxX: 1170,
      topY: 0,
      featureHeight: 10,
      nameLabel: {
        text: 'MIR769',
        textWidth: 55,
      },
    },
  })
  const noLabels = layout(new Map([[0, data]]), 26, false)
  const topNo = (id: string) =>
    noLabels.get(0)!.flatbushItems.find(f => f.featureId === id)!.topPx
  expect(topNo('mir1')).toBe(0)
  expect(topNo('mir2')).toBe(0)

  const withLabels = layout(new Map([[0, data]]), 26, true)
  const topYes = (id: string) =>
    withLabels.get(0)!.flatbushItems.find(f => f.featureId === id)!.topPx
  expect(topYes('mir1')).toBe(0)
  expect(topYes('mir2')).toBeGreaterThan(0)
})

test('a compact mode reserves label overhang at its own smaller font size', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'g1', startBp: 1000, endBp: 1070, height: 10 },
      { featureId: 'g2', startBp: 2470, endBp: 2540, height: 10 },
    ],
  })
  const label = (
    id: string,
    minX: number,
    maxX: number,
    textWidth: number,
  ) => ({
    featureId: id,
    minX,
    maxX,
    topY: 0,
    featureHeight: 10,
    nameLabel: { text: id, textWidth },
  })
  data.floatingLabelsData = labelsMap({
    g1: label('g1', 1000, 1070, 60),
    g2: label('g2', 2470, 2540, 55),
  })
  const topIn = (mode: 'normal' | 'superCompact', id: string) =>
    layout(new Map([[0, data]]), 26, true, false, false, mode)
      .get(0)!
      .flatbushItems.find(f => f.featureId === id)!.topPx

  expect(topIn('normal', 'g2')).toBeGreaterThan(0)
  expect(topIn('superCompact', 'g1')).toBe(0)
  expect(topIn('superCompact', 'g2')).toBe(0)
})

test('an unlabeled sub-pixel box does not collapse onto a labeled one', () => {
  const data = makeFeatureData({
    features: [
      {
        featureId: 'rs123',
        startBp: 2000,
        endBp: 2001,
        height: 10,
        densityFade: true,
      },
      {
        featureId: 'unnamed',
        startBp: 2002,
        endBp: 2003,
        height: 10,
        densityFade: true,
      },
    ],
  })
  data.floatingLabelsData = labelsMap({
    rs123: {
      featureId: 'rs123',
      minX: 2000,
      maxX: 2001,
      topY: 0,
      featureHeight: 10,
      nameLabel: { text: 'rs123', textWidth: 40 },
    },
  })
  const out = layout(new Map([[0, data]]), 26, true)
  const top = (id: string) =>
    out.get(0)!.flatbushItems.find(f => f.featureId === id)!.topPx
  expect(top('rs123')).toBe(0)
  expect(top('unnamed')).toBeGreaterThan(0)
})

test('a sub-pixel fade box overlapping a visible feature stacks, not overprints', () => {
  const data = makeFeatureData({
    features: [
      {
        featureId: 'wideGene',
        startBp: 100,
        endBp: 5000,
        height: 12,
        densityFade: true,
      },
      {
        featureId: 'fakeSNP',
        startBp: 2000,
        endBp: 2001,
        height: 12,
        densityFade: true,
      },
    ],
  })
  const out = layout(new Map([[0, data]]), 26, false)
  const top = (id: string) =>
    out.get(0)!.flatbushItems.find(f => f.featureId === id)!.topPx
  expect(top('wideGene')).toBe(0)
  expect(top('fakeSNP')).toBeGreaterThan(0)
})

test('an interbase mark measures its collapse span centered, as it paints', () => {
  const insertionAt = (bp: number) =>
    makeFeatureData({
      features: [
        {
          featureId: 'gene',
          startBp: 50,
          endBp: 100,
          height: 12,
          densityFade: false,
        },
        {
          featureId: 'ins',
          startBp: bp,
          endBp: bp,
          height: 12,
          densityFade: true,
        },
      ],
    })
  const top = (data: LayoutRegionData) =>
    layout(new Map([[0, data]]), 1, false)
      .get(0)!
      .flatbushItems.find(f => f.featureId === 'ins')!.topPx

  expect(top(insertionAt(100))).toBeGreaterThan(0)
  expect(top(insertionAt(102))).toBe(0)
})

test('collapsed marks with clear space around them render opaque, not faded', () => {
  const data = makeFeatureData({
    features: Array.from({ length: 5 }, (_, i) => ({
      featureId: `snp${i}`,
      startBp: 100 + i * 100,
      endBp: 101 + i * 100,
      height: 10,
      densityFade: true,
    })),
  })
  const out = layout(new Map([[0, data]]), 1, false)
  expect([...out.get(0)!.rectDensityFade].every(v => v === 0)).toBe(true)
})

test('a handful of sub-pixel marks take rows rather than needing a fade', () => {
  const data = makeFeatureData({
    features: Array.from({ length: 5 }, (_, i) => ({
      featureId: `snp${i}`,
      startBp: 100 + i,
      endBp: 101 + i,
      height: 10,
      densityFade: true,
    })),
  })
  const out = layout(new Map([[0, data]]), 26, false)
  const tops = out.get(0)!.flatbushItems.map(it => it.topPx)
  expect(new Set(tops).size).toBe(5)
  expect([...out.get(0)!.rectDensityFade].every(v => v === 0)).toBe(true)
})

test('a collapsed pile fades without fading an isolated neighbour', () => {
  const data = makeFeatureData({
    features: [
      ...Array.from({ length: 25 }, (_, i) => ({
        featureId: `f${i}`,
        startBp: 100 + i,
        endBp: 101 + i,
      })),
      { featureId: 'lone', startBp: 12000, endBp: 12001 },
    ].map(f => ({ ...f, height: 10, densityFade: true })),
  })
  const out = layout(new Map([[0, data]]), 20, false)
  const items = out.get(0)!.flatbushItems
  const fadeOf = (id: string) =>
    out.get(0)!.rectDensityFade[items.findIndex(f => f.featureId === id)]
  expect(fadeOf('f0')).toBe(1)
  expect(fadeOf('f24')).toBe(1)
  expect(fadeOf('lone')).toBe(0)
})

test('two abutting marks stay opaque, so a coverage read survives', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'left', startBp: 100, endBp: 101, height: 10 },
      { featureId: 'right', startBp: 101, endBp: 102, height: 10 },
    ].map(f => ({ ...f, densityFade: true })),
  })
  const out = layout(new Map([[0, data]]), 1, false)
  expect([...out.get(0)!.rectDensityFade].every(v => v === 0)).toBe(true)
})

test('a mark ending where another begins does not stack coverage with it', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'left', startBp: 100, endBp: 101, height: 10 },
      { featureId: 'mid', startBp: 101, endBp: 102, height: 10 },
      { featureId: 'right', startBp: 102, endBp: 103, height: 10 },
    ].map(f => ({ ...f, densityFade: true })),
  })
  const out = layout(new Map([[0, data]]), 1, false)
  expect([...out.get(0)!.rectDensityFade].every(v => v === 0)).toBe(true)
})

test('a dense pileup of thousands of collapsed marks fades', () => {
  const N = 1500
  const data = makeFeatureData({
    features: Array.from({ length: N }, (_, i) => ({
      featureId: `snp${i}`,
      startBp: 100 + i * 3,
      endBp: 101 + i * 3,
      height: 10,
      densityFade: true,
    })),
  })
  const out = layout(new Map([[0, data]]), 100, false)
  const fade = out.get(0)!.rectDensityFade
  expect(fade).toHaveLength(N)
  expect([...fade].every(v => v === 1)).toBe(true)
})

test('a pile books its painted min-width span, so a wide neighbour clear of it shares row 0', () => {
  const rowsWithGeneAt = (geneStartBp: number) => {
    const data = makeFeatureData({
      features: [
        ...Array.from({ length: 25 }, (_, i) => ({
          featureId: `snv${i}`,
          startBp: 19_997,
          endBp: 19_998,
          densityFade: true,
        })),
        {
          featureId: 'wideGene',
          startBp: geneStartBp,
          endBp: 21_000,
          densityFade: false,
        },
      ].map(f => ({ ...f, height: 10 })),
    })
    const items = layout(new Map([[0, data]]), 1, false).get(0)!.flatbushItems
    return {
      pile: items
        .filter(it => it.featureId.startsWith('snv'))
        .map(it => it.topPx),
      gene: items.find(it => it.featureId === 'wideGene')!.topPx,
    }
  }
  const clear = rowsWithGeneAt(20_000)
  expect(clear.pile.every(t => t === 0)).toBe(true)
  expect(clear.gene).toBe(0)

  const touching = rowsWithGeneAt(19_998)
  expect(touching.pile.every(t => t === 0)).toBe(true)
  expect(touching.gene).toBeGreaterThan(0)
})

test('thousands of sub-pixel variants collapse onto one row, not thousands', () => {
  const N = 5000
  const data = makeFeatureData({
    features: Array.from({ length: N }, (_, i) => ({
      featureId: `v${i}`,
      startBp: 1000 + i * 3,
      endBp: 1000 + i * 3 + 1,
      height: 10,
      densityFade: true,
    })),
  })
  const out = layout(new Map([[0, data]]), 100, false)
  const items = out.get(0)!.flatbushItems
  expect(items).toHaveLength(N)
  expect(items.every(it => it.topPx === 0)).toBe(true)
  expect(maxBottom(out)).toBe(items[0]!.bottomPx)
})

test('compact mode scales aminoAcidOverlay height alongside its top', () => {
  const data = {
    regionKey: 'v:ctgA',
    ...WHOLE_REF,
    ...makeBaseFeatureData({
      flatbushItems: [
        makeFlatbushItem({
          featureId: 'cds',
          type: 'CDS',
          startBp: 100,
          endBp: 400,
          bottomPx: 20,
          featureHeightPx: 20,
        }),
      ],
      rectPositions: new Uint32Array([100, 400]),
      rectYs: new Float32Array([0]),
      rectHeights: new Float32Array([20]),
      rectColors: new Uint32Array([0]),
      rectStrands: new Float32Array([0]),
      rectDensityFade: new Uint32Array([0]),
      rectFeatureIndices: new Uint32Array([0]),
      aminoAcidOverlay: [
        {
          startBp: 100,
          endBp: 103,
          aminoAcid: 'M',
          proteinIndex: 0,
          topPx: 5,
          heightPx: 20,
          isStopOrNonTriplet: false,
          isTranslExcept: false,
          flatbushIdx: 0,
        },
      ],
    }),
  }
  const out = layout(new Map([[0, data]]), 0.02, false, false, false, 'compact')
  const aa = out.get(0)!.aminoAcidOverlay![0]!
  expect(aa.heightPx).toBeCloseTo(12)
  expect(aa.topPx).toBeCloseTo(3)
})

test('scaleLaidOutData scales every Y and height by the fit factor', () => {
  const data = makeFeatureData({
    features: [
      { featureId: 'f1', startBp: 100, endBp: 500, height: 20 },
      { featureId: 'f2', startBp: 200, endBp: 600, height: 20 },
    ],
  })
  const laid = layout(new Map([[0, data]]), 1, false, false)
  const before = maxBottom(laid)
  const scaled = scaleLaidOutData(laid, 0.5)

  expect(scaled.get(0)).not.toBe(laid.get(0))
  expect(maxBottom(laid)).toBe(before)

  expect(maxBottom(scaled)).toBeCloseTo(before / 2)
  const base = laid.get(0)!.flatbushItems
  const out = scaled.get(0)!.flatbushItems
  for (let i = 0; i < base.length; i++) {
    expect(out[i]!.topPx).toBeCloseTo(base[i]!.topPx * 0.5)
    expect(out[i]!.bottomPx).toBeCloseTo(base[i]!.bottomPx * 0.5)
    expect(out[i]!.featureHeightPx).toBeCloseTo(base[i]!.featureHeightPx * 0.5)
  }
  expect(out[0]).toBeDefined()
  const baseRectYs = laid.get(0)!.rectYs
  const outRectYs = scaled.get(0)!.rectYs
  for (let i = 0; i < baseRectYs.length; i++) {
    expect(outRectYs[i]).toBeCloseTo(baseRectYs[i]! * 0.5)
  }
})

describe('packedContentHeight matches the committed layout', () => {
  const overlapping = (count: number, height: number) =>
    labeledFeatureData(
      Array.from({ length: count }, (_, i) => ({
        featureId: `f${i}`,
        startBp: 100,
        endBp: 900,
        height,
      })),
    )

  const cases = [
    { reversed: false, compactness: 'normal', collapsed: false },
    { reversed: true, compactness: 'normal', collapsed: false },
    { reversed: false, compactness: 'compact', collapsed: false },
    { reversed: true, compactness: 'superCompact', collapsed: false },
    { reversed: false, compactness: 'normal', collapsed: true },
    { reversed: true, compactness: 'superCompact', collapsed: true },
  ] as const
  for (const { reversed, compactness, collapsed } of cases) {
    it(`agrees for ${compactness}${collapsed ? ' collapsed' : ''}${reversed ? ' reversed' : ''}`, () => {
      const inputs = {
        bpPerPx: 1,
        showLabels: true,
        showDescriptions: false,
        compactness,
        collapsed,
        pinnedFeatureIds: new Set<string>(),
      }
      const data = new Map([[0, { ...overlapping(6, 20), reversed }]])
      expect(packedContentHeight(data, inputs)).toBe(
        maxBottom(computeLaidOutData(data, inputs)),
      )
    })
  }

  it('stacks overlapping features onto distinct rows, compact tighter', () => {
    const base = {
      bpPerPx: 1,
      showLabels: true,
      showDescriptions: false,
      pinnedFeatureIds: new Set<string>(),
    }
    const laid = computeLaidOutData(new Map([[0, overlapping(3, 20)]]), {
      ...base,
      compactness: 'normal',
      collapsed: false,
    }).get(0)!
    const tops = laid.flatbushItems.map(i => i.topPx)
    expect(new Set(tops).size).toBe(3)
    expect(Math.max(...tops)).toBeGreaterThan(0)
    expect(new Set(laid.rectYs).size).toBe(3)

    const compactH = packedContentHeight(new Map([[0, overlapping(3, 20)]]), {
      ...base,
      compactness: 'compact',
      collapsed: false,
    })
    expect(compactH).toBeLessThan(maxBottom(new Map([[0, laid]])))
  })
})

describe('featureIdsTouchingBlocks', () => {
  const region = (regionKey: string, spans: [string, number, number][]) => ({
    regionKey,
    flatbushItems: spans.map(([featureId, startBp, endBp]) => ({
      featureId,
      startBp,
      endBp,
    })),
  })
  const block = (refName: string, start: number, end: number) => ({
    assemblyName: 'volvox',
    refName,
    start,
    end,
  })

  it('takes a feature overlapping the block and leaves one that merely abuts it', () => {
    const ids = featureIdsTouchingBlocks(
      [
        region('volvox:ctgA', [
          ['before', 50, 100],
          ['overlapsStart', 90, 110],
          ['inside', 120, 130],
          ['overlapsEnd', 190, 210],
          ['after', 200, 260],
        ]),
      ],
      [block('ctgA', 100, 200)],
    )
    expect([...ids].sort()).toEqual(['inside', 'overlapsEnd', 'overlapsStart'])
  })

  it('matches regions to blocks by ref, not by index, and unions several blocks', () => {
    const regions = [
      region('volvox:ctgA', [['a', 0, 10]]),
      region('volvox:ctgB', [['b', 0, 10]]),
    ]
    expect([
      ...featureIdsTouchingBlocks(regions, [block('ctgA', 0, 5)]),
    ]).toEqual(['a'])
    expect(
      [
        ...featureIdsTouchingBlocks(regions, [
          block('ctgA', 0, 5),
          block('ctgB', 5, 20),
        ]),
      ].sort(),
    ).toEqual(['a', 'b'])
    expect([
      ...featureIdsTouchingBlocks(regions, [
        { assemblyName: 'other', refName: 'ctgA', start: 0, end: 10 },
      ]),
    ]).toEqual([])
  })

  it('is empty with no blocks at all', () => {
    expect(
      featureIdsTouchingBlocks([region('volvox:ctgA', [['a', 0, 10]])], [])
        .size,
    ).toBe(0)
  })
})

describe('group by strand', () => {
  const groupedInputs = {
    bpPerPx: 1,
    showLabels: false,
    showDescriptions: false,
    compactness: 'normal' as const,
    collapsed: false,
    pinnedFeatureIds: new Set<string>(),
    facet: { field: 'strand', sort: [] },
  }

  test('forward features stack above reverse ones, each section under its chip row', () => {
    const data = makeFeatureData({
      features: [
        { featureId: 'rev', startBp: 100, endBp: 500, height: 20, strand: -1 },
        { featureId: 'fwd', startBp: 100, endBp: 500, height: 20, strand: 1 },
        { featureId: 'none', startBp: 100, endBp: 500, height: 20 },
      ],
    })
    const out = computeLaidOutData(new Map([[0, data]]), groupedInputs)
    const tops = new Map(
      out.get(0)!.flatbushItems.map(i => [i.featureId, i.topPx]),
    )
    expect(tops.get('fwd')).toBe(GROUP_LABEL_HEIGHT)
    expect(tops.get('rev')!).toBeGreaterThan(tops.get('fwd')!)
    expect(tops.get('none')!).toBeGreaterThan(tops.get('rev')!)
    expect(
      featureGroupSections(out, groupedInputs.facet, GROUP_LABEL_HEIGHT).map(
        s => [s.key, s.top],
      ),
    ).toEqual([
      ['1', 0],
      ['-1', tops.get('rev')! - GROUP_LABEL_HEIGHT],
      ['0', tops.get('none')! - GROUP_LABEL_HEIGHT],
    ])
  })

  test('a section sits at one y across chromosomes side by side', () => {
    const a = makeFeatureData({
      features: [
        { featureId: 'a1', startBp: 100, endBp: 500, height: 20, strand: 1 },
        { featureId: 'a2', startBp: 200, endBp: 600, height: 20, strand: 1 },
        { featureId: 'a3', startBp: 100, endBp: 500, height: 20, strand: -1 },
      ],
    })
    const b = makeFeatureData({
      features: [
        { featureId: 'b1', startBp: 100, endBp: 500, height: 20, strand: -1 },
      ],
      regionKey: 'v:ctgB',
    })
    const out = computeLaidOutData(
      new Map([
        [0, a],
        [1, b],
      ]),
      groupedInputs,
    )
    const revA = out.get(0)!.flatbushItems.find(i => i.featureId === 'a3')!
    const revB = out.get(1)!.flatbushItems[0]!
    expect(revB.topPx).toBe(revA.topPx)
    expect(revA.topPx).toBeGreaterThan(GROUP_LABEL_HEIGHT + 20)
  })

  test('the height probe measures the stacked sections the commit draws', () => {
    const data = makeFeatureData({
      features: [
        { featureId: 'rev', startBp: 100, endBp: 500, height: 20, strand: -1 },
        { featureId: 'fwd', startBp: 100, endBp: 500, height: 20, strand: 1 },
      ],
    })
    const raw = new Map([[0, data]])
    expect(packedContentHeight(raw, groupedInputs)).toBe(
      maxBottom(computeLaidOutData(raw, groupedInputs)),
    )
  })

  test('ungrouped reserves no chip row', () => {
    const data = makeFeatureData({
      features: [
        { featureId: 'fwd', startBp: 100, endBp: 500, height: 20, strand: 1 },
      ],
    })
    const out = computeLaidOutData(new Map([[0, data]]), {
      ...groupedInputs,
      facet: undefined,
    })
    expect(out.get(0)!.flatbushItems[0]!.topPx).toBe(0)
  })
})
