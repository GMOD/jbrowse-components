import {
  MISCONFIGURED_COLOR,
  NO_CATEGORY_COLOR,
} from '@jbrowse/core/util/color'
import { abgrToCssRgba, cssColorToABGR } from '@jbrowse/core/util/colorBits'
import createJexlInstance from '@jbrowse/core/util/jexl'

import { RECT_FLAG_INSET } from '../LinearBasicDisplay/passes/shaders/rectInstance.generated.ts'
import { buildFeatureRenderData } from './buildFeatureRenderData.ts'
import { collectRenderData } from './collectRenderData.ts'
import { FEATURE_NAME_FIELD } from './featureNameField.ts'
import { DEFAULT_TOOLTIP } from './featureTooltip.ts'
import { findGlyph } from './glyphs/findGlyph.ts'
import { layoutRepeatRegion } from './glyphs/repeatRegion.ts'
import { layoutSubfeatures } from './glyphs/subfeatures.ts'
import { GENE_GLYPH_DEFAULTS } from './renderConfig.ts'
import { mockDisplayConfig, paintThroughColor } from './testUtils.ts'

import type { MockDisplayConfigOverrides } from './testUtils.ts'
import type { FeatureLayout } from './types.ts'
import type { Feature } from '@jbrowse/core/util'

const jexl = createJexlInstance()

function mockFeature(opts: {
  // optional: a GFF/BED row without one is what the Box glyph's untyped-child
  // path exists for
  type?: string
  id: string
  start: number
  end: number
  strand?: number
  phase?: number
  subfeatures?: Feature[]
  // anything else the annotation carries, for the config-jexl slots
  attributes?: Record<string, unknown>
}): Feature {
  const { strand = 1, subfeatures = [], attributes, ...rest } = opts
  const map: Record<string, unknown> = {
    strand,
    subfeatures,
    ...attributes,
    ...rest,
  }
  return {
    get: (key: string) => map[key],
    id: () => opts.id,
    parent: () => undefined,
  } as unknown as Feature
}

function boxLayout(feature: Feature): FeatureLayout {
  return {
    feature,
    glyphType: 'Box',
    y: 0,
    height: 10,
    children: [],
  }
}

const config = mockDisplayConfig({ color: '#cccc99' })

function collect(
  layout: FeatureLayout,
  overrides: Partial<Parameters<typeof collectRenderData>[0]> = {},
) {
  return collectRenderData({
    layouts: [layout],
    regionStart: 0,
    regionEnd: 1000,
    config,
    colorByFrame: false,
    peptideDataMap: undefined,
    jexl,
    ...overrides,
  })
}

// Two CDS exons whose 9 coding bases (3 codons) make codon index 1 straddle the
// exon boundary: bases 100,101,102 (codon0) | 103 + 200,201 (codon1) | 202,203,204 (codon2)
function twoExonTranscript() {
  const cds1 = mockFeature({ type: 'CDS', id: 'cds1', start: 100, end: 104 })
  const cds2 = mockFeature({ type: 'CDS', id: 'cds2', start: 200, end: 205 })
  const mRNA = mockFeature({
    type: 'mRNA',
    id: 'tx1',
    start: 100,
    end: 205,
    subfeatures: [cds1, cds2],
  })
  return {
    layout: {
      feature: mRNA,
      glyphType: 'ProcessedTranscript' as const,
      y: 0,
      height: 10,
      children: [boxLayout(cds1), boxLayout(cds2)],
    },
  }
}

describe('collectRenderData peptide overlay', () => {
  it('paints the codons of a bare top-level CDS drawn as a box', () => {
    const cds = mockFeature({ type: 'CDS', id: 'cds1', start: 100, end: 109 })
    const result = collect(boxLayout(cds), {
      peptideDataMap: new Map([['cds1', { protein: 'MFK' }]]),
    })

    expect(
      result.aminoAcidOverlay!.map(a => [a.aminoAcid, a.startBp, a.endBp]),
    ).toEqual([
      ['M', 100, 103],
      ['F', 103, 106],
      ['K', 106, 109],
    ])
  })

  it('maps the protein onto CDS exons, splitting a codon at the exon boundary', () => {
    const { layout } = twoExonTranscript()
    const result = collect(layout, {
      peptideDataMap: new Map([['tx1', { protein: 'MFK' }]]),
    })

    const overlay = result.aminoAcidOverlay!
    expect(overlay).toBeDefined()

    // codon0 (M) is a full triplet entirely within exon 1
    expect(overlay).toContainEqual(
      expect.objectContaining({
        aminoAcid: 'M',
        proteinIndex: 0,
        startBp: 100,
        endBp: 103,
        isStopOrNonTriplet: false,
      }),
    )
    // codon1 (F) is split: 1 base in exon 1, 2 bases in exon 2 — both partial
    const codon1 = overlay.filter(a => a.proteinIndex === 1)
    expect(codon1).toHaveLength(2)
    expect(codon1.every(a => a.isStopOrNonTriplet)).toBe(true)
    expect(codon1.map(a => [a.startBp, a.endBp]).sort()).toEqual([
      [103, 104],
      [200, 202],
    ])
    // codon2 (K) is a full triplet entirely within exon 2
    expect(overlay).toContainEqual(
      expect.objectContaining({
        aminoAcid: 'K',
        proteinIndex: 2,
        startBp: 202,
        endBp: 205,
        isStopOrNonTriplet: false,
      }),
    )
  })

  it('flags a transl_except residue in the overlay so it can be highlighted', () => {
    const { layout } = twoExonTranscript()
    const result = collect(layout, {
      peptideDataMap: new Map([
        ['tx1', { protein: 'MFK', translExceptIndices: new Set([2]) }],
      ]),
    })
    const overlay = result.aminoAcidOverlay!
    expect(overlay.find(a => a.proteinIndex === 2)!.isTranslExcept).toBe(true)
    expect(
      overlay.filter(a => a.proteinIndex !== 2).every(a => !a.isTranslExcept),
    ).toBe(true)
  })

  it('emits no amino-acid overlay when the transcript has no peptide data', () => {
    const { layout } = twoExonTranscript()
    const result = collect(layout)
    expect(result.aminoAcidOverlay).toBeUndefined()
  })

  // Gencode v36 repeats a CDS row. The layout keeps both, and both resolve the
  // same `start-end` entry.
  it('draws a repeated CDS row once, not once per copy', () => {
    const cdsA = mockFeature({ type: 'CDS', id: 'cdsA', start: 100, end: 109 })
    const cdsDup = mockFeature({
      type: 'CDS',
      id: 'cdsB',
      start: 100,
      end: 109,
    })
    const mRNA = mockFeature({
      type: 'mRNA',
      id: 'tx1',
      start: 100,
      end: 109,
      subfeatures: [cdsA, cdsDup],
    })
    const result = collect(
      {
        feature: mRNA,
        glyphType: 'ProcessedTranscript',
        y: 0,
        height: 10,
        children: [boxLayout(cdsA), boxLayout(cdsDup)],
      },
      { peptideDataMap: new Map([['tx1', { protein: 'MFK' }]]) },
    )
    // 9 coding bases, so 3 codons, one rect apiece
    expect(result.aminoAcidOverlay).toHaveLength(3)
    expect(result.rectYs).toHaveLength(3)
  })

  it('keeps only the residues its codon rects keep, a straddler included', () => {
    const cds = mockFeature({ type: 'CDS', id: 'cds1', start: 100, end: 112 })
    const result = collect(boxLayout(cds), {
      regionStart: 104,
      regionEnd: 107,
      peptideDataMap: new Map([['cds1', { protein: 'MFKL' }]]),
    })
    expect(result.aminoAcidOverlay!.map(a => a.aminoAcid)).toEqual(['F', 'K'])
    expect(result.rectYs).toHaveLength(2)
  })
})

// Viral polyprotein: gene → one CDS (the whole ORF) → mature_protein_region
// children, each of which becomes a stacked row. Protein is keyed by the CDS
// id, since each polyprotein CDS is its own reading frame.
function polyproteinLayout(
  cdsStart: number,
  cdsEnd: number,
  regions: { start: number; end: number; product?: string }[],
  strand = 1,
) {
  const matures = regions.map((r, i) =>
    mockFeature({
      type: 'mature_protein_region_of_CDS',
      id: `mp${i}`,
      start: r.start,
      end: r.end,
      strand,
      attributes: { product: r.product },
    }),
  )
  const cds = mockFeature({
    type: 'CDS',
    id: 'cds1',
    start: cdsStart,
    end: cdsEnd,
    strand,
    subfeatures: matures,
  })
  const gene = mockFeature({
    type: 'gene',
    id: 'g1',
    start: cdsStart,
    end: cdsEnd,
    strand,
    subfeatures: [cds],
  })
  const matureLayout: FeatureLayout = {
    feature: cds,
    glyphType: 'MatureProteinRegion',
    y: 0,
    height: regions.length * 10,
    children: matures.map((m, i) => ({ ...boxLayout(m), y: i * 10 })),
  }
  return {
    layout: {
      feature: gene,
      glyphType: 'Subfeatures' as const,
      y: 0,
      height: matureLayout.height,
      children: [matureLayout],
    },
  }
}

describe('collectRenderData polyprotein mature-peptide overlay', () => {
  it('names each cleavage product on its row under the default settings', () => {
    const { layout } = polyproteinLayout(100, 118, [
      { start: 100, end: 109, product: 'capsid protein' },
      { start: 109, end: 118, product: 'NS1' },
    ])
    const result = collect(layout, {
      config: mockDisplayConfig({
        subfeatureLabels: GENE_GLYPH_DEFAULTS.subfeatureLabels,
        labels: { name: FEATURE_NAME_FIELD, description: '' },
      }),
    })
    const labels = ['mp0', 'mp1'].map(
      id => result.floatingLabelsData.get(id)?.subfeatureLabel,
    )
    expect(labels).toMatchObject([
      { text: 'capsid protein', isOverlay: true },
      { text: 'NS1', isOverlay: true },
    ])
  })

  it('clips the ORF translation to each cleavage-product region', () => {
    // CDS 100-118 = 6 codons (MFKLST); two regions of 3 codons each
    const { layout } = polyproteinLayout(100, 118, [
      { start: 100, end: 109 },
      { start: 109, end: 118 },
    ])
    const result = collect(layout, {
      colorByFrame: true,
      peptideDataMap: new Map([['cds1', { protein: 'MFKLST' }]]),
    })

    const overlay = result.aminoAcidOverlay!
    expect(overlay).toBeDefined()
    const topRow = overlay.filter(a => a.topPx === 0).map(a => a.aminoAcid)
    const lowerRow = overlay.filter(a => a.topPx === 10).map(a => a.aminoAcid)
    expect(topRow.sort()).toEqual(['F', 'K', 'M'])
    expect(lowerRow.sort()).toEqual(['L', 'S', 'T'])
  })

  // Real enterovirus shape: VP0 (the precursor) overlaps its own cleavage
  // products VP4 and VP2, all siblings under the CDS.
  it('shows residues independently for an overlapping precursor and its products', () => {
    const { layout } = polyproteinLayout(100, 118, [
      { start: 100, end: 118 }, // VP0 precursor (spans both)
      { start: 100, end: 109 }, // VP4
      { start: 109, end: 118 }, // VP2
    ])
    const result = collect(layout, {
      colorByFrame: true,
      peptideDataMap: new Map([['cds1', { protein: 'MFKLST' }]]),
    })

    const overlay = result.aminoAcidOverlay!
    const byRow = (y: number) =>
      overlay
        .filter(a => a.topPx === y)
        .map(a => a.aminoAcid)
        .sort()
    expect(byRow(0)).toEqual(['F', 'K', 'L', 'M', 'S', 'T']) // VP0
    expect(byRow(10)).toEqual(['F', 'K', 'M']) // VP4
    expect(byRow(20)).toEqual(['L', 'S', 'T']) // VP2
  })

  // The CDS spans the stop codon (118-121) but no mature region covers it.
  it('letters the trailing stop codon once, as CDS outside every region', () => {
    const { layout } = polyproteinLayout(100, 121, [{ start: 100, end: 118 }])
    const result = collect(layout, {
      colorByFrame: true,
      peptideDataMap: new Map([['cds1', { protein: 'MFKLST*' }]]),
    })
    const overlay = result.aminoAcidOverlay!
    expect(overlay.map(a => [a.aminoAcid, a.startBp])).toEqual([
      ['M', 100],
      ['F', 103],
      ['K', 106],
      ['L', 109],
      ['S', 112],
      ['T', 115],
      ['*', 118],
    ])
    expect(result.subfeatureInfos.map(s => [s.startBp, s.endBp])).toEqual([
      [100, 118],
    ])
  })

  // On the - strand the protein's N-terminus (M) is at the highest genomic
  // coordinate, while clipping stays purely genomic.
  it('clips by genomic position on the - strand', () => {
    const { layout } = polyproteinLayout(
      100,
      118,
      [
        { start: 100, end: 109 },
        { start: 109, end: 118 },
      ],
      -1,
    )
    const result = collect(layout, {
      colorByFrame: true,
      peptideDataMap: new Map([['cds1', { protein: 'MFKLST' }]]),
    })
    const byRow = (y: number) =>
      result
        .aminoAcidOverlay!.filter(a => a.topPx === y)
        .map(a => a.aminoAcid)
        .sort()
    // codons T(100) S(103) L(106) fall in the low region; K(109) F(112) M(115)
    // in the high region
    expect(byRow(0)).toEqual(['L', 'S', 'T'])
    expect(byRow(10)).toEqual(['F', 'K', 'M'])
  })

  it('emits no amino-acid overlay when peptide data is absent', () => {
    const { layout } = polyproteinLayout(100, 118, [{ start: 100, end: 118 }])
    const result = collect(layout, { colorByFrame: true })
    expect(result.aminoAcidOverlay).toBeUndefined()
  })
})

describe('collectRenderData tooltip (tooltip.field)', () => {
  it('evaluates a custom tooltip jexl against the feature', () => {
    const feature = mockFeature({ type: 'gene', id: 'g1', start: 0, end: 50 })
    const cfg = mockDisplayConfig({
      tooltip: `jexl:"score: "+get(feature,'id')`,
    })
    const result = collect(boxLayout(feature), { config: cfg })
    expect(result.flatbushItems[0]!.tooltip).toBe('score: g1')
  })

  it('reads a plain field name off the feature', () => {
    const feature = mockFeature({
      type: 'gene',
      id: 'g1',
      start: 0,
      end: 50,
      attributes: { product: 'kinase' },
    })
    const cfg = mockDisplayConfig({ tooltip: 'product' })
    const result = collect(boxLayout(feature), { config: cfg })
    expect(result.flatbushItems[0]!.tooltip).toBe('kinase')
  })

  it('degrades to the feature name when a custom tooltip jexl throws', () => {
    const feature = mockFeature({ type: 'm6A', id: 'm1', start: 0, end: 50 })
    // references a jexl function not registered in this instance, which throws
    const cfg = mockDisplayConfig({
      tooltip: `jexl:qvscore(get(feature,'identificationqv'))`,
    })
    const result = collect(boxLayout(feature), { config: cfg })
    expect(result.flatbushItems[0]!.tooltip).toBe('m1')
  })

  // An attribute present but empty comes back as null, not undefined — a VCF
  // INFO key, a JSON `null` — and jexl hands it straight through.
  it('degrades to the feature name when a custom tooltip jexl reads a null attribute', () => {
    const feature = mockFeature({
      type: 'gene',
      id: 'g1',
      start: 0,
      end: 50,
      attributes: { note: null },
    })
    const cfg = mockDisplayConfig({ tooltip: `jexl:get(feature,'note')` })
    const result = collect(boxLayout(feature), { config: cfg })
    expect(result.flatbushItems[0]!.tooltip).toBe('g1')
  })

  it('the default slot resolves to the feature id when there is no name', () => {
    const feature = mockFeature({ type: 'gene', id: 'g1', start: 0, end: 50 })
    const result = collect(boxLayout(feature))
    expect(result.flatbushItems[0]!.tooltip).toBe('g1')
  })

  it('ships the description label for the tooltip only under the default slot', () => {
    const feature = mockFeature({
      type: 'gene',
      id: 'g1',
      start: 0,
      end: 50,
      attributes: { description: 'tumor protein p53' },
    })
    const labels = { name: 'name', description: 'description' }
    const description = (tooltip: string) =>
      collect(boxLayout(feature), {
        config: mockDisplayConfig({ tooltip, labels }),
      }).flatbushItems[0]!.description
    expect(description(DEFAULT_TOOLTIP)).toBe('tumor protein p53')
    expect(description(`jexl:get(feature,'id')`)).toBeUndefined()
  })

  it('top-level feature tooltip is the single hover source (subfeatures carry no tooltip)', () => {
    const { layout } = twoExonTranscript()
    const cfg = mockDisplayConfig({ tooltip: `jexl:get(feature,'id')` })
    const result = collect(layout, { config: cfg })
    expect(result.flatbushItems[0]!.tooltip).toBe('tx1')
    expect(result.subfeatureInfos.every(s => !('tooltip' in s))).toBe(true)
  })
})

describe('collectRenderData intron chevrons', () => {
  // twoExonTranscript has exons 100-104 and 200-205, so one intron line spans
  // the 104-200 gap.
  // Whether chevrons draw is the render state's call, so the worker ships the
  // strand either way and the toggle refetches nothing.
  it('sets intron line direction to the strand', () => {
    const { layout } = twoExonTranscript()
    const result = collect(layout, { config: mockDisplayConfig() })
    expect([...result.lineDirections]).toEqual([1])
  })
})

describe('collectRenderData strand arrows', () => {
  const stranded = () =>
    boxLayout(mockFeature({ id: 'f1', start: 100, end: 200, strand: 1 }))

  it('draws an arrow past a stranded feature by default', () => {
    const result = collect(stranded())
    expect(result.arrowXs).toHaveLength(1)
    expect(result.flatbushItems[0]!.hideArrow).toBeUndefined()
  })

  it('draws none and reserves none under hideArrows, keeping the strand', () => {
    const result = collect(stranded(), {
      config: mockDisplayConfig({ hideArrows: true }),
    })
    expect(result.arrowXs).toHaveLength(0)
    expect(result.flatbushItems[0]).toMatchObject({
      strand: 1,
      hideArrow: true,
    })
  })
})

// gene → two mRNA transcripts, each with two CDS exons, stacked at their own y.
function geneWithTwoTranscripts(
  txAttributes: Record<string, Record<string, unknown>> = {},
) {
  function transcript(id: string, base: number, topPx: number) {
    const cds1 = mockFeature({
      type: 'CDS',
      id: `${id}-cds1`,
      start: base,
      end: base + 10,
    })
    const cds2 = mockFeature({
      type: 'CDS',
      id: `${id}-cds2`,
      start: base + 30,
      end: base + 40,
    })
    const mRNA = mockFeature({
      type: 'mRNA',
      id,
      start: base,
      end: base + 40,
      subfeatures: [cds1, cds2],
      attributes: txAttributes[id],
    })
    return {
      feature: mRNA,
      glyphType: 'ProcessedTranscript' as const,
      y: topPx,
      height: 10,
      children: [
        { ...boxLayout(cds1), y: 0 },
        { ...boxLayout(cds2), y: 0 },
      ],
    }
  }
  const tx1 = transcript('tx1', 100, 0)
  const tx2 = transcript('tx2', 100, 15)
  const gene = mockFeature({
    type: 'gene',
    id: 'g1',
    start: 100,
    end: 140,
    subfeatures: [tx1.feature, tx2.feature],
  })
  return {
    feature: gene,
    glyphType: 'Subfeatures' as const,
    y: 0,
    height: 25,
    children: [tx1, tx2],
  }
}

describe('collectRenderData stacked-transcript (Subfeatures) emit', () => {
  it('emits exons, introns, and one arrow per transcript at its stacked offset', () => {
    const layout = geneWithTwoTranscripts()
    const result = collect(layout)

    expect(result.rectPositions.length).toBe(4 * 2)
    expect([...result.lineYs]).toEqual([5, 20])
    expect([...result.arrowYs]).toEqual([5, 20])
    expect(result.arrowXs.length).toBe(2)
    expect(result.subfeatureInfos.map(s => s.featureId)).toEqual(['tx1', 'tx2'])
    expect(result.subfeatureInfos.every(s => s.parentFeatureId === 'g1')).toBe(
      true,
    )
    expect(result.subfeatureInfos.map(s => s.topPx)).toEqual([0, 15])
  })

  it('registers a bare leaf child of a stacked gene as a hoverable subfeature', () => {
    // a gene with a transcript (so, Subfeatures) plus a bare feature with no
    // subfeatures of its own (a Box child)
    const cds = mockFeature({ type: 'CDS', id: 'c1', start: 100, end: 140 })
    const mRNA = mockFeature({
      type: 'mRNA',
      id: 'tx1',
      start: 100,
      end: 140,
      subfeatures: [cds],
    })
    const leaf = mockFeature({
      type: 'regulatory_region',
      id: 'reg1',
      start: 150,
      end: 170,
    })
    const gene = mockFeature({
      type: 'gene',
      id: 'g1',
      start: 100,
      end: 170,
      subfeatures: [mRNA, leaf],
    })
    const layout: FeatureLayout = {
      feature: gene,
      glyphType: 'Subfeatures',
      y: 0,
      height: 25,
      children: [
        {
          feature: mRNA,
          glyphType: 'ProcessedTranscript',
          y: 0,
          height: 10,
          children: [{ ...boxLayout(cds), y: 0 }],
        },
        { ...boxLayout(leaf), y: 15 },
      ],
    }
    const result = collect(layout)

    const leafInfo = result.subfeatureInfos.find(s => s.featureId === 'reg1')
    expect(leafInfo).toMatchObject({
      parentFeatureId: 'g1',
      type: 'regulatory_region',
      topPx: 15,
    })
  })

  // The context menu falls back to a generic noun when the hit has no type, and
  // an empty string is not that fallback: `?? 'subfeature'` reads it as a type.
  it('leaves a typeless leaf child without a type, not with an empty one', () => {
    const leaf = mockFeature({ id: 'anon1', start: 150, end: 170 })
    const gene = mockFeature({
      type: 'gene',
      id: 'g1',
      start: 100,
      end: 170,
      subfeatures: [leaf],
    })
    const result = collect({
      feature: gene,
      glyphType: 'Subfeatures',
      y: 0,
      height: 10,
      children: [{ ...boxLayout(leaf), y: 0 }],
    })

    expect(
      result.subfeatureInfos.find(s => s.featureId === 'anon1')?.type,
    ).toBeUndefined()
  })

  // `Box` is self-labeling, so a leaf child of a gene spends its own `below`
  // row. Without `ownsLabelRow` its hit box comes out one row short of what the
  // packer reserved, and the label under it resolves to the gene.
  it("carries a bare leaf child's own below-label row into its hit box", () => {
    const leaf = mockFeature({
      type: 'regulatory_region',
      id: 'reg1',
      start: 150,
      end: 170,
      attributes: { name: 'reg1' },
    })
    const gene = mockFeature({
      type: 'gene',
      id: 'g1',
      start: 100,
      end: 170,
      subfeatures: [leaf],
    })
    const layout: FeatureLayout = {
      feature: gene,
      glyphType: 'Subfeatures',
      y: 0,
      height: 10,
      children: [{ ...boxLayout(leaf), y: 0, ownsLabelRow: true }],
    }
    const result = collect(layout, {
      config: { ...config, subfeatureLabels: 'below' },
    })

    expect(
      result.subfeatureInfos.find(s => s.featureId === 'reg1'),
    ).toMatchObject({ ownsLabelRow: true })
  })

  it('parents a container-inside-a-container to the record root, not the container', () => {
    // Three generic levels, nesting one Subfeatures glyph inside another.
    // `parentFeatureId` means "the top-level feature id" to everything that
    // reads it, so a grandchild attributed to the intermediate container is
    // impossible to hover, select or right-click.
    const grandchild = mockFeature({
      type: 'match_part',
      id: 'part1',
      start: 100,
      end: 120,
    })
    const child = mockFeature({
      type: 'match',
      id: 'inner',
      start: 100,
      end: 130,
      subfeatures: [grandchild],
    })
    const root = mockFeature({
      type: 'match',
      id: 'outer',
      start: 100,
      end: 130,
      subfeatures: [child],
    })
    const layout: FeatureLayout = {
      feature: root,
      glyphType: 'Subfeatures',
      y: 0,
      height: 20,
      children: [
        {
          feature: child,
          glyphType: 'Subfeatures',
          y: 0,
          height: 20,
          children: [{ ...boxLayout(grandchild), y: 10 }],
        },
      ],
    }
    const result = collect(layout)

    // only the leaf registers: a container glyph draws no primitives of its own
    expect(result.subfeatureInfos.map(s => s.featureId)).toEqual(['part1'])
    expect(result.subfeatureInfos[0]!.parentFeatureId).toBe('outer')
  })
})

describe('collectRenderData collapsed-gene label + hit-box anchor', () => {
  // A gene spanning 100..2500 with two equal-coding isoforms: tx0 at 100..500
  // (CDS 100..200) and tx1 at 1100..1500 (CDS 1100..1200). representative breaks
  // the tie toward tx1, so the rendered glyph begins far right of the gene's
  // own start.
  function collapsedGeneLayout() {
    const makeTx = (i: number) => {
      const cds = mockFeature({
        type: 'CDS',
        id: `cds${i}`,
        start: 100 + i * 1000,
        end: 200 + i * 1000,
      })
      return mockFeature({
        type: 'mRNA',
        id: `tx${i}`,
        start: 100 + i * 1000,
        end: 500 + i * 1000,
        subfeatures: [cds],
      })
    }
    return mockFeature({
      type: 'gene',
      id: 'DPP6',
      start: 100,
      end: 2500,
      subfeatures: [makeTx(0), makeTx(1)],
    })
  }

  const labelConfig = (transcriptMode: 'auto' | 'all' | 'representative') =>
    mockDisplayConfig({
      transcriptMode,
      labels: { name: `jexl:get(feature,'id')`, description: '' },
    })

  it('anchors the label + hit box to the selected transcript when collapsed', () => {
    const cfg = labelConfig('representative')
    const layout = layoutSubfeatures({
      feature: collapsedGeneLayout(),
      config: cfg,
    })
    expect(layout.isoformsCollapsed).toBe(true)

    const result = collect(layout, {
      regionEnd: Number.MAX_SAFE_INTEGER,
      config: cfg,
    })

    const label = result.floatingLabelsData.get('DPP6')
    expect(label).toBeDefined()
    // not the gene start (100) — the selected transcript's extent
    expect(label!.minX).toBe(1100)
    expect(label!.maxX).toBe(1500)

    const hit = result.flatbushItems.find(i => i.featureId === 'DPP6')
    expect(hit).toMatchObject({
      startBp: 1100,
      endBp: 1500,
      wholeSpan: [100, 2500],
    })
  })

  it('keeps the full gene extent when not collapsed (all mode)', () => {
    const cfg = labelConfig('all')
    const layout = layoutSubfeatures({
      feature: collapsedGeneLayout(),
      config: cfg,
    })
    expect(layout.isoformsCollapsed).toBeFalsy()

    const result = collect(layout, {
      regionEnd: Number.MAX_SAFE_INTEGER,
      config: cfg,
    })

    const label = result.floatingLabelsData.get('DPP6')
    expect(label!.minX).toBe(100)
    expect(label!.maxX).toBe(2500)
    expect(result.flatbushItems[0]!.wholeSpan).toBeUndefined()
  })

  // The overlay skips its whole per-feature walk on these, so a kind reported
  // absent that was actually emitted loses a label outright.
  it('bakes which label kinds the region emitted', () => {
    const cfg = labelConfig('all')
    const result = collect(
      layoutSubfeatures({ feature: collapsedGeneLayout(), config: cfg }),
      { regionEnd: Number.MAX_SAFE_INTEGER, config: cfg },
    )
    const emitted = { name: false, description: false, subfeature: false }
    for (const label of result.floatingLabelsData.values()) {
      emitted.name ||= !!label.nameLabel
      emitted.description ||= !!label.descriptionLabel
      emitted.subfeature ||= !!label.subfeatureLabel
    }
    expect(result.labelKinds).toEqual(emitted)
    expect(emitted.name).toBe(true)
  })
})

describe('collectRenderData color-slot robustness', () => {
  // A throwing per-feature color jexl must not fail the whole track render.
  it('degrades to the misconfiguration grey when a per-feature color jexl throws', () => {
    const feature = mockFeature({ type: 'gene', id: 'g1', start: 0, end: 50 })
    const cfg = mockDisplayConfig({
      color: `jexl:qvcolor(get(feature,'missing'))`,
    })
    const result = collect(boxLayout(feature), { config: cfg })
    expect([...result.rectColors]).toEqual([
      cssColorToABGR(MISCONFIGURED_COLOR),
    ])
  })
})

// Fade eligibility is recorded once per FEATURE on the flatbush item; the
// per-rect array leaves the worker all-zero, so it pins nothing here.
describe('collectRenderData density-fade eligibility', () => {
  it('marks whole-feature box glyphs (variants, plain BED) fade-eligible', () => {
    const feature = mockFeature({
      type: 'SNV',
      id: 'v1',
      start: 100,
      end: 101,
    })
    const result = collect(boxLayout(feature))
    expect(result.flatbushItems.map(i => i.densityFade)).toEqual([true])
    expect([...result.rectDensityFade]).toEqual([0])
  })

  it('never marks a transcript (CDS/exon container) fade-eligible', () => {
    const { layout } = twoExonTranscript()
    const result = collect(layout)
    expect(result.flatbushItems.length).toBeGreaterThan(0)
    expect(result.flatbushItems.every(i => !i.densityFade)).toBe(true)
  })
})

describe('collectRenderData gene stamp', () => {
  it('stamps the types "Only genes" keeps, and no others', () => {
    const stamped = (type: string, configured: string[] = []) =>
      collect(boxLayout(mockFeature({ type, id: 'f', start: 0, end: 10 })), {
        config: mockDisplayConfig({ transcriptTypes: configured }),
      }).flatbushItems[0]!.gene
    expect(stamped('gene')).toBe(true)
    expect(stamped('ncRNA_gene')).toBe(true)
    expect(stamped('tRNA')).toBe(true)
    expect(stamped('CDS')).toBe(true)
    expect(stamped('lincRNA_cluster', ['lincRNA_cluster'])).toBe(true)
    expect(stamped('EST_match')).toBe(false)
    expect(stamped('remark')).toBe(false)
    expect(stamped('repeat_region')).toBe(false)
  })
})

// Transcript coordinates ride on the transcript's SubfeatureInfo when it sits
// under a gene, on the feature's own FlatbushItem when it stands alone.
describe('collectRenderData transcript coords', () => {
  const exon = (id: string, start: number, end: number) =>
    mockFeature({ type: 'exon', id, start, end })

  function transcript(id: string) {
    return mockFeature({
      type: 'mRNA',
      id,
      start: 0,
      end: 500,
      subfeatures: [
        exon(`${id}-e1`, 0, 100),
        exon(`${id}-e2`, 200, 300),
        exon(`${id}-e3`, 400, 500),
        mockFeature({ type: 'CDS', id: `${id}-cds`, start: 50, end: 450 }),
      ],
    })
  }

  it('puts the transcript coords on its subfeature entry under a gene', () => {
    const gene = mockFeature({
      type: 'gene',
      id: 'g1',
      start: 0,
      end: 500,
      subfeatures: [transcript('tx1')],
    })
    const result = collect(findGlyph(gene, config)({ feature: gene, config }))
    const info = result.subfeatureInfos.find(s => s.featureId === 'tx1')
    expect(info!.transcript).toEqual({
      exons: [0, 100, 200, 300, 400, 500],
      strand: 1,
      coding: [50, 450],
    })
  })

  it('puts them on the feature entry for a standalone transcript', () => {
    const tx = transcript('tx1')
    const result = collect(findGlyph(tx, config)({ feature: tx, config }))
    const item = result.flatbushItems.find(i => i.featureId === 'tx1')
    expect(item!.transcript).toEqual({
      exons: [0, 100, 200, 300, 400, 500],
      strand: 1,
      coding: [50, 450],
    })
  })
})

describe('collectRenderData collapsible introns', () => {
  const exon = (id: string, start: number, end: number) =>
    mockFeature({ type: 'exon', id, start, end })

  function spliced(id: string, type: string, parts: Feature[]) {
    return mockFeature({ type, id, start: 0, end: 500, subfeatures: parts })
  }

  const twoExons = (id: string) => [
    exon(`${id}-e1`, 0, 100),
    exon(`${id}-e2`, 400, 500),
  ]

  function flagOf(feature: Feature) {
    const result = collect(findGlyph(feature, config)({ feature, config }))
    return result.flatbushItems.find(i => i.featureId === feature.id())!
      .collapsibleIntrons
  }

  it('marks a spliced transcript', () => {
    expect(flagOf(spliced('tx1', 'mRNA', twoExons('tx1')))).toBe(true)
  })

  it('marks the gene stacking it', () => {
    const gene = mockFeature({
      type: 'gene',
      id: 'g1',
      start: 0,
      end: 500,
      subfeatures: [spliced('tx1', 'mRNA', twoExons('tx1'))],
    })
    expect(flagOf(gene)).toBe(true)
  })

  it('marks a match whose match_parts leave a gap', () => {
    const parts = [
      mockFeature({ type: 'match_part', id: 'm1-p1', start: 0, end: 100 }),
      mockFeature({ type: 'match_part', id: 'm1-p2', start: 400, end: 500 }),
    ]
    expect(flagOf(spliced('m1', 'cDNA_match', parts))).toBe(true)
  })

  it('leaves a single-exon transcript unmarked', () => {
    const tx = spliced('tx1', 'mRNA', [exon('tx1-e1', 0, 500)])
    expect(flagOf(tx)).toBe(false)
  })

  it('leaves a gene carrying no parts unmarked', () => {
    expect(
      flagOf(mockFeature({ type: 'gene', id: 'g1', start: 0, end: 500 })),
    ).toBe(false)
  })

  it('stays marked when the layout drew none of the parts', () => {
    const tx = spliced('tx1', 'mRNA', twoExons('tx1'))
    const result = collect(boxLayout(tx))
    expect(result.flatbushItems[0]!.collapsibleIntrons).toBe(true)
  })
})

describe('color key', () => {
  const genes = [
    mockFeature({
      type: 'gene',
      id: 'g1',
      start: 0,
      end: 100,
      attributes: { biotype: 'protein_coding' },
    }),
    mockFeature({
      type: 'gene',
      id: 'g2',
      start: 200,
      end: 300,
      strand: -1,
      attributes: { biotype: 'lncRNA' },
    }),
    mockFeature({ type: 'gene', id: 'g3', start: 400, end: 500 }),
  ]

  function collectAll(overrides: MockDisplayConfigOverrides) {
    return collectRenderData({
      layouts: genes.map(boxLayout),
      regionStart: 0,
      regionEnd: 1000,
      config: mockDisplayConfig(overrides),
      colorByFrame: false,
      peptideDataMap: undefined,
      jexl,
    })
  }

  it('ships each value its boxes carry, and the section it files under', () => {
    const result = collectAll({ color: { field: 'biotype' } })
    expect(result.colorValues).toEqual({
      field: 'biotype',
      values: ['protein_coding', 'lncRNA', ''],
      painted: [
        { rowIndex: 0, valueIndex: 0 },
        { rowIndex: 1, valueIndex: 1 },
        { rowIndex: 0, valueIndex: 2 },
      ],
      rows: [
        { strand: 1, groupKey: undefined },
        { strand: -1, groupKey: undefined },
      ],
    })
    expect([...result.rectColorValues]).toEqual([1, 2, 3])
  })

  it('paints and keys each value through the scale the main thread holds', () => {
    const result = collectAll({ color: { field: 'biotype' } })
    const { rectColors, key } = paintThroughColor(result, {
      field: 'biotype',
      scale: { domain: ['lncRNA'], range: ['#123456'] },
    })
    expect(rectColors[1]).toBe(cssColorToABGR('#123456'))
    expect(rectColors[2]).toBe(cssColorToABGR(NO_CATEGORY_COLOR))
    expect(
      key[0]?.kind === 'categorical' && key[0].entries.map(e => e.value),
    ).toEqual(['lncRNA', 'protein_coding', ''])
  })

  it('ships no values while no field is named', () => {
    expect(collectAll({ color: 'red' }).colorValues).toBeUndefined()
    expect(collectAll({}).colorValues).toBeUndefined()
    expect(collectAll({}).rectColorValues).toHaveLength(0)
  })

  it('keeps the color slot in the color lane, for when the field stops painting', () => {
    const result = collectAll({ color: { value: 'red', field: 'biotype' } })
    expect([...result.rectColors]).toEqual([
      cssColorToABGR('red'),
      cssColorToABGR('red'),
      cssColorToABGR('red'),
    ])
  })

  it("paints a transcript's exons the threshold bin of the transcript's value, and a transcript with none grey", () => {
    const result = collectRenderData({
      layouts: [geneWithTwoTranscripts({ tx1: { dif: '0.45' } })],
      regionStart: 0,
      regionEnd: 1000,
      config: mockDisplayConfig({ color: { field: 'dif' } }),
      colorByFrame: false,
      peptideDataMap: undefined,
      jexl,
    })
    const { rectColors, key } = paintThroughColor(result, {
      field: 'dif',
      scale: {
        type: 'threshold',
        domain: ['-0.3', '0', '0.3'],
        range: ['#0000ff', '#8888ff', '#ff8888', '#ff0000'],
      },
    })
    const red = cssColorToABGR('#ff0000')
    const grey = cssColorToABGR(NO_CATEGORY_COLOR)
    expect(rectColors).toEqual([red, red, grey, grey])
    const entries = key[0]?.kind === 'categorical' ? key[0].entries : []
    expect(
      entries
        .filter(e => e.value === '≥ 0.3' || e.value === '')
        .map(e => [e.value, e.color]),
    ).toEqual([
      ['≥ 0.3', abgrToCssRgba(red)],
      ['', abgrToCssRgba(grey)],
    ])
  })
})

describe("a glyph's own palette is the default the track's color beats", () => {
  // EDTA files the classification on the repeat_region, so the parts reach
  // it through their parent.
  function transposon() {
    const parts = [
      mockFeature({
        type: 'target_site_duplication',
        id: 'tsd',
        start: 100,
        end: 105,
      }),
      mockFeature({
        type: 'long_terminal_repeat',
        id: 'ltr',
        start: 105,
        end: 305,
      }),
      mockFeature({
        type: 'Copia_LTR_retrotransposon',
        id: 'body',
        start: 105,
        end: 1095,
      }),
    ]
    const te = mockFeature({
      type: 'repeat_region',
      id: 'te',
      start: 100,
      end: 1100,
      attributes: { Classification: 'LTR/Copia' },
      subfeatures: parts,
    })
    for (const part of parts) {
      Object.assign(part, { parent: () => te })
    }
    return te
  }

  function collectRepeat(overrides: MockDisplayConfigOverrides) {
    const repeatConfig = mockDisplayConfig(overrides)
    return collectRenderData({
      layouts: [
        layoutRepeatRegion({ feature: transposon(), config: repeatConfig }),
      ],
      regionStart: 0,
      regionEnd: 2000,
      config: repeatConfig,
      colorByFrame: false,
      peptideDataMap: undefined,
      jexl,
    })
  }

  it('paints each part its SO type color while the track sets none', () => {
    // The body draws first, so the LTR and TSD land on top of it.
    expect([...collectRepeat({}).rectColors]).toEqual(
      ['#118119', '#000075', '#fb0'].map(c => cssColorToABGR(c)),
    )
  })

  it('draws the body inset within the row its LTR and TSD fill', () => {
    const { rectHeights, rectDensityFade } = collectRepeat({})
    expect(new Set(rectHeights).size).toBe(1)
    expect([...rectDensityFade]).toEqual([RECT_FLAG_INSET, 0, 0])
  })

  it('paints every part the color the track sets', () => {
    const red = cssColorToABGR('red')
    expect([...collectRepeat({ color: 'red' }).rectColors]).toEqual([
      red,
      red,
      red,
    ])
  })

  it('paints and keys every part by a field the track colors by', () => {
    const result = collectRepeat({ color: { field: 'Classification' } })
    const { rectColors, key } = paintThroughColor(result, {
      field: 'Classification',
      scale: { domain: ['LTR/Copia'], range: ['#123456'] },
    })
    const painted = cssColorToABGR('#123456')
    expect(rectColors).toEqual([painted, painted, painted])
    expect(result.colorValues?.values).toEqual(['LTR/Copia'])
    expect(key).toEqual([])
  })
})

describe('collectRenderData arrow gene lane', () => {
  const boxOf = (type: string) =>
    collect(boxLayout(mockFeature({ type, id: 'f1', start: 100, end: 110 })))
      .arrowGene

  it('flags the arrow of a gene-type feature', () => {
    expect([...boxOf('gene')]).toEqual([1])
  })

  it('leaves the arrow of a repeat or an alignment unflagged', () => {
    expect([...boxOf('repeat_region')]).toEqual([0])
    expect([...boxOf('cDNA_match')]).toEqual([0])
  })

  it('flags each transcript arrow of a stacked gene', () => {
    expect([...collect(geneWithTwoTranscripts()).arrowGene]).toEqual([1, 1])
  })
})

test.each(['jexl:nope(', "jexl:startsWith(feature.note,'k')"])(
  'a color field of %s draws its features with no color value',
  field => {
    const config = mockDisplayConfig()
    const data = buildFeatureRenderData({
      features: [mockFeature({ type: 'gene', id: 'g', start: 0, end: 100 })],
      config: { ...config, color: { value: undefined, field } },
      jexl,
      regionStart: 0,
      regionEnd: 100,
    })
    expect(data.colorValues?.values).toEqual([''])
    expect([...data.rectColorValues]).toEqual([1])
  },
)

describe('the facet field a record files under', () => {
  const groupKeysOf = (facetField: string, rows: Record<string, unknown>[]) =>
    buildFeatureRenderData({
      features: rows.map((attributes, i) =>
        mockFeature({
          type: 'gene',
          id: `g${i}`,
          start: 0,
          end: 100,
          attributes,
        }),
      ),
      config: { ...mockDisplayConfig(), facetField },
      jexl,
      regionStart: 0,
      regionEnd: 100,
    }).flatbushItems.map(item => item.groupKey)

  it.each(['v', "jexl:get(feature,'v')", 'jexl:feature.v'])(
    'files the values of %s by their text, none under the catch-all',
    facetField => {
      const values = [
        0,
        1.5,
        'a',
        '',
        null,
        undefined,
        false,
        ['a', 'b'],
        [undefined],
        [],
      ]
      expect(
        groupKeysOf(
          facetField,
          values.map(v => ({ v })),
        ),
      ).toEqual(['0', '1.5', 'a', '', '', '', 'false', 'a,b', '', ''])
    },
  )

  it('files a record under the catch-all where the field throws or does not compile', () => {
    const rows = [{ note: 'kinase' }, {}]
    expect(groupKeysOf("jexl:startsWith(feature.note,'k')", rows)).toEqual([
      'true',
      '',
    ])
    expect(groupKeysOf('jexl:nope(', rows)).toEqual(['', ''])
  })
})
