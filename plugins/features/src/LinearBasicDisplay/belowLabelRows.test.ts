import { resolvePalette } from '@jbrowse/core/ui/palette'
import createJexlInstance from '@jbrowse/core/util/jexl'

import { collectRenderData } from '../RenderFeatureDataRPC/collectRenderData.ts'
import {
  LABEL_EDGE_GUTTER_PX,
  renderedTextWidth,
} from '../RenderFeatureDataRPC/constants.ts'
import { layoutCrisprGuide } from '../RenderFeatureDataRPC/glyphs/crisprGuide.ts'
import { labelFontSize } from '../RenderFeatureDataRPC/glyphs/glyphUtils.ts'
import { layoutMatureProteinRegion } from '../RenderFeatureDataRPC/glyphs/matureProteinRegion.ts'
import { layoutRepeatRegion } from '../RenderFeatureDataRPC/glyphs/repeatRegion.ts'
import { layoutSubfeatures } from '../RenderFeatureDataRPC/glyphs/subfeatures.ts'
import { mockDisplayConfig } from '../RenderFeatureDataRPC/testUtils.ts'
import { labelColors } from './components/labelColors.ts'
import {
  forEachDisplayLabel,
  forEachRenderedLabel,
} from './components/labelPositioning.ts'
import { computeLaidOutData } from './layout.ts'
import { WHOLE_REF } from './testUtils.ts'

import type { Compactness } from '../RenderFeatureDataRPC/renderConfig.ts'
import type { FeatureDataResult } from '../RenderFeatureDataRPC/rpcTypes.ts'
import type {
  PlainResolvedLabel,
  ResolvedLabel,
} from './components/labelPositioning.ts'
import type { LayoutRegionData } from './layoutInputs.ts'
import type { Feature } from '@jbrowse/core/util'

const jexl = createJexlInstance()

function mockFeature(opts: {
  type: string
  name: string
  start: number
  end: number
  subfeatures?: Feature[]
  [attribute: string]: unknown
}): Feature {
  const { subfeatures = [], ...rest } = opts
  const map: Record<string, unknown> = { strand: 1, subfeatures, ...rest }
  return {
    get: (key: string) => map[key],
    id: () => `${opts.type}-${opts.name}`,
    parent: () => undefined,
  } as unknown as Feature
}

function geneWithTranscripts(names: string[]) {
  return mockFeature({
    type: 'gene',
    name: 'GENE1',
    start: 100,
    end: 100 + names.length * 1000,
    subfeatures: names.map((name, i) =>
      mockFeature({
        type: 'mRNA',
        name,
        start: 100 + i * 1000,
        end: 600 + i * 1000,
        subfeatures: [
          mockFeature({
            type: 'CDS',
            name: `${name}-cds`,
            start: 100 + i * 1000,
            end: 600 + i * 1000,
          }),
        ],
      }),
    ),
  })
}

function polyprotein(names: string[]) {
  return mockFeature({
    type: 'CDS',
    name: 'ORF1ab',
    start: 100,
    end: 100 + names.length * 300,
    subfeatures: names.map((name, i) =>
      mockFeature({
        type: 'mature_protein_region',
        name,
        start: 100 + i * 300,
        end: 400 + i * 300,
      }),
    ),
  })
}

function layoutAt(
  compactness: Compactness,
  subfeatureLabels: string,
  feature = geneWithTranscripts(['mRNA-a', 'mRNA-b', 'mRNA-c']),
  glyph = layoutSubfeatures,
  extraConfig: Record<string, unknown> = {},
) {
  const config = mockDisplayConfig({
    subfeatureLabels,
    ...extraConfig,
  } as any)
  const layout = glyph({
    feature,
    config,
    jexl,
  })
  const packed = collectRenderData({
    layouts: [layout],
    regionStart: 0,
    regionEnd: 10_000,
    config,
    colorByFrame: false,
    jexl,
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
    compactness,
    collapsed: false,
    pinnedFeatureIds: new Set<string>(),
  }).get(0)!
}

function rowsOfType(data: FeatureDataResult, type: string) {
  return data.subfeatureInfos
    .filter(i => i.type === type)
    .map(i => [i.topPx, i.bottomPx] as const)
    .sort((a, b) => a[0] - b[0])
}

function transcriptRows(data: FeatureDataResult) {
  return rowsOfType(data, 'mRNA')
}

describe('below subfeature-label rows survive compact scaling', () => {
  const modes: Compactness[] = ['normal', 'compact', 'superCompact']

  it.each(modes)('leaves a full label line between transcripts (%s)', mode => {
    const rows = transcriptRows(layoutAt(mode, 'below'))
    expect(rows).toHaveLength(3)

    const drawnLabelPx = labelFontSize(mode)
    for (let i = 1; i < rows.length; i++) {
      const gap = rows[i]![0] - rows[i - 1]![1]
      expect(gap).toBeGreaterThanOrEqual(0)
    }
    const ownedRow = rows[0]![1] - rows[0]![0]
    const bodyOnly = transcriptRows(layoutAt(mode, 'none'))[0]!
    expect(ownedRow - (bodyOnly[1] - bodyOnly[0])).toBeCloseTo(drawnLabelPx, 5)
  })

  it('costs nothing when below-labels are off', () => {
    for (const mode of modes) {
      const withLabels = layoutAt(mode, 'below')
      const without = layoutAt(mode, 'none')
      expect(without.rectLabelRows.length).toBe(0)
      expect(withLabels.rectLabelRows.length).toBeGreaterThan(0)
    }
  })

  it('scales the label row on label units, not on geometry units', () => {
    const compact = transcriptRows(layoutAt('compact', 'below'))
    const superCompact = transcriptRows(layoutAt('superCompact', 'below'))
    const rowOf = (rows: readonly (readonly [number, number])[]) =>
      rows[0]![1] - rows[0]![0]
    expect(rowOf(superCompact)).toBeGreaterThan(rowOf(compact) / 2)
  })
})

// An Ensembl GTF writes gene_name on every transcript line, so a track naming
// its genes by gene_name must not name the isoforms by it too.
describe('a gene named by gene_name, its isoforms below', () => {
  const ensemblGene = () =>
    mockFeature({
      type: 'gene',
      name: 'ENSG00000012048',
      gene_name: 'BRCA1',
      start: 100,
      end: 3100,
      subfeatures: [
        ['ENST00000357654', 'BRCA1-203'],
        ['ENST00000471181', 'BRCA1-208'],
        ['', undefined],
      ].map(([name, transcript_name], i) =>
        mockFeature({
          type: 'mRNA',
          name: name!,
          gene_name: 'BRCA1',
          transcript_name,
          start: 100 + i * 1000,
          end: 600 + i * 1000,
        }),
      ),
    })
  const layout = (config: Record<string, unknown>) =>
    layoutAt('normal', 'below', ensemblGene(), layoutSubfeatures, {
      labels: { name: 'gene_name', description: '' },
      ...config,
    })
  const subLabels = (data: FeatureDataResult) =>
    [...data.floatingLabelsData.values()].flatMap(l =>
      l.subfeatureLabel ? [l.subfeatureLabel.text] : [],
    )

  it("names each isoform by its own name, not the gene's", () => {
    const data = layout({})
    expect(subLabels(data)).toEqual(['ENST00000357654', 'ENST00000471181'])
    expect(
      data.floatingLabelsData.get('gene-ENSG00000012048')?.nameLabel?.text,
    ).toBe('BRCA1')
  })

  it('names them by labels.subfeatures.field when set', () => {
    expect(
      subLabels(layout({ subfeatureLabelField: 'transcript_name' })),
    ).toEqual(['BRCA1-203', 'BRCA1-208'])
  })

  it.each([{}, { subfeatureLabelField: 'transcript_name' }])(
    'reserves a below row exactly where a label draws: %o',
    config => {
      const isoforms = layout(config).subfeatureInfos.filter(
        i => i.type === 'mRNA',
      )
      expect(isoforms.map(i => Boolean(i.ownsLabelRow))).toEqual([
        true,
        true,
        false,
      ])
      expect(isoforms.map(i => i.displayLabel)).toEqual(
        config.subfeatureLabelField
          ? ['BRCA1-203', 'BRCA1-208', undefined]
          : ['ENST00000357654', 'ENST00000471181', undefined],
      )
    },
  )
})

describe('below label rows on the polyprotein glyph', () => {
  const modes: Compactness[] = ['normal', 'compact', 'superCompact']

  it.each(modes)('gives each cleavage product a full label line (%s)', mode => {
    const feature = polyprotein(['nsp1', 'nsp2', 'nsp3'])
    const withLabels = layoutAt(
      mode,
      'below',
      feature,
      layoutMatureProteinRegion,
    )
    const without = layoutAt(mode, 'none', feature, layoutMatureProteinRegion)
    const labeled = rowsOfType(withLabels, 'mature_protein_region')
    const plain = rowsOfType(without, 'mature_protein_region')
    expect(labeled).toHaveLength(3)

    const drawnLabelPx = labelFontSize(mode)
    for (const [i, row] of labeled.entries()) {
      const grew = row[1] - row[0] - (plain[i]![1] - plain[i]![0])
      expect(grew).toBeCloseTo(drawnLabelPx, 5)
    }
    for (let i = 1; i < labeled.length; i++) {
      const plainGap = plain[i]![0] - plain[i - 1]![0]
      const labeledGap = labeled[i]![0] - labeled[i - 1]![0]
      expect(labeledGap - plainGap).toBeCloseTo(drawnLabelPx, 5)
    }
  })
})

describe("a container's floating label clears the rows it contains", () => {
  const modes: Compactness[] = ['normal', 'compact', 'superCompact']
  const named = {
    labels: { name: "jexl:get(feature,'name')", description: '' },
  }
  const geneLayout = (mode: Compactness, subfeatureLabels: string) =>
    layoutAt(
      mode,
      subfeatureLabels,
      geneWithTranscripts(['mRNA-a', 'mRNA-b', 'mRNA-c']),
      layoutSubfeatures,
      named,
    )

  it.each(modes)('matches the extent the hit box reports (%s)', mode => {
    const data = geneLayout(mode, 'below')
    const gene = data.flatbushItems.find(i => i.type === 'gene')!
    const label = data.floatingLabelsData.get(gene.featureId)!
    expect(label.featureHeight).toBeCloseTo(gene.featureHeightPx, 5)
  })

  it.each(modes)('grows by one drawn line per contained row (%s)', mode => {
    const withLabels = geneLayout(mode, 'below')
    const without = geneLayout(mode, 'none')
    const heightOf = (data: FeatureDataResult) => {
      const gene = data.flatbushItems.find(i => i.type === 'gene')!
      return data.floatingLabelsData.get(gene.featureId)!.featureHeight
    }
    expect(heightOf(withLabels) - heightOf(without)).toBeCloseTo(
      3 * labelFontSize(mode),
      5,
    )
  })
})

const retrotransposonParts = [
  { type: 'target_site_duplication', name: 'tsd-left', start: 100, end: 105 },
  { type: 'long_terminal_repeat', name: 'ltr-left', start: 105, end: 305 },
  {
    type: 'Copia_LTR_retrotransposon',
    name: 'internal',
    start: 105,
    end: 1095,
  },
  { type: 'long_terminal_repeat', name: 'ltr-right', start: 895, end: 1095 },
  {
    type: 'target_site_duplication',
    name: 'tsd-right',
    start: 1095,
    end: 1100,
  },
]

function intactRetrotransposon(parts = retrotransposonParts) {
  return mockFeature({
    type: 'repeat_region',
    name: 'TE1',
    start: 100,
    end: 1100,
    subfeatures: parts.map(part => mockFeature(part)),
  })
}

function crisprGuide() {
  return mockFeature({
    type: 'guide_rna',
    name: 'AAATTTAAATTTAAATTTAA',
    start: 80,
    end: 103,
    subfeatures: [
      mockFeature({ type: 'PAM', name: 'pam', start: 100, end: 103 }),
    ],
  })
}

describe('the shared below-label row of the repeat and CRISPR glyphs', () => {
  const modes: Compactness[] = ['normal', 'compact', 'superCompact']
  const named = {
    labels: { name: "jexl:get(feature,'name')", description: '' },
  }
  const region = {
    start: 0,
    end: 10_000,
    screenStartPx: 0,
    screenEndPx: 10_000,
  }

  function placedLabels(data: FeatureDataResult, mode: Compactness) {
    const out: ResolvedLabel[] = []
    forEachRenderedLabel(
      data,
      region,
      {
        showLabels: true,
        showDescriptions: false,
        showSubfeatureLabels: true,
        fontSize: labelFontSize(mode),
        colors: labelColors(resolvePalette()),
      },
      (_featureId, labels) => out.push(...labels),
    )
    return out
  }

  function measure(
    feature: Feature,
    glyph: typeof layoutRepeatRegion,
    mode: Compactness,
    subfeatureLabels = 'below',
  ) {
    const data = layoutAt(mode, subfeatureLabels, feature, glyph, named)
    const labels = placedLabels(data, mode)
    const bottoms = (kind: ResolvedLabel['kind']) =>
      labels
        .filter(l => l.kind === kind)
        .map(l => l.labelY + labelFontSize(mode))
    const item = data.flatbushItems.find(i => i.featureId === feature.id())!
    return {
      bodyBottom: item.topPx + item.featureHeightPx,
      subBottoms: bottoms('sub'),
      nameTop: Math.min(
        ...labels.filter(l => l.kind === 'name').map(l => l.labelY),
      ),
    }
  }

  const cases = [
    ['repeat_region', intactRetrotransposon, layoutRepeatRegion, 5],
    ['CRISPR guide', crisprGuide, layoutCrisprGuide, 1],
  ] as const

  describe.each(cases)('%s', (_name, makeFeature, glyph, labelCount) => {
    it.each(modes)(
      'hangs every subpart label from the bottom of bodyHeightPx (%s)',
      mode => {
        const { bodyBottom, subBottoms } = measure(makeFeature(), glyph, mode)
        expect(subBottoms).toHaveLength(labelCount)
        for (const bottom of subBottoms) {
          expect(bottom).toBeCloseTo(bodyBottom, 5)
        }
      },
    )

    it.each(modes)('costs exactly one label line (%s)', mode => {
      const withLabels = measure(makeFeature(), glyph, mode)
      const without = measure(makeFeature(), glyph, mode, 'none')
      expect(withLabels.bodyBottom - without.bodyBottom).toBeCloseTo(
        labelFontSize(mode),
        5,
      )
      expect(without.subBottoms).toHaveLength(0)
    })

    it.each(modes)("clears the feature's own name label (%s)", mode => {
      const { subBottoms, nameTop } = measure(makeFeature(), glyph, mode)
      expect(nameTop).toBeGreaterThanOrEqual(Math.max(...subBottoms))
    })
  })

  it("sits the retrotransposon body's overlay label on its thinned box", () => {
    const data = layoutAt(
      'normal',
      'overlay',
      intactRetrotransposon(),
      layoutRepeatRegion,
      named,
    )
    const subs = placedLabels(data, 'normal').filter(l => l.kind === 'sub')
    const topOf = (text: string) =>
      subs.find(l => l.label.text === text)!.labelY
    expect(topOf('internal')).toBeGreaterThan(topOf('ltr-left'))
  })

  it("sits a UTR part's overlay label on its thinned box", () => {
    const gene = mockFeature({
      type: 'gene',
      name: 'GENE1',
      start: 100,
      end: 600,
      subfeatures: [
        mockFeature({ type: 'exon', name: 'part-exon', start: 100, end: 600 }),
        mockFeature({
          type: 'five_prime_UTR',
          name: 'part-utr',
          start: 100,
          end: 600,
        }),
      ],
    })
    const data = layoutAt('normal', 'overlay', gene, layoutSubfeatures, named)
    const insetOf = (name: string) => {
      const label = placedLabels(data, 'normal').find(
        l => l.label.text === name,
      )
      const row = data.subfeatureInfos.find(i => i.displayLabel === name)
      return label && row ? label.labelY - row.topPx : undefined
    }
    expect(insetOf('part-exon')).toBe(0)
    expect(insetOf('part-utr')).toBeGreaterThan(0)
  })
})

describe('the labels of one feature’s parts', () => {
  const modes: Compactness[] = ['normal', 'compact', 'superCompact']
  const cases = [
    ...modes.map(mode => ['below', mode] as const),
    ['overlay', 'normal'],
    ['overlay', 'compact'],
  ] as const
  const named = {
    labels: { name: "jexl:get(feature,'name')", description: '' },
  }

  const layout = (
    placement: string,
    mode: Compactness,
    parts = retrotransposonParts,
  ) =>
    layoutAt(
      mode,
      placement,
      intactRetrotransposon(parts),
      layoutRepeatRegion,
      named,
    )

  const context = (mode: Compactness) => ({
    showLabels: true,
    showDescriptions: false,
    showSubfeatureLabels: true,
    fontSize: labelFontSize(mode),
    colors: labelColors(resolvePalette()),
  })

  const subsOf = (labels: ResolvedLabel[]) =>
    labels.flatMap(l => (l.kind === 'sub' ? [l] : []))

  const region = (
    start: number,
    end: number,
    screenStartPx: number,
    displayedRegionIndex = 0,
  ) => ({
    start,
    end,
    screenStartPx,
    screenEndPx: screenStartPx + end - start,
    displayedRegionIndex,
  })

  function drawnSubs(
    data: FeatureDataResult,
    mode: Compactness,
    regions = [region(0, 10_000, 0)],
  ) {
    const out: PlainResolvedLabel[] = []
    forEachDisplayLabel(
      regions,
      new Map(regions.map(r => [r.displayedRegionIndex, data])),
      context(mode),
      (_featureId, labels) => out.push(...subsOf(labels)),
    )
    return out
  }

  const textsOf = (labels: PlainResolvedLabel[]) =>
    labels.map(l => l.label.text).sort()

  function placedSubs(data: FeatureDataResult, mode: Compactness) {
    const out: PlainResolvedLabel[] = []
    forEachRenderedLabel(
      data,
      { start: 0, end: 10_000, screenStartPx: 0, screenEndPx: 10_000 },
      context(mode),
      (_featureId, labels) => out.push(...subsOf(labels)),
    )
    return out
  }

  const rightOf = (l: PlainResolvedLabel) =>
    l.labelX + renderedTextWidth(l.label.textWidth, l.fontSize)
  const overlap = (a: PlainResolvedLabel, b: PlainResolvedLabel) =>
    a.labelX < rightOf(b) &&
    b.labelX < rightOf(a) &&
    a.labelY < b.labelY + b.fontSize &&
    b.labelY < a.labelY + a.fontSize
  const anyOverlap = (labels: PlainResolvedLabel[]) =>
    labels.some((a, i) => labels.slice(i + 1).some(b => overlap(a, b)))

  it.each(cases)('draws no two over each other (%s, %s)', (placement, mode) => {
    const data = layout(placement, mode)
    const drawn = drawnSubs(data, mode)
    expect(anyOverlap(placedSubs(data, mode))).toBe(true)
    expect(drawn.length).toBeGreaterThan(0)
    expect(anyOverlap(drawn)).toBe(false)
  })

  it.each(modes)(
    "keeps every label of a gene's transcripts stacked over one span (%s)",
    mode => {
      const gene = mockFeature({
        type: 'gene',
        name: 'GENE1',
        start: 100,
        end: 600,
        subfeatures: ['mRNA-a', 'mRNA-b', 'mRNA-c'].map(name =>
          mockFeature({ type: 'mRNA', name, start: 100, end: 600 }),
        ),
      })
      const data = layoutAt(mode, 'below', gene, layoutSubfeatures, named)
      expect(textsOf(drawnSubs(data, mode))).toEqual([
        'mRNA-a',
        'mRNA-b',
        'mRNA-c',
      ])
    },
  )

  it('places no overlay label in superCompact, leaving nothing to cull', () => {
    expect(
      placedSubs(layout('overlay', 'superCompact'), 'superCompact'),
    ).toEqual([])
  })

  it('keeps the LTRs over the TSD overhanging one and the body containing both', () => {
    expect(textsOf(drawnSubs(layout('below', 'normal'), 'normal'))).toEqual([
      'ltr-left',
      'ltr-right',
      'tsd-right',
    ])
  })

  it.each(modes)(
    'culls siblings placed in different regions against each other (%s)',
    mode => {
      const drawn = drawnSubs(layout('below', mode), mode, [
        region(0, 880, -870, 0),
        region(880, 10_000, 10, 1),
      ])
      expect(textsOf(drawn)).toContain('ltr-right')
      expect(anyOverlap(drawn)).toBe(false)
    },
  )

  it('lets no label dropped left of the view knock out one in view', () => {
    const drawn = drawnSubs(layout('below', 'normal'), 'normal', [
      region(300, 10_000, 0),
    ])
    expect(textsOf(drawn)).toEqual(['internal', 'ltr-right', 'tsd-right'])
  })

  it('keeps a fitting LTR over a short part inside the body that overhangs it', () => {
    const parts = [
      ...retrotransposonParts,
      { type: 'RR_tract', name: 'polypurine-tract', start: 880, end: 895 },
    ]
    const kept = textsOf(drawnSubs(layout('below', 'normal', parts), 'normal'))
    expect(kept).toContain('ltr-right')
    expect(kept).not.toContain('polypurine-tract')
  })

  function expectStableUnderPan(
    placement: string,
    mode: Compactness,
    parts: typeof retrotransposonParts,
  ) {
    const data = layout(placement, mode, parts)
    const keptAt = (scrolled: number) =>
      new Set(
        drawnSubs(data, mode, [region(scrolled, 10_000, 0)]).map(
          l => l.label.text,
        ),
      )
    const unscrolled = keptAt(0)
    for (let scrolled = 0; scrolled <= 1100; scrolled += 5) {
      const kept = keptAt(scrolled)
      for (const { name, start } of parts) {
        if (start - scrolled >= LABEL_EDGE_GUTTER_PX) {
          expect([scrolled, name, kept.has(name)]).toEqual([
            scrolled,
            name,
            unscrolled.has(name),
          ])
        }
      }
    }
  }

  it.each(cases)(
    'keeps its verdict on a part whose left edge stays in view as the view pans (%s, %s)',
    (placement, mode) => {
      expectStableUnderPan(placement, mode, [
        ...retrotransposonParts,
        {
          type: 'primer_binding_site',
          name: 'primer-binding-site',
          start: 360,
          end: 378,
        },
      ])
    },
  )

  it.each(cases)(
    'keeps the verdict on a part overlapping a sibling as the view pans (%s, %s)',
    (placement, mode) => {
      expectStableUnderPan(placement, mode, [
        { type: 'repeat_fragment', name: 'fragment-a', start: 100, end: 300 },
        { type: 'repeat_fragment', name: 'fragment-b', start: 250, end: 700 },
      ])
    },
  )

  it.each(cases)(
    'keeps the verdict on a part a nested slider holds as the view pans (%s, %s)',
    (placement, mode) => {
      expectStableUnderPan(placement, mode, [
        {
          type: 'Copia_LTR_retrotransposon',
          name: 'internal',
          start: 50,
          end: 1000,
        },
        { type: 'primer_binding_site', name: 'pbs', start: 100, end: 130 },
        {
          type: 'repeat_fragment',
          name: 'tRNA-Met-motif',
          start: 120,
          end: 160,
        },
      ])
    },
  )

  it.each(cases)(
    'keeps the verdict along a chain of fitting parts as the view pans (%s, %s)',
    (placement, mode) => {
      expectStableUnderPan(placement, mode, [
        { type: 'repeat_fragment', name: 'tttt', start: 0, end: 1000 },
        { type: 'repeat_fragment', name: 'ssss', start: 100, end: 300 },
        { type: 'repeat_fragment', name: 'cccc', start: 250, end: 700 },
        { type: 'repeat_fragment', name: 'dddd', start: 600, end: 680 },
      ])
    },
  )
})
