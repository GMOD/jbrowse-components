import createJexlInstance from '@jbrowse/core/util/jexl'

import { collectRenderData } from '../RenderFeatureDataRPC/collectRenderData.ts'
import { layoutSubfeatures } from '../RenderFeatureDataRPC/glyphs/subfeatures.ts'
import { ROOT_CHILD_ORDINAL } from '../RenderFeatureDataRPC/rpcTypes.ts'
import {
  makeFeatureData,
  mockDisplayConfig,
} from '../RenderFeatureDataRPC/testUtils.ts'
import { computeLaidOutData } from './layout.ts'
import { WHOLE_REF } from './testUtils.ts'

import type { LayoutRegionData } from './layoutInputs.ts'
import type { Feature } from '@jbrowse/core/util'

const jexl = createJexlInstance()

function mockFeature(opts: {
  type: string
  name: string
  start: number
  end: number
  subfeatures?: Feature[]
}): Feature {
  const { subfeatures = [], ...rest } = opts
  const map: Record<string, unknown> = { strand: 1, subfeatures, ...rest }
  return {
    get: (key: string) => map[key],
    id: () => `${opts.type}-${opts.name}`,
    parent: () => undefined,
  } as unknown as Feature
}

const GENE = mockFeature({
  type: 'gene',
  name: 'GENE1',
  start: 100,
  end: 3100,
  subfeatures: ['a', 'b', 'c'].map((name, i) =>
    mockFeature({
      type: 'mRNA',
      name,
      start: 100 + i * 1000,
      end: 1000 + i * 1000,
      subfeatures: [
        mockFeature({
          type: 'CDS',
          name: `${name}-cds`,
          start: 100 + i * 1000,
          end: (name === 'b' ? 900 : 400) + i * 1000,
        }),
      ],
    }),
  ),
})

// The layout-level tests build regions with `packStackedGenes`, whose
// ordinals are pre-stamped, so this is the one place a missing worker-side
// stamp can fail.
function layoutAt(
  maxIsoformsPerGene: number | undefined,
  gene: Feature = GENE,
  peptideDataMap?: Map<string, { protein: string }>,
  colorField = '',
) {
  const config = mockDisplayConfig({
    subfeatureLabels: 'below',
    labels: { name: "jexl:get(feature,'name')", description: '' },
    color: { field: colorField },
  } as any)
  const packed = collectRenderData({
    layouts: [layoutSubfeatures({ feature: gene, config, jexl })],
    regionStart: 0,
    regionEnd: 10_000,
    config,
    colorByFrame: false,
    jexl,
    peptideDataMap,
  })
  const raw = {
    ...packed,
    featureCount: 1,
    regionKey: 'volvox:ctgA',
    ...WHOLE_REF,
  } as unknown as LayoutRegionData
  return computeLaidOutData(new Map([[0, raw]]), {
    bpPerPx: 1,
    showLabels: true,
    showDescriptions: false,
    compactness: 'normal',
    collapsed: false,
    pinnedFeatureIds: new Set<string>(),
    maxIsoformsPerGene,
  }).get(0)!
}

// The color value lane is picked with every other rect lane, so a kept
// transcript's parts still name the transcript's value after the trim.
it("keeps each rect's color value with the rect it paints", () => {
  const { rectColorValues, rectChildOrdinals, colorValues } = layoutAt(
    1,
    GENE,
    undefined,
    'name',
  )
  expect(rectColorValues).toHaveLength(rectChildOrdinals.length)
  const valuesOfKept = new Set(
    [...rectColorValues]
      .filter((_, i) => rectChildOrdinals[i] !== ROOT_CHILD_ORDINAL)
      .map(v => colorValues!.values[v - 1]),
  )
  expect(valuesOfKept).toEqual(new Set(['b']))
})

describe('the trim through the worker pipeline', () => {
  const full = layoutAt(undefined)
  const trimmed = layoutAt(1)
  const gene = trimmed.flatbushItems.find(i => i.featureId === 'gene-GENE1')!
  const geneLabel = trimmed.floatingLabelsData.get('gene-GENE1')!

  it('stamps every rect with the ordinal of the transcript that drew it', () => {
    expect(full.rectChildOrdinals.length).toBe(full.rectYs.length)
    expect(new Set(full.rectChildOrdinals)).toEqual(new Set([0, 1, 2]))
  })

  it('keeps the best-ranked transcript, not the first drawn', () => {
    expect(trimmed.subfeatureInfos.filter(i => i.type === 'mRNA')).toHaveLength(
      1,
    )
    expect(
      trimmed.subfeatureInfos.find(i => i.type === 'mRNA')!.featureId,
    ).toBe('mRNA-b')
    const rectOrdinals = new Set(trimmed.rectChildOrdinals)
    rectOrdinals.delete(ROOT_CHILD_ORDINAL)
    expect(rectOrdinals).toEqual(new Set([1]))
  })

  it('drops the labels of the transcripts it dropped', () => {
    const transcriptLabels = [...trimmed.floatingLabelsData.values()].filter(
      label => label.parentFeatureId === 'gene-GENE1',
    )
    expect(transcriptLabels.map(label => label.featureId)).toEqual(['mRNA-b'])
  })

  it('moves the kept transcript and its label up to the top of the gene', () => {
    const kept = trimmed.subfeatureInfos.find(i => i.featureId === 'mRNA-b')!
    expect(kept.topPx).toBe(gene.topPx)
    expect(kept.labelRowsAbove).toBe(0)
    const keptLabel = trimmed.floatingLabelsData.get('mRNA-b')!
    expect(keptLabel.topY).toBe(gene.topPx)
    expect(keptLabel.labelRowsAbove).toBe(0)
    expect(keptLabel.featureHeight).toBe(
      full.floatingLabelsData.get('mRNA-b')!.featureHeight,
    )
  })

  it('shrinks the gene to what it draws and says what it is missing', () => {
    expect(gene.featureHeightPx).toBeLessThan(
      full.flatbushItems.find(i => i.featureId === 'gene-GENE1')!
        .featureHeightPx,
    )
    expect(gene.startBp).toBe(1100)
    expect(gene.endBp).toBe(2000)
    expect(geneLabel.moreIsoformsLabel).toMatchObject({
      text: '+2 more',
      hidden: 2,
    })
  })
})

const SINGLE_INTRON_GENE = mockFeature({
  type: 'gene',
  name: 'GENE2',
  start: 100,
  end: 3100,
  subfeatures: ['d', 'e', 'f'].map((name, i) =>
    mockFeature({
      type: 'mRNA',
      name,
      start: 100 + i * 1000,
      end: 1000 + i * 1000,
      subfeatures:
        name === 'e'
          ? [
              mockFeature({
                type: 'CDS',
                name: `${name}-cds1`,
                start: 100 + i * 1000,
                end: 500 + i * 1000,
              }),
              mockFeature({
                type: 'CDS',
                name: `${name}-cds2`,
                start: 700 + i * 1000,
                end: 950 + i * 1000,
              }),
            ]
          : [
              mockFeature({
                type: 'CDS',
                name: `${name}-cds`,
                start: 100 + i * 1000,
                end: 400 + i * 1000,
              }),
            ],
    }),
  ),
})

describe('the amino-acid overlay', () => {
  const peptides = new Map([
    ['mRNA-a', { protein: 'MFKL' }],
    ['mRNA-b', { protein: 'MFKL' }],
  ])
  const full = layoutAt(undefined, GENE, peptides)
  const trimmed = layoutAt(1, GENE, peptides)
  const kept = trimmed.subfeatureInfos.find(i => i.featureId === 'mRNA-b')!

  it('drops the codons of the isoform it dropped, and moves the rest up', () => {
    expect(new Set(full.aminoAcidOverlay!.map(aa => aa.childOrdinal))).toEqual(
      new Set([0, 1]),
    )
    const overlay = trimmed.aminoAcidOverlay!
    expect(new Set(overlay.map(aa => aa.childOrdinal))).toEqual(new Set([1]))
    expect(overlay).toHaveLength(
      full.aminoAcidOverlay!.filter(aa => aa.childOrdinal === 1).length,
    )
    for (const aa of overlay) {
      expect(aa.topPx).toBeGreaterThanOrEqual(kept.topPx)
      expect(aa.topPx).toBeLessThan(kept.bottomPx)
    }
  })
})

describe('a primitive kind the trim drops nothing from', () => {
  const full = layoutAt(undefined, SINGLE_INTRON_GENE)
  const trimmed = layoutAt(1, SINGLE_INTRON_GENE)
  const kept = trimmed.subfeatureInfos.find(i => i.featureId === 'mRNA-e')!

  it('still shifts the survivor it drew', () => {
    expect(full.lineYs).toHaveLength(1)
    expect(trimmed.lineYs).toHaveLength(1)
    expect(full.arrowYs).toHaveLength(3)
    expect(trimmed.arrowYs).toHaveLength(1)
    const lineY = trimmed.lineYs[0]!
    expect(lineY).not.toBe(full.lineYs[0])
    expect(lineY).toBe(trimmed.arrowYs[0])
    expect(lineY).toBeGreaterThanOrEqual(kept.topPx)
    expect(lineY).toBeLessThanOrEqual(kept.bottomPx)
  })
})

// The best-ranked transcript of a gene is the only one a trim to 1 draws, so
// it alone may hold a neighbour off the gene's row.
describe('the row a trimmed gene reserves under its subfeature labels', () => {
  const LONG = 'transcript-with-a-name-longer-than-the-gene'
  const gene = (kept: string, dropped: string, droppedStart: number) =>
    mockFeature({
      type: 'gene',
      name: 'G',
      start: Math.min(1100, droppedStart),
      end: Math.max(2000, droppedStart + 100),
      subfeatures: [
        { name: dropped, start: droppedStart, end: droppedStart + 100 },
        { name: kept, start: 1100, end: 2000 },
      ].map(t =>
        mockFeature({
          ...t,
          type: 'mRNA',
          subfeatures: [
            mockFeature({ ...t, type: 'CDS', name: `${t.name}-cds` }),
          ],
        }),
      ),
    })
  const neighbourAt = (start: number) =>
    mockFeature({ type: 'gene', name: 'N', start, end: start + 100 })

  function sharesRow(
    genes: [Feature, Feature],
    maxIsoformsPerGene: number | undefined,
    reversed = false,
  ) {
    const config = mockDisplayConfig({ subfeatureLabels: 'below' })
    const raw: LayoutRegionData = {
      ...makeFeatureData(),
      ...collectRenderData({
        layouts: genes.map(feature =>
          layoutSubfeatures({ feature, config, jexl }),
        ),
        regionStart: 0,
        regionEnd: 100_000,
        config,
        colorByFrame: false,
        jexl,
      }),
      regionKey: 'volvox:ctgA',
      ...WHOLE_REF,
      reversed,
    }
    const [a, b] = computeLaidOutData(new Map([[0, raw]]), {
      bpPerPx: 10,
      showLabels: true,
      showDescriptions: false,
      compactness: 'normal',
      collapsed: false,
      pinnedFeatureIds: new Set<string>(),
      maxIsoformsPerGene,
    }).get(0)!.flatbushItems
    return a!.topPx === b!.topPx
  }

  it.each([
    { where: 'right', droppedStart: 2500, neighbour: 2300, reversed: false },
    { where: 'left', droppedStart: 500, neighbour: 700, reversed: true },
  ])(
    'leaves out a dropped transcript to the $where',
    ({ droppedStart, neighbour, reversed }) => {
      const genes: [Feature, Feature] = [
        gene('kept', 'dropped', droppedStart),
        neighbourAt(neighbour),
      ]
      expect(sharesRow(genes, undefined, reversed)).toBe(false)
      expect(sharesRow(genes, 1, reversed)).toBe(true)
    },
  )

  it.each([
    { reversed: false, neighbour: 2300 },
    { reversed: true, neighbour: 700 },
  ])(
    'leaves out a dropped label and holds a kept one, reversed $reversed',
    ({ reversed, neighbour }) => {
      const n = neighbourAt(neighbour)
      expect(sharesRow([gene('kept', LONG, 1500), n], 1, reversed)).toBe(true)
      expect(sharesRow([gene(LONG, 'dropped', 1500), n], 1, reversed)).toBe(
        false,
      )
    },
  )
})
