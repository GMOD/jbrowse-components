import { SimpleFeature } from '@jbrowse/core/util'
import createJexlInstance from '@jbrowse/core/util/jexl'
import { autorun } from 'mobx'

import { collectRenderData } from '../RenderFeatureDataRPC/collectRenderData.ts'
import { layoutSubfeatures } from '../RenderFeatureDataRPC/glyphs/subfeatures.ts'
import {
  makeFeatureData,
  mockDisplayConfig,
} from '../RenderFeatureDataRPC/testUtils.ts'
import { createTestEnvironment } from './testEnv.ts'

const ctgA = { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 10_000 }

function gene(id: string, start: number, transcripts: number) {
  const span = { refName: 'ctgA', start, end: start + 900, strand: 1 }
  return new SimpleFeature({
    ...span,
    uniqueId: id,
    type: 'gene',
    name: id,
    subfeatures: Array.from({ length: transcripts }, (_, i) => ({
      ...span,
      uniqueId: `${id}-t${i}`,
      type: 'mRNA',
      name: `${id}-t${i}`,
      subfeatures: [{ ...span, uniqueId: `${id}-t${i}-cds`, type: 'CDS' }],
    })),
  })
}

test('with names off, a fitted track keeps its below subfeature labels and transcripts as it grows', () => {
  const config = mockDisplayConfig({ subfeatureLabels: 'below' })
  const jexl = createJexlInstance()
  const { createDisplay } = createTestEnvironment()
  const { display } = createDisplay()
  display.setShowNames(false)
  display.setShowDescriptions(false)
  display.setSubfeatureLabels('below')
  display.setHeightMode('fit')
  display.setRpcData(
    0,
    {
      ...makeFeatureData(),
      ...collectRenderData({
        layouts: [gene('g1', 100, 8), gene('g2', 600, 5)].map(feature =>
          layoutSubfeatures({ feature, config, jexl }),
        ),
        regionStart: 0,
        regionEnd: 10_000,
        config,
        colorByFrame: false,
        jexl,
      }),
    },
    ctgA,
  )
  const dispose = autorun(() => void display.renderDataMap)
  expect(display.reservesBelowLabelRows).toBe(true)
  const sweep = Array.from({ length: 61 }, (_, i) => {
    display.setHeight(20 + i * 4)
    return {
      labels: display.renderedLabels.showSubfeatureLabels,
      transcripts: new Set(
        [...display.fitStage.layout.values()].flatMap(d =>
          d.subfeatureInfos.map(s => s.featureId),
        ),
      ).size,
    }
  })
  dispose()
  const steps = sweep.slice(1).map((now, i) => ({ before: sweep[i]!, now }))
  expect(
    steps.filter(
      ({ before, now }) =>
        (before.labels && !now.labels) || now.transcripts < before.transcripts,
    ),
  ).toEqual([])
  expect(sweep.at(-1)).toEqual({ labels: true, transcripts: 13 })
})
