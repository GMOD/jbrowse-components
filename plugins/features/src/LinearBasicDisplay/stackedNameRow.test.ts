import { SimpleFeature } from '@jbrowse/core/util'
import JexlF from '@jbrowse/core/util/jexl'

import { buildFeatureRenderData } from '../RenderFeatureDataRPC/buildFeatureRenderData.ts'
import { GENE_GLYPH_DEFAULTS } from '../RenderFeatureDataRPC/renderConfig.ts'
import { mockDisplayConfig } from '../RenderFeatureDataRPC/testUtils.ts'
import { createTestEnvironment } from './testEnv.ts'

type Part = {
  uniqueId: string
  type: string
  refName: string
  start: number
  end: number
  strand: number
  name?: string
  subfeatures?: Part[]
}

const part = (
  type: string,
  uniqueId: string,
  start: number,
  end: number,
  subfeatures?: Part[],
): Part => ({
  type,
  uniqueId,
  refName: 'ctgA',
  start,
  end,
  strand: 1,
  subfeatures,
})

const mrna = (id: string, start: number, end: number) =>
  part('mRNA', id, start, end, [part('exon', `${id}-e`, start, end)])

const polyprotein = (id: string, products: [number, number][]) =>
  part(
    'CDS',
    id,
    1000,
    5000,
    products.map(([start, end], i) =>
      part('mature_protein_region_of_CDS', `${id}-p${i}`, start, end),
    ),
  )

// The gene over 1000-5000 at 10 bp a px, so its name starts at 100 px.
function drawGene(
  subfeatures: Part[],
  subfeatureLabels: 'auto' | 'below' | 'overlay' = 'auto',
) {
  const { display, view } = createTestEnvironment().createDisplay()
  view.setDisplayedRegions([
    { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 10000 },
  ])
  view.setWidth(800)
  view.setNewView(10, 0)
  display.setHeight(400)
  display.setSubfeatureLabels(subfeatureLabels)
  display.setRpcData(
    0,
    buildFeatureRenderData({
      features: [
        new SimpleFeature({
          ...part('gene', 'g', 1000, 5000, subfeatures),
          name: 'GENE',
        }),
      ],
      config: mockDisplayConfig({
        ...GENE_GLYPH_DEFAULTS,
        transcriptMode: 'all',
        subfeatureLabels,
        labels: { name: 'name', description: 'note' },
      }),
      jexl: JexlF(),
      regionStart: 0,
      regionEnd: 10000,
    }),
    view.displayedRegions[0],
  )
  const rowBottoms = new Set(
    display.laidOutDataMap.get(0)!.subfeatureInfos.map(info => info.bottomPx),
  )
  return {
    display,
    rows: rowBottoms.size,
    // the row the name sits under, counted from 1
    nameRow: () => {
      const { labelY } = display.labelPlacement.find(p => p.featureId === 'g')!
        .labels[0]!
      return [...rowBottoms].filter(bottom => bottom <= labelY).length
    },
  }
}

describe('the row a stacked gene’s name sits under, from the worker’s emit on', () => {
  test('the lowest isoform over it, and the last with gene bars on', () => {
    const { display, rows, nameRow } = drawGene([
      mrna('t1', 1000, 5000),
      mrna('t2', 1000, 3000),
      mrna('t3', 3000, 5000),
      mrna('t4', 4000, 5000),
    ])
    expect(rows).toBe(4)
    expect(nameRow()).toBe(2)
    expect(display.geneBarPlacement).toEqual([])

    display.setShowGeneBars(true)
    expect(nameRow()).toBe(4)
    expect(display.geneBarPlacement).toHaveLength(1)
  })

  test.each([
    ['below', 2],
    ['overlay', 1],
  ] as const)('with isoforms named %s, row %i', (placement, row) => {
    const { rows, nameRow } = drawGene(
      [mrna('t1', 1000, 5000), mrna('t2', 3000, 5000)].map(t => ({
        ...t,
        name: t.uniqueId,
      })),
      placement,
    )
    expect(rows).toBe(2)
    expect(nameRow()).toBe(row)
  })

  test('no gene bar under a gene of one row', () => {
    const { display, rows } = drawGene([mrna('t1', 1000, 5000)])
    expect(rows).toBe(1)
    display.setShowGeneBars(true)
    expect(display.geneBarPlacement).toEqual([])
  })

  test.each([
    ['its gene', (cds: Part) => cds],
    ['an mRNA', (cds: Part) => part('mRNA', 'm', 1000, 5000, [cds])],
  ])('the first product of a polyprotein under %s', (_under, wrap) => {
    const { display, rows, nameRow } = drawGene([
      wrap(
        polyprotein('c', [
          [1000, 2000],
          [2000, 3500],
          [3500, 5000],
        ]),
      ),
    ])
    expect(rows).toBe(3)
    expect(nameRow()).toBe(1)
    display.setShowGeneBars(true)
    expect(display.geneBarPlacement).toHaveLength(1)
  })

  test('clear of the coding bases a second polyprotein’s products leave out', () => {
    // c2 draws 1000-2500 as plain coding in its first row, the gene's third
    const { rows, nameRow } = drawGene([
      polyprotein('c1', [
        [1000, 1400],
        [1400, 5000],
      ]),
      polyprotein('c2', [
        [2500, 3500],
        [3500, 5000],
      ]),
    ])
    expect(rows).toBe(4)
    expect(nameRow()).toBe(3)
  })
})
