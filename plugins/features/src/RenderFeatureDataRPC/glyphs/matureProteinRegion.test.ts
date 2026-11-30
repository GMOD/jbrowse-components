import createJexlInstance from '@jbrowse/core/util/jexl'

import { collectRenderData } from '../collectRenderData.ts'
import { FEATURE_NAME_FIELD } from '../featureNameField.ts'
import { mockDisplayConfig } from '../testUtils.ts'
import { findGlyph } from './findGlyph.ts'
import {
  isPolyprotein,
  layoutMatureProteinRegion,
} from './matureProteinRegion.ts'

import type { DisplayConfig } from '../renderConfig.ts'
import type { FeatureLayout } from '../types.ts'
import type { Feature } from '@jbrowse/core/util'

const jexl = createJexlInstance()

function mockFeature(opts: {
  type: string
  start: number
  end: number
  strand?: number
  name?: string
  product?: string
  gffId?: string
  subfeatures?: ReturnType<typeof mockFeature>[]
  parentFeature?: Feature
}): Feature {
  const {
    type,
    start,
    end,
    strand = 1,
    name = `${type}-${start}-${end}`,
    product,
    gffId,
    subfeatures = [],
    parentFeature,
  } = opts
  const f = {
    get: (key: string) => {
      const map: Record<string, unknown> = {
        type,
        name,
        id: gffId,
        start,
        end,
        strand,
        product,
        subfeatures,
      }
      return map[key]
    },
    id: () => `${type}-${start}-${end}`,
    parent: () => parentFeature,
  }
  return f as unknown as Feature
}

// One big CDS whose mature_protein_region children tile the ORF as its cleavage
// products.
function viralPolyprotein(matureTypes: string[]) {
  const matures = matureTypes.map((type, i) =>
    mockFeature({ type, start: 100 + i * 100, end: 200 + i * 100 }),
  )
  return mockFeature({
    type: 'CDS',
    start: 100,
    end: 100 + matureTypes.length * 100,
    subfeatures: matures,
  })
}

describe('isPolyprotein', () => {
  it('detects mature_protein_region children', () => {
    expect(isPolyprotein(viralPolyprotein(['mature_protein_region']))).toBe(
      true,
    )
  })

  it('detects mature_protein_region_of_CDS children', () => {
    expect(
      isPolyprotein(viralPolyprotein(['mature_protein_region_of_CDS'])),
    ).toBe(true)
  })

  it('detects GenBank mat_peptide/sig_peptide children (GenBank→GFF3 conversion of a downloaded viral genome)', () => {
    expect(
      isPolyprotein(viralPolyprotein(['mat_peptide', 'sig_peptide'])),
    ).toBe(true)
  })

  it('detects the plain SO signal_peptide term', () => {
    expect(isPolyprotein(viralPolyprotein(['signal_peptide']))).toBe(true)
  })

  it('matches types case-insensitively, like isCDS/isExon', () => {
    expect(
      isPolyprotein(viralPolyprotein(['Mature_Protein_Region_of_CDS'])),
    ).toBe(true)
  })

  it('is false for a plain CDS with no mature regions', () => {
    expect(isPolyprotein(mockFeature({ type: 'CDS', start: 1, end: 9 }))).toBe(
      false,
    )
  })

  it('is false when children are some other type', () => {
    expect(isPolyprotein(viralPolyprotein(['exon', 'exon']))).toBe(false)
  })

  const gene = (types: string[]) =>
    mockFeature({
      type: 'gene',
      start: 100,
      end: 400,
      subfeatures: types.map((type, i) =>
        mockFeature({ type, start: 100 + i * 100, end: 200 + i * 100 }),
      ),
    })

  it('detects a gene holding a CDS beside its products', () => {
    expect(isPolyprotein(gene(['CDS', 'mat_peptide', 'mat_peptide']))).toBe(
      true,
    )
  })

  it('leaves a gene with exons beside its CDS and products a transcript', () => {
    expect(isPolyprotein(gene(['exon', 'CDS', 'mat_peptide']))).toBe(false)
  })

  it('leaves a gene with products and no CDS alone', () => {
    expect(isPolyprotein(gene(['mat_peptide', 'mat_peptide']))).toBe(false)
  })
})

describe('findGlyph routing for CDS', () => {
  const config = mockDisplayConfig()
  const args = { config }

  it('routes a CDS with mature regions to MatureProteinRegion', () => {
    const feature = viralPolyprotein([
      'mature_protein_region',
      'mature_protein_region',
    ])
    expect(findGlyph(feature, config)({ feature, ...args }).glyphType).toBe(
      'MatureProteinRegion',
    )
  })

  it('routes a bare CDS to Box', () => {
    const feature = mockFeature({ type: 'CDS', start: 1, end: 9 })
    expect(findGlyph(feature, config)({ feature, ...args }).glyphType).toBe(
      'Box',
    )
  })

  it('treats lowercase cds the same as CDS', () => {
    const feature = mockFeature({ type: 'cds', start: 1, end: 9 })
    expect(findGlyph(feature, config)({ feature, ...args }).glyphType).toBe(
      'Box',
    )
  })

  // A GenBank flatfile conversion inserts an mRNA between the gene and the
  // polyprotein CDS, and dispatch recurses only through Subfeatures.
  it('reaches a polyprotein CDS nested under an mRNA', () => {
    const cds = viralPolyprotein([
      'mature_protein_region_of_CDS',
      'mature_protein_region_of_CDS',
    ])
    const mRNA = mockFeature({
      type: 'mRNA',
      start: 100,
      end: 300,
      subfeatures: [cds],
    })
    const gene = mockFeature({
      type: 'gene',
      start: 100,
      end: 300,
      subfeatures: [mRNA],
    })
    const layout = findGlyph(gene, config)({ feature: gene, ...args })
    expect(layout.glyphType).toBe('Subfeatures')
    expect(layout.children.map(c => c.glyphType)).toEqual(['Subfeatures'])
    expect(layout.children[0]!.children.map(c => c.glyphType)).toEqual([
      'MatureProteinRegion',
    ])
  })
})

describe('layoutMatureProteinRegion', () => {
  it('makes one row per mature region, sorted by position', () => {
    const c1 = mockFeature({
      type: 'mature_protein_region',
      start: 300,
      end: 400,
    })
    const c2 = mockFeature({
      type: 'mature_protein_region',
      start: 100,
      end: 200,
    })
    const feature = mockFeature({
      type: 'CDS',
      start: 100,
      end: 400,
      subfeatures: [c1, c2],
    })
    const layout = layoutMatureProteinRegion({
      feature,
      config: mockDisplayConfig(),
    })

    expect(layout.glyphType).toBe('MatureProteinRegion')
    expect(layout.children).toHaveLength(2)
    expect(layout.children.map(c => c.feature.get('start'))).toEqual([100, 300])
  })

  it('stacks rows at featureHeight with no labels', () => {
    const feature = viralPolyprotein([
      'mature_protein_region',
      'mature_protein_region',
    ])
    const layout = layoutMatureProteinRegion({
      feature,
      config: mockDisplayConfig({ subfeatureLabels: 'none' }),
    })
    expect(layout.height).toBe(20)
    expect(layout.children[0]!.y).toBe(1)
    expect(layout.children[0]!.height).toBe(8)
    expect(layout.children[1]!.y).toBe(11)
  })

  // The label row is COUNTED, not carved out of the row height: the main thread
  // scales geometry by HEIGHT_MULTIPLIERS while a label draws on the gentler
  // LABEL_FONT_MULTIPLIERS.
  it('counts a label row per cleavage product and leaves the rows body-sized', () => {
    const feature = viralPolyprotein([
      'mature_protein_region',
      'mature_protein_region',
    ])
    const layout = layoutMatureProteinRegion({
      feature,
      config: mockDisplayConfig({ subfeatureLabels: 'below' }),
    })
    expect(layout.height).toBe(20)
    expect(layout.children[0]!.y).toBe(1)
    expect(layout.children[0]!.height).toBe(8)
    expect(layout.children[1]!.y).toBe(11)
    expect(layout.labelRows).toBe(2)
    expect(layout.children.map(c => c.labelRowsAbove)).toEqual([0, 1])
    expect(layout.children.every(c => c.ownsLabelRow)).toBe(true)
  })

  it('counts no label row for a cleavage product with nothing to label it by', () => {
    const named = mockFeature({
      type: 'mature_protein_region',
      start: 100,
      end: 200,
    })
    const unnamed = {
      get: (key: string) =>
        ({ type: 'mature_protein_region', start: 200, end: 300, strand: 1 })[
          key
        ],
      id: () => '',
      parent: () => undefined,
    } as unknown as Feature
    const feature = mockFeature({
      type: 'CDS',
      start: 100,
      end: 300,
      subfeatures: [unnamed, named],
    })
    const layout = layoutMatureProteinRegion({
      feature,
      config: mockDisplayConfig({ subfeatureLabels: 'below' }),
    })
    expect(layout.labelRows).toBe(1)
    expect(layout.children.map(c => c.ownsLabelRow)).toEqual([true, false])
    expect(layout.children.map(c => c.labelRowsAbove)).toEqual([0, 1])
  })

  it('counts no rows when below labels are off', () => {
    const feature = viralPolyprotein([
      'mature_protein_region',
      'mature_protein_region',
    ])
    const layout = layoutMatureProteinRegion({
      feature,
      config: mockDisplayConfig({ subfeatureLabels: 'none' }),
    })
    expect(layout.labelRows).toBe(0)
    expect(layout.children.some(c => c.ownsLabelRow)).toBe(false)
  })

  it('always has at least one row even with no mature regions', () => {
    const feature = mockFeature({ type: 'CDS', start: 1, end: 9 })
    const layout = layoutMatureProteinRegion({
      feature,
      config: mockDisplayConfig(),
    })
    expect(layout.height).toBe(10)
    expect(layout.children).toHaveLength(0)
  })
})

describe('collectRenderData for mature protein regions', () => {
  const collect = (
    layout: FeatureLayout,
    config: DisplayConfig,
    regionEnd = 10_000,
  ) =>
    collectRenderData({
      layouts: [layout],
      regionStart: 0,
      regionEnd,
      config,
      colorByFrame: false,
      peptideDataMap: undefined,
      jexl,
    })

  it('draws a rect per mature region plus a strand arrow on the parent CDS', () => {
    const feature = viralPolyprotein([
      'mature_protein_region',
      'mature_protein_region',
      'mature_protein_region',
    ])
    const config = mockDisplayConfig()
    const layout = findGlyph(feature, config)({ feature, config })

    const result = collect(layout, config)

    expect(result.rectPositions).toHaveLength(3 * 2)
    expect(result.arrowXs).toHaveLength(1)
    expect(result.arrowXs[0]).toBe(feature.get('end'))
    expect(result.arrowDirections[0]).toBe(1)
    expect(new Set(result.rectColors).size).toBe(3)
    expect(result.subfeatureInfos).toHaveLength(3)
    expect(
      result.subfeatureInfos.every(s => s.parentFeatureId === feature.id()),
    ).toBe(true)
  })

  it('names each product by its product attribute under the default name field', () => {
    const matures = [
      mockFeature({
        type: 'mature_protein_region_of_CDS',
        start: 100,
        end: 200,
        product: 'protein VP0',
      }),
      mockFeature({
        type: 'mature_protein_region_of_CDS',
        start: 200,
        end: 300,
        product: 'capsid protein VP1',
      }),
    ]
    const feature = mockFeature({
      type: 'CDS',
      start: 100,
      end: 300,
      subfeatures: matures,
    })
    const config = mockDisplayConfig({
      labels: {
        name: FEATURE_NAME_FIELD,
        description: '',
      },
    })
    const layout = findGlyph(feature, config)({ feature, config })

    const result = collect(layout, config)
    expect(result.subfeatureInfos.map(s => s.displayLabel)).toEqual([
      'protein VP0',
      'capsid protein VP1',
    ])
  })

  // The SARS-CoV-2 shape: one gene with two polyprotein CDS children that share
  // nsp cleavage products at identical coordinates, which is the only case where
  // a peptide is ambiguous.
  it('disambiguates a mature region shared by two polyprotein CDS under one gene (ORF1a/ORF1ab)', () => {
    const config = mockDisplayConfig({
      labels: {
        name: FEATURE_NAME_FIELD,
        description: '',
      },
    })
    const pp1a = mockFeature({
      type: 'CDS',
      start: 100,
      end: 300,
      product: 'ORF1a polyprotein',
      subfeatures: [
        mockFeature({
          type: 'mature_protein_region_of_CDS',
          start: 100,
          end: 200,
          product: 'nsp1',
        }),
      ],
    })
    const pp1ab = mockFeature({
      type: 'CDS',
      start: 100,
      end: 400,
      product: 'ORF1ab polyprotein',
      subfeatures: [
        mockFeature({
          type: 'mature_protein_region_of_CDS',
          start: 100,
          end: 200,
          product: 'nsp1',
        }),
      ],
    })
    const gene = mockFeature({
      type: 'gene',
      start: 100,
      end: 400,
      subfeatures: [pp1a, pp1ab],
    })
    const layout = findGlyph(gene, config)({ feature: gene, config })

    const result = collect(layout, config)
    expect(result.subfeatureInfos.map(s => s.displayLabel)).toEqual([
      'nsp1 (ORF1a polyprotein)',
      'nsp1 (ORF1ab polyprotein)',
    ])
  })

  // GFF3's unique id() is an `offset-…` key, while the label falls back to the
  // ID attribute, so the guard has to compare against the attribute.
  it('does not suffix a shared mature region with a polyprotein CDS label that is only its ID attribute', () => {
    const config = mockDisplayConfig({
      labels: {
        name: FEATURE_NAME_FIELD,
        description: '',
      },
    })
    const polyproteinCds = (end: number, gffId: string) =>
      mockFeature({
        type: 'CDS',
        start: 100,
        end,
        name: '',
        gffId,
        subfeatures: [
          mockFeature({
            type: 'mature_protein_region_of_CDS',
            start: 100,
            end: 200,
            product: 'nsp1',
          }),
        ],
      })
    const gene = mockFeature({
      type: 'gene',
      start: 100,
      end: 400,
      subfeatures: [
        polyproteinCds(300, 'cds-pp1a'),
        polyproteinCds(400, 'cds-pp1ab'),
      ],
    })
    const layout = findGlyph(gene, config)({ feature: gene, config })

    const result = collect(layout, config)
    expect(result.subfeatureInfos.map(s => s.displayLabel)).toEqual([
      'nsp1',
      'nsp1',
    ])
  })

  it('does not clutter labels with the CDS name for a single-polyprotein gene', () => {
    const config = mockDisplayConfig({
      labels: {
        name: FEATURE_NAME_FIELD,
        description: '',
      },
    })
    const cds = mockFeature({
      type: 'CDS',
      start: 100,
      end: 400,
      product: 'genome polyprotein',
      subfeatures: [
        mockFeature({
          type: 'mature_protein_region_of_CDS',
          start: 100,
          end: 200,
          product: 'protein VP0',
        }),
        mockFeature({
          type: 'mature_protein_region_of_CDS',
          start: 200,
          end: 300,
          product: 'capsid protein VP1',
        }),
      ],
    })
    const gene = mockFeature({
      type: 'gene',
      start: 100,
      end: 400,
      subfeatures: [cds],
    })
    const layout = findGlyph(gene, config)({ feature: gene, config })

    const result = collect(layout, config)
    expect(result.subfeatureInfos.map(s => s.displayLabel)).toEqual([
      'protein VP0',
      'capsid protein VP1',
    ])
  })

  it('emits a floating label per mature region when subfeatureLabels is on', () => {
    const matures = [
      mockFeature({
        type: 'mature_protein_region_of_CDS',
        start: 100,
        end: 200,
        product: 'protein VP0',
      }),
      mockFeature({
        type: 'mature_protein_region_of_CDS',
        start: 200,
        end: 300,
        product: 'capsid protein VP1',
      }),
    ]
    const feature = mockFeature({
      type: 'CDS',
      start: 100,
      end: 300,
      subfeatures: matures,
    })
    const config = mockDisplayConfig({
      subfeatureLabels: 'below',
      labels: {
        name: FEATURE_NAME_FIELD,
        description: '',
      },
    })
    const layout = findGlyph(feature, config)({ feature, config })

    const result = collect(layout, config)
    // The top-level CDS emits its own name label; only the per-mature
    // subfeature labels are under test.
    const labels = [...result.floatingLabelsData.values()].filter(
      l => 'subfeatureLabel' in l,
    )
    expect(labels).toHaveLength(2)
    expect(labels.map(l => l.subfeatureLabel?.text)).toEqual([
      'protein VP0',
      'capsid protein VP1',
    ])
    expect(labels.every(l => l.parentFeatureId === feature.id())).toBe(true)
  })

  it('omits mature-region floating labels when subfeatureLabels is none', () => {
    const matures = [
      mockFeature({
        type: 'mature_protein_region_of_CDS',
        start: 100,
        end: 200,
        product: 'protein VP0',
      }),
    ]
    const feature = mockFeature({
      type: 'CDS',
      start: 100,
      end: 300,
      subfeatures: matures,
    })
    const config = mockDisplayConfig({
      subfeatureLabels: 'none',
      labels: {
        name: FEATURE_NAME_FIELD,
        description: '',
      },
    })
    const layout = findGlyph(feature, config)({ feature, config })

    const result = collect(layout, config)
    const subfeatureLabels = [...result.floatingLabelsData.values()].filter(
      l => 'subfeatureLabel' in l,
    )
    expect(subfeatureLabels).toHaveLength(0)
  })

  // The enclosing gene renders as a Subfeatures container that draws no arrow,
  // so gating on top-level as leaf glyphs do would leave the polyprotein with no
  // direction at all.
  it('draws the strand arrow even when the CDS is nested under a gene', () => {
    const parent = mockFeature({ type: 'gene', start: 100, end: 400 })
    const matures = [
      mockFeature({ type: 'mature_protein_region', start: 100, end: 200 }),
      mockFeature({ type: 'mature_protein_region', start: 200, end: 300 }),
    ]
    const feature = mockFeature({
      type: 'CDS',
      start: 100,
      end: 400,
      subfeatures: matures,
      parentFeature: parent,
    })
    const config = mockDisplayConfig()
    const layout = findGlyph(feature, config)({ feature, config })

    const result = collect(layout, config)
    expect([...result.rectPositions]).toEqual([100, 200, 200, 300, 300, 400])
    expect(result.arrowXs).toHaveLength(1)
    expect(result.arrowXs[0]).toBe(feature.get('end'))
    expect(result.arrowDirections[0]).toBe(1)
  })

  // NCBI's SARS-CoV-2 shape has no mRNA layer: gene → CDS →
  // mature_protein_region_of_CDS.
  it('renders mature regions of a CDS nested directly under a gene', () => {
    const matures = [
      mockFeature({
        type: 'mature_protein_region_of_CDS',
        start: 266,
        end: 805,
      }),
      mockFeature({
        type: 'mature_protein_region_of_CDS',
        start: 805,
        end: 2719,
      }),
      mockFeature({
        type: 'mature_protein_region_of_CDS',
        start: 2719,
        end: 8554,
      }),
    ]
    const cds = mockFeature({
      type: 'CDS',
      start: 266,
      end: 8554,
      subfeatures: matures,
    })
    const gene = mockFeature({
      type: 'gene',
      start: 266,
      end: 8554,
      subfeatures: [cds],
    })
    const config = mockDisplayConfig()
    const layout = findGlyph(gene, config)({ feature: gene, config })
    expect(layout.glyphType).toBe('Subfeatures')

    const result = collect(layout, config, 100_000)
    expect(result.rectPositions).toHaveLength(3 * 2)
    expect([...result.rectPositions]).toEqual([266, 805, 805, 2719, 2719, 8554])
    expect(new Set(result.rectYs).size).toBe(3)
    expect(new Set(result.rectColors).size).toBe(3)
    // Parented to the top-level gene, the id GetBasicFeatureDetails resolves,
    // so findSubfeatureById can recurse gene → CDS → region.
    expect(result.subfeatureInfos).toHaveLength(3)
    expect(
      result.subfeatureInfos.every(s => s.parentFeatureId === gene.id()),
    ).toBe(true)
    expect(result.subfeatureInfos.map(s => s.featureId)).toEqual(
      matures.map(m => m.id()),
    )
  })
})

// NCBI's ORF1ab shape after @gmod/gff-nostream folds it: the CDS carries one CDS row
// per reading frame, overlapping by the slipped base, and its cleavage
// products. nspB straddles the frameshift, so NCBI writes it as two lines under
// one ID.
describe('a frameshift polyprotein CDS', () => {
  const product = (start: number, end: number, gffId: string) =>
    mockFeature({
      type: 'mature_protein_region_of_CDS',
      start,
      end,
      gffId,
      product: gffId,
    })
  const frameshiftCDS = () =>
    mockFeature({
      type: 'CDS',
      start: 100,
      end: 160,
      subfeatures: [
        mockFeature({ type: 'CDS', start: 100, end: 130 }),
        mockFeature({ type: 'CDS', start: 129, end: 160 }),
        product(100, 115, 'nspA'),
        product(115, 130, 'nspB'),
        product(129, 157, 'nspB'),
      ],
    })
  const config = mockDisplayConfig({
    subfeatureLabels: 'below',
    labels: { name: "jexl:get(feature,'product')", description: '' },
  })
  const render = (translated: boolean) => {
    const feature = frameshiftCDS()
    return collectRenderData({
      layouts: [findGlyph(feature, config)({ feature, config, jexl })],
      regionStart: 0,
      regionEnd: 1000,
      config,
      colorByFrame: translated,
      peptideDataMap: translated
        ? new Map([[feature.id(), { protein: 'MABCDEFGHIJKLMNOPQRS*' }]])
        : undefined,
      jexl,
    })
  }

  it('draws a row per product and none for the reading frames', () => {
    const feature = frameshiftCDS()
    const layout = findGlyph(feature, config)({ feature, config })
    expect(layout.glyphType).toBe('MatureProteinRegion')
    expect(layout.children.map(r => r.feature.get('product'))).toEqual([
      'nspA',
      'nspB',
    ])
    expect(
      layout.children[1]!.children.map(l => [
        l.feature.get('start'),
        l.feature.get('end'),
      ]),
    ).toEqual([
      [115, 130],
      [129, 157],
    ])
    expect(layout.labelRows).toBe(2)
  })

  it('gives a multi-line product one color and one label over its whole span', () => {
    const result = render(false)
    const nspBRowY = Math.max(...result.rectYs)
    expect(new Set(result.rectYs).size).toBe(2)
    expect(
      new Set(
        [...result.rectColors].filter((_, i) => result.rectYs[i] === nspBRowY),
      ).size,
    ).toBe(1)
    expect(
      [...result.floatingLabelsData.values()].map(l => [
        l.subfeatureLabel?.text,
        l.minX,
        l.maxX,
      ]),
    ).toEqual([
      ['nspA', 100, 115],
      ['nspB', 115, 157],
    ])
    expect(result.subfeatureInfos.map(s => s.displayLabel)).toEqual([
      'nspA',
      'nspB',
      'nspB',
    ])
  })

  it('draws each residue of a multi-line product once, across the frameshift', () => {
    const overlay = render(true).aminoAcidOverlay!
    const rowY = Math.max(...overlay.map(a => a.topPx))
    expect(
      overlay.filter(a => a.topPx === rowY).map(a => a.proteinIndex),
    ).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19])
  })

  it('letters the stop codon no product covers on the first row', () => {
    const overlay = render(true).aminoAcidOverlay!
    const rowY = Math.min(...overlay.map(a => a.topPx))
    expect(
      overlay.filter(a => a.topPx === rowY).map(a => a.proteinIndex),
    ).toEqual([0, 1, 2, 3, 4, 20])
  })
})

describe('coding bases no product covers', () => {
  const config = mockDisplayConfig()
  const render = (feature: Feature) =>
    collectRenderData({
      layouts: [findGlyph(feature, config)({ feature, config })],
      regionStart: 0,
      regionEnd: 10_000,
      config,
      colorByFrame: false,
      peptideDataMap: undefined,
      jexl,
    })
  const rects = (result: ReturnType<typeof render>) =>
    [...result.rectYs].map((y, i) => [
      result.rectPositions[i * 2],
      result.rectPositions[i * 2 + 1],
      y,
    ])

  it('draws the rest of a CDS that names only its signal peptide beside it', () => {
    const feature = mockFeature({
      type: 'CDS',
      start: 100,
      end: 1000,
      subfeatures: [mockFeature({ type: 'sig_peptide', start: 100, end: 160 })],
    })
    const result = render(feature)
    expect(rects(result)).toEqual([
      [100, 160, 1],
      [160, 1000, 1],
    ])
    expect(new Set(result.rectColors).size).toBe(2)
    expect(result.subfeatureInfos.map(s => s.type)).toEqual(['sig_peptide'])
  })

  it('draws the stop codon after the last product on the first row', () => {
    const feature = mockFeature({
      type: 'CDS',
      start: 100,
      end: 403,
      subfeatures: [
        mockFeature({ type: 'mat_peptide', start: 100, end: 250 }),
        mockFeature({ type: 'mat_peptide', start: 250, end: 400 }),
      ],
    })
    expect(rects(render(feature))).toEqual([
      [100, 250, 1],
      [250, 400, 11],
      [400, 403, 1],
    ])
  })

  it('draws a gene whose products sit beside its CDS as a polyprotein', () => {
    const products = [
      mockFeature({ type: 'mat_peptide', start: 100, end: 400 }),
      mockFeature({ type: 'mat_peptide', start: 400, end: 997 }),
    ]
    const feature = mockFeature({
      type: 'gene',
      start: 100,
      end: 1000,
      subfeatures: [
        mockFeature({ type: 'CDS', start: 100, end: 1000 }),
        ...products,
      ],
    })
    const result = render(feature)
    expect(rects(result)).toEqual([
      [100, 400, 1],
      [400, 997, 11],
      [997, 1000, 1],
    ])
    expect(result.subfeatureInfos.map(s => s.featureId)).toEqual(
      products.map(p => p.id()),
    )
    expect([...result.arrowXs]).toEqual([1000])
  })
})
