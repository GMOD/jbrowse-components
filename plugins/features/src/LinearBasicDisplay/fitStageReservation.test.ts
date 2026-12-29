import { autorun } from 'mobx'

import {
  makeFeatureData,
  makeFlatbushItem,
  packStackedGenes,
} from '../RenderFeatureDataRPC/testUtils.ts'
import { rowMetrics } from './layoutInputs.ts'
import { maxBottom } from './layoutQueries.ts'
import { createLoadedDisplay } from './testEnv.ts'

import type {
  FeatureDataResult,
  FloatingLabelsDataMap,
} from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { FitStage, LabelReservation } from './fitLadder.ts'
import type * as Layout from './layout.ts'
import type { LayoutInputs } from './layoutInputs.ts'

// Keyed by the map itself, so a rung handing back another rung's stack by
// reference resolves to that stack's pack.
const mockPackedWith = new Map<
  ReadonlyMap<number, FeatureDataResult>,
  LayoutInputs
>()

jest.mock('./layout.ts', () => {
  const actual = jest.requireActual<typeof Layout>('./layout.ts')
  return {
    ...actual,
    createIncrementalLayout: (
      opts?: Parameters<typeof actual.createIncrementalLayout>[0],
    ) => {
      const memo = actual.createIncrementalLayout(opts)
      return Object.assign(
        (
          data: Parameters<typeof memo>[0],
          inputs: Parameters<typeof memo>[1],
        ) => {
          const out = memo(data, inputs)
          mockPackedWith.set(out, inputs)
          return out
        },
        { clear: memo.clear, prune: memo.prune },
      )
    },
  }
})

function geneStack(count: number) {
  const data = packStackedGenes(
    Array.from({ length: count }, (_, i) => ({
      featureId: `g${i}`,
      name: `gene${i}`,
      startBp: 100 + i * 40,
      endBp: 100 + i * 40 + 30,
      isoforms: 4,
    })),
  )
  const floatingLabelsData: FloatingLabelsDataMap = new Map()
  for (const [id, label] of data.floatingLabelsData) {
    floatingLabelsData.set(id, {
      ...label,
      descriptionLabel: { text: `about ${id}`, textWidth: 90 },
    })
  }
  return makeFeatureData({
    ...data,
    flatbushItems: data.flatbushItems.map(f => ({ ...f, labelRows: 1 })),
    floatingLabelsData,
    labelKinds: { name: true, description: true, subfeature: true },
  })
}

function crowdedNames(count: number) {
  const features: { featureId: string; startBp: number; endBp: number }[] = []
  let pos = 100
  for (let i = 0; i < count; i++) {
    features.push({ featureId: `n${i}`, startBp: pos, endBp: pos + 5 })
    pos += 6 + 2 * i
  }
  const floatingLabelsData: FloatingLabelsDataMap = new Map()
  for (const f of features) {
    floatingLabelsData.set(f.featureId, {
      featureId: f.featureId,
      minX: f.startBp,
      maxX: f.endBp,
      topY: 0,
      featureHeight: 10,
      nameLabel: { text: f.featureId, textWidth: 40 },
      descriptionLabel: {
        text: `about ${f.featureId}`,
        textWidth: 80,
      },
    })
  }
  return makeFeatureData({
    flatbushItems: features.map(f =>
      makeFlatbushItem({
        featureId: f.featureId,
        type: 'feature',
        startBp: f.startBp,
        endBp: f.endBp,
        bottomPx: 10,
        featureHeightPx: 10,
        labelRows: 1,
      }),
    ),
    rectPositions: new Uint32Array(features.flatMap(f => [f.startBp, f.endBp])),
    rectYs: new Float32Array(features.length),
    rectHeights: new Float32Array(features.map(() => 10)),
    rectColors: new Uint32Array(features.length),
    rectStrands: new Float32Array(features.length),
    rectDensityFade: new Uint32Array(features.length),
    rectFeatureIndices: new Uint32Array(features.map((_, i) => i)),
    floatingLabelsData,
    labelKinds: { name: true, description: true, subfeature: true },
  })
}

const HEIGHT_MODES = ['fit', 'fixed', 'grow'] as const
type HeightMode = (typeof HEIGHT_MODES)[number]

interface Shape {
  heightMode: HeightMode
  everyIsoform: boolean
  below: boolean
  labels: boolean
}

const SHAPES: Shape[] = HEIGHT_MODES.flatMap(heightMode =>
  [false, true].flatMap(everyIsoform =>
    [false, true].flatMap(below =>
      [true, false].map(labels => ({
        heightMode,
        everyIsoform,
        below,
        labels,
      })),
    ),
  ),
)

const shapeName = (s: Shape) =>
  `${s.heightMode}${s.everyIsoform ? ' all-transcripts' : ''}${s.below ? ' below-rows' : ''}${s.labels ? '' : ' labels-off'}`

function standUp(shape: Shape, data: FeatureDataResult) {
  const { display } = createLoadedDisplay({
    config: {
      heightMode: shape.heightMode,
      transcripts: { mode: shape.everyIsoform ? 'all' : 'auto' },
      labels: {
        name: { show: shape.labels },
        description: { show: shape.labels },
        ...(shape.below
          ? { subfeatures: { show: true, placement: 'below' } }
          : {}),
      },
    },
    regions: [{ data }],
  })
  return display
}

const reservationOf = (
  s: Pick<LabelReservation, keyof LabelReservation>,
): LabelReservation => ({
  showLabels: s.showLabels,
  showDescriptions: s.showDescriptions,
  dropBelowLabelRows: s.dropBelowLabelRows,
})

function reservationByLevel(
  level: FitStage['level'],
  display: { showLabels: boolean; effectiveShowDescriptions: boolean },
  heightMode: HeightMode,
): LabelReservation {
  const names = display.showLabels
  const descriptions = display.effectiveShowDescriptions
  switch (level) {
    case 'full':
    case 'descriptions':
      return {
        showLabels: names,
        showDescriptions: descriptions,
        dropBelowLabelRows: false,
      }
    case 'labels':
    case 'thinned':
    case 'decimated':
      return {
        showLabels: names,
        showDescriptions: false,
        dropBelowLabelRows: false,
      }
    case 'isoforms':
      return {
        showLabels: names,
        showDescriptions: heightMode === 'fixed' && descriptions,
        dropBelowLabelRows: false,
      }
    case 'bodies':
      return {
        showLabels: false,
        showDescriptions: false,
        dropBelowLabelRows: false,
      }
    case 'bare':
      return {
        showLabels: false,
        showDescriptions: false,
        dropBelowLabelRows: true,
      }
  }
}

function expectLevelsReached(
  shape: Shape,
  hasIsoforms: boolean,
  levels: ReadonlySet<FitStage['level']>,
) {
  switch (shape.heightMode) {
    case 'grow':
      expect([...levels]).toEqual(['full'])
      break
    case 'fixed':
      expect([...levels].sort()).toEqual(
        shape.everyIsoform ? ['full'] : ['full', 'isoforms'],
      )
      break
    case 'fit':
      expect(levels.has('isoforms')).toBe(!shape.everyIsoform && hasIsoforms)
      expect(levels.has('thinned')).toBe(shape.labels || shape.below)
      break
  }
}

test('a resolve that keeps the rung hands back the same label context', () => {
  const display = standUp(
    { heightMode: 'fit', everyIsoform: false, below: false, labels: true },
    geneStack(6),
  )
  const fullHeight = maxBottom(display.baseLaidOutDataMap)
  display.setHeight(Math.ceil(fullHeight) + 40)
  const contexts: unknown[] = []
  const dispose = autorun(() => {
    contexts.push(display.renderedLabels)
  })
  const stage = display.fitStage
  display.setHeight(Math.ceil(fullHeight) + 80)
  expect(display.fitStage).not.toBe(stage)
  expect(display.fitStage.level).toBe(stage.level)
  expect(contexts).toHaveLength(1)
  expect(display.renderedLabels).toBe(contexts[0])
  dispose()
})

describe('the rung that packed a layout says what it reserved', () => {
  const reached = new Map<HeightMode, Set<FitStage['level']>>(
    HEIGHT_MODES.map(mode => [mode, new Set()]),
  )

  for (const { data, hasIsoforms } of [
    { data: geneStack(6), hasIsoforms: true },
    { data: crowdedNames(14), hasIsoforms: false },
  ]) {
    for (const shape of SHAPES) {
      it(`at every height on ${shapeName(shape)} (${data.flatbushItems[0]!.featureId})`, () => {
        const display = standUp(shape, data)
        const fullHeight = maxBottom(display.baseLaidOutDataMap)
        expect(fullHeight).toBeGreaterThan(0)
        const heights =
          shape.heightMode === 'grow'
            ? [display.height]
            : Array.from(
                { length: Math.ceil((fullHeight + 20) / 3) },
                (_, i) => 3 + i * 3,
              )
        const levels = new Set<FitStage['level']>()
        for (const height of heights) {
          if (shape.heightMode !== 'grow') {
            display.setHeight(height)
          }
          const stage = display.fitStage
          reached.get(shape.heightMode)!.add(stage.level)
          levels.add(stage.level)
          const packed = mockPackedWith.get(stage.layout)
          expect(packed).toBeDefined()
          expect(reservationOf(stage)).toEqual({
            showLabels: packed!.showLabels,
            showDescriptions: packed!.showDescriptions,
            dropBelowLabelRows: packed!.dropBelowLabelRows ?? false,
          })
          expect(reservationOf(stage)).toEqual(
            reservationByLevel(stage.level, display, shape.heightMode),
          )
          expect(display.renderedLabels.showLabels).toBe(stage.showLabels)
          expect(display.renderedLabels.showDescriptions).toBe(
            stage.showDescriptions,
          )
          // Only a `below` label owns a row the squeeze can take
          expect(display.renderedLabels.showSubfeatureLabels).toBe(
            !shape.below || (stage.scale >= 1 && !stage.dropBelowLabelRows),
          )
          // The hit box and the highlight boxes price the ungated subfeature
          // label off this, so it has to be the size the pack reserved at —
          // zero on the rung that spends the below-label rows at no height.
          expect(display.renderedLabels.fontSize).toBe(
            rowMetrics(packed!).labelFontPx,
          )
        }
        expectLevelsReached(shape, hasIsoforms, levels)
      })
    }
  }

  it('landed on every rung each ladder has', () => {
    expect([...reached.get('fit')!].sort()).toEqual(
      [
        'bare',
        'bodies',
        'decimated',
        'descriptions',
        'full',
        'isoforms',
        'labels',
        'thinned',
      ].sort(),
    )
    expect([...reached.get('fixed')!].sort()).toEqual(['full', 'isoforms'])
    expect([...reached.get('grow')!]).toEqual(['full'])
  })
})
