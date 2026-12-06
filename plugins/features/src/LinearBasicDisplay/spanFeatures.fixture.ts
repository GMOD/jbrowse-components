import { autorun } from 'mobx'

import {
  makeFeatureData,
  makeFlatbushItem,
} from '../RenderFeatureDataRPC/testUtils.ts'
import { createLoadedDisplay } from './testEnv.ts'

import type { FeatureDataResult } from '../RenderFeatureDataRPC/rpcTypes.ts'

export interface SpanSpec {
  featureId: string
  startBp: number
  endBp: number
  gene?: boolean
  named?: boolean
  // A plain box, which the density collapse may fold.
  box?: boolean
}

// Each spec as one feature of `bodyPx` height, its name the id when named.
export function spanFeatureData(specs: SpanSpec[], bodyPx = 10) {
  return makeFeatureData({
    flatbushItems: specs.map(f =>
      makeFlatbushItem({
        featureId: f.featureId,
        type: 'feature',
        startBp: f.startBp,
        endBp: f.endBp,
        gene: f.gene,
        densityFade: !!f.box,
        bottomPx: bodyPx,
        featureHeightPx: bodyPx,
      }),
    ),
    rectPositions: new Uint32Array(specs.flatMap(f => [f.startBp, f.endBp])),
    rectYs: new Float32Array(specs.length),
    rectHeights: new Float32Array(specs.length).fill(bodyPx),
    rectColors: new Uint32Array(specs.length),
    rectStrands: new Float32Array(specs.length),
    rectDensityFade: new Uint32Array(specs.map(f => (f.box ? 1 : 0))),
    rectFeatureIndices: new Uint32Array(specs.map((_, i) => i)),
    floatingLabelsData: new Map(
      specs
        .filter(f => f.named)
        .map(f => [
          f.featureId,
          {
            featureId: f.featureId,
            minX: f.startBp,
            maxX: f.endBp,
            topY: 0,
            featureHeight: bodyPx,
            nameLabel: { text: f.featureId, textWidth: 40 },
          },
        ]),
    ),
  })
}

interface DrawnBand {
  fitStage: { layout: ReadonlyMap<number, FeatureDataResult> }
  renderedLabels: { showLabels: boolean }
  fitMeasureFeatureIds: ReadonlySet<string> | undefined
}

// The names the kept rung draws among the measured features.
export function namesDrawn({
  fitStage,
  renderedLabels,
  fitMeasureFeatureIds,
}: DrawnBand) {
  return renderedLabels.showLabels
    ? [...fitStage.layout.values()].flatMap(d =>
        [...d.floatingLabelsData.values()]
          .filter(
            l =>
              l.nameLabel &&
              (!fitMeasureFeatureIds || fitMeasureFeatureIds.has(l.featureId)),
          )
          .map(l => l.featureId),
      )
    : []
}

// How many distinct rows the kept rung puts the given features on.
export function rowsOf({ fitStage }: DrawnBand, ids: readonly string[]) {
  const wanted = new Set(ids)
  return new Set(
    [...fitStage.layout.values()].flatMap(d =>
      d.flatbushItems.filter(i => wanted.has(i.featureId)).map(i => i.topPx),
    ),
  ).size
}

// A fitted display over `data` with its blocks settled, so the fit measures
// the features on screen, and an autorun holding its computeds.
export function settledFitDisplay(data: FeatureDataResult, bpPerPx: number) {
  const { display, view } = createLoadedDisplay({
    regions: [{ data }],
    view: { bpPerPx, offsetPx: 0 },
  })
  view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
  const dispose = autorun(() => void display.renderDataMap)
  return { display, dispose }
}
