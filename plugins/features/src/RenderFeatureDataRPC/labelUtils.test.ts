import { fieldReader } from '@jbrowse/core/util/fieldReader'
import createJexlInstance from '@jbrowse/core/util/jexl'
import { stringToJexlExpression } from '@jbrowse/core/util/jexlStrings'
import SimpleFeature, {
  buildJexlContext,
} from '@jbrowse/core/util/simpleFeature'

import {
  FEATURE_DESCRIPTION_FIELD,
  FEATURE_NAME_FIELD,
} from './featureNameField.ts'
import { DEFAULT_TOOLTIP } from './featureTooltip.ts'
import {
  getFeatureName,
  productLabelText,
  readFeatureLabels,
  reservesBelowLabelRow,
  subfeatureLabelPlacement,
  subfeatureLabelText,
} from './labelUtils.ts'
import { mockDisplayConfig } from './testUtils.ts'

import type { GlyphType } from './types.ts'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'

function createMockFeature(name: string, id = 'feat-1') {
  return {
    get: (key: string) => {
      if (key === 'name') {
        return name
      }
      if (key === 'id') {
        return id
      }
      return ''
    },
    id: () => id,
  } as any
}

function featureWith(values: Record<string, unknown>) {
  return {
    get: (key: string) => values[key],
    id: () => 'x',
  } as any
}

describe('getFeatureName', () => {
  it('joins a multi-valued (array) name into a string', () => {
    expect(getFeatureName(featureWith({ name: ['BRCA1', 'alias2'] }))).toBe(
      'BRCA1,alias2',
    )
  })

  it('falls back to id when name is empty', () => {
    expect(getFeatureName(featureWith({ name: '', id: 'feat-9' }))).toBe(
      'feat-9',
    )
  })

  it('returns undefined when name and id are both absent', () => {
    expect(getFeatureName(featureWith({}))).toBe(undefined)
  })
})

describe('readFeatureLabels', () => {
  const feature = createMockFeature('GENE')
  const jexl = createJexlInstance()

  const labelled = (labels: { name?: string; description?: string }) =>
    mockDisplayConfig({ labels: { name: '', description: '', ...labels } })

  it('joins a multi-valued (array) description into a single string', () => {
    // RefSeq GFFs with unescaped commas in a description get parsed into an
    // array of values; the label must still be a string.
    const note = ['microRNAs are short', ' which are cleaved']
    expect(
      readFeatureLabels(
        labelled({ description: 'note' }),
        featureWith({ note }),
        jexl,
      ).description,
    ).toBe('microRNAs are short, which are cleaved')
  })

  it('reads a plain string as the field of that name', () => {
    const gene = featureWith({ gene_name: 'BRCA1', note: 'A gene' })
    expect(
      readFeatureLabels(
        labelled({ name: 'gene_name', description: 'note' }),
        gene,
        jexl,
      ),
    ).toEqual({ name: 'BRCA1', description: 'A gene' })
  })

  it('drops a description that repeats the name', () => {
    const enhancer = featureWith({ note: 'H3K4me1 hESC enhancer' })
    expect(
      readFeatureLabels(
        labelled({
          name: `jexl:get(feature,'name')||get(feature,'note')`,
          description: FEATURE_DESCRIPTION_FIELD,
        }),
        enhancer,
        jexl,
      ),
    ).toEqual({ name: 'H3K4me1 hESC enhancer', description: undefined })
  })

  it.each([
    [
      { product: 'DNA polymerase III subunit alpha' },
      'DNA polymerase III subunit alpha',
    ],
    [{ product: 'chaperone', note: 'heat shock' }, 'heat shock'],
    [{ product: 'chaperone', description: 'HSP70 family' }, 'HSP70 family'],
  ])('the default description falls back to product: %o', (data, expected) => {
    const cds = featureWith({ type: 'CDS', name: 'dnaE', ...data })
    expect(
      readFeatureLabels(
        labelled({
          name: FEATURE_NAME_FIELD,
          description: FEATURE_DESCRIPTION_FIELD,
        }),
        cds,
        jexl,
      ).description,
    ).toBe(expected)
  })

  it('reads a dotted path into a structured field', () => {
    const variant = featureWith({ INFO: { SVTYPE: ['DEL'] } })
    expect(
      readFeatureLabels(labelled({ name: 'INFO.SVTYPE' }), variant, jexl).name,
    ).toBe('DEL')
  })

  it('draws no label for a field the feature lacks', () => {
    expect(
      readFeatureLabels(labelled({ name: 'gene_name' }), feature, jexl).name,
    ).toBe(undefined)
  })

  it('draws no label for an empty field, the off spelling', () => {
    expect(readFeatureLabels(mockDisplayConfig(), feature, jexl)).toEqual({
      name: undefined,
      description: undefined,
    })
  })

  it('draws no label for an expression that does not compile or throws', () => {
    expect(
      readFeatureLabels(
        labelled({ name: 'jexl:get(feature,', description: 'jexl:nope(1)' }),
        feature,
        jexl,
      ),
    ).toEqual({ name: undefined, description: undefined })
  })

  it('evaluates a jexl labels.name against the feature', () => {
    const config = mockDisplayConfig()
    config.labels.name = `jexl:get(feature,'name')`
    expect(readFeatureLabels(config, feature, jexl).name).toBe('GENE')
  })

  it('resolves a plugin-registered jexl function in labels.name when the instance is passed', () => {
    // The expression string is unique, so stringToJexlExpression's compilation
    // cache binds it to this instance.
    const pluginJexl = createJexlInstance()
    pluginJexl.addFunction('shoutLabelUnique', (s: string) => `${s}!`)
    const config = mockDisplayConfig()
    config.labels.name = `jexl:shoutLabelUnique(get(feature,'name'))`
    expect(readFeatureLabels(config, feature, pluginJexl).name).toBe('GENE!')
  })
})

// The row is COUNTED here, not sized: its height is the display mode's label
// font size and the worker is mode-agnostic.
describe('reservesBelowLabelRow', () => {
  const ask = (
    feature: unknown,
    subfeatureLabels: string,
    glyphType: GlyphType = 'ProcessedTranscript',
    config?: Record<string, unknown>,
    jexl?: JexlInstance,
  ) =>
    reservesBelowLabelRow({
      feature: feature as any,
      config: mockDisplayConfig({ subfeatureLabels, ...config } as any),
      glyphType,
      jexl,
    })

  // No name and no id: getFeatureName falls back to the id, so an id-bearing
  // fixture would reserve either way and hide the divergence.
  const productOnly = (product?: string) =>
    ({
      get: (key: string) => (key === 'product' ? product : undefined),
      id: () => '',
    }) as any

  const NAME_FROM_PRODUCT = {
    subfeatureLabelField: "jexl:get(feature,'product')",
  }

  // The label that draws comes from the `labels.subfeatures.field` slot, so the
  // reservation has to ask the same thing.
  it('reserves off the labels.subfeatures.field slot, not the raw name', () => {
    const jexl = createJexlInstance()
    const feature = productOnly('nsp5')
    expect(
      ask(feature, 'below', 'ProcessedTranscript', NAME_FROM_PRODUCT, jexl),
    ).toBe(true)
    // the emitted label is that same string, which is what makes the row the
    // right size
    expect(
      subfeatureLabelText(
        feature,
        mockDisplayConfig(NAME_FROM_PRODUCT as any),
        jexl,
      ),
    ).toBe('nsp5')
  })

  // The converse, so a widened read cannot pass by reserving for everything.
  it('does not reserve when the slot resolves to nothing either', () => {
    const jexl = createJexlInstance()
    expect(
      ask(
        productOnly(undefined),
        'below',
        'ProcessedTranscript',
        NAME_FROM_PRODUCT,
        jexl,
      ),
    ).toBe(false)
  })

  it('reads a plain field with no jexl instance, as a layout test calls it', () => {
    expect(
      ask(productOnly('nsp5'), 'below', 'ProcessedTranscript', {
        subfeatureLabelField: 'product',
      }),
    ).toBe(true)
  })

  it('reserves for a named transcript child in "below" mode', () => {
    expect(ask(createMockFeature('NM_001234'), 'below')).toBe(true)
  })

  // The gate is the glyph, not the feature's type: a `lnc_RNA` isoform lands on
  // Segments and its emitter labels it exactly like an mRNA.
  it('reserves for a non-coding isoform, which draws the same label', () => {
    expect(ask(createMockFeature('XR_001234'), 'below', 'Segments')).toBe(true)
    expect(ask(createMockFeature('some-region'), 'below', 'Box')).toBe(true)
  })

  it('falls back to the feature id when the name is empty', () => {
    expect(ask(createMockFeature('', 'transcript-fallback-id'), 'below')).toBe(
      true,
    )
  })

  it('reserves nothing when there is no text to draw', () => {
    expect(ask(createMockFeature('', ''), 'below')).toBe(false)
  })

  it('reserves nothing for overlay or none — neither costs a row', () => {
    expect(ask(createMockFeature('NM_001234'), 'overlay')).toBe(false)
    expect(ask(createMockFeature('NM_001234'), 'none')).toBe(false)
  })

  // These label their CHILDREN, never themselves, so the rows belong to the
  // child layout and counting one here too would double-spend them.
  it('reserves nothing for a glyph that labels its children instead', () => {
    expect(
      ask(createMockFeature('polyprotein'), 'below', 'MatureProteinRegion'),
    ).toBe(false)
    expect(ask(createMockFeature('LTR-1'), 'below', 'RepeatRegion')).toBe(false)
  })
})

describe('subfeatureLabelPlacement', () => {
  const place = (subfeatureLabels: string, type: string) =>
    subfeatureLabelPlacement(
      mockDisplayConfig({ subfeatureLabels } as any),
      featureWith({ type }),
    )

  it('auto overlays a cleavage product and leaves a transcript unlabeled', () => {
    expect(place('auto', 'mature_protein_region_of_CDS')).toBe('overlay')
    expect(place('auto', 'mat_peptide')).toBe('overlay')
    expect(place('auto', 'mRNA')).toBe('none')
  })

  it('applies an explicit mode to every part', () => {
    expect(place('none', 'mature_protein_region_of_CDS')).toBe('none')
    expect(place('below', 'mature_protein_region_of_CDS')).toBe('below')
    expect(place('below', 'mRNA')).toBe('below')
  })
})

describe('subfeatureLabelText', () => {
  const jexl = createJexlInstance()
  const byGeneName = (subfeatureLabelField?: string) =>
    mockDisplayConfig({
      labels: { name: 'gene_name', description: '' },
      subfeatureLabelField,
    })

  // An Ensembl GTF writes gene_name on every transcript line too.
  const transcript = new SimpleFeature({
    uniqueId: 'ENST00000357654',
    refName: 'chr17',
    start: 43044294,
    end: 43125483,
    type: 'transcript',
    name: 'ENST00000357654',
    gene_name: 'BRCA1',
    transcript_name: 'BRCA1-203',
  })

  it("names a part by its own name, not the track's labels.name", () => {
    const config = byGeneName()
    expect(readFeatureLabels(config, transcript, jexl).name).toBe('BRCA1')
    expect(subfeatureLabelText(transcript, config, jexl)).toBe(
      'ENST00000357654',
    )
  })

  it('names a part by labels.subfeatures.field', () => {
    expect(
      subfeatureLabelText(transcript, byGeneName('transcript_name'), jexl),
    ).toBe('BRCA1-203')
  })

  it('reads the name, else the ID, for an empty field', () => {
    expect(subfeatureLabelText(transcript, byGeneName(''), jexl)).toBe(
      'ENST00000357654',
    )
  })

  it.each([undefined, 'transcript_name'])(
    'names a cleavage product by its product first, field %s',
    field => {
      const product = new SimpleFeature({
        uniqueId: 'id-YP_1:1..26',
        refName: 'chr',
        start: 0,
        end: 78,
        type: 'mature_protein_region_of_CDS',
        gene_name: 'POLY',
        transcript_name: 'POLY-201',
        product: 'NS1',
      })
      expect(subfeatureLabelText(product, byGeneName(field), jexl)).toBe('NS1')
    },
  )

  // The polyprotein CDS's name tells two polyproteins' products apart.
  it('names a polyprotein CDS with no product by the part field', () => {
    const cds = new SimpleFeature({
      uniqueId: 'cds-1',
      refName: 'chr',
      start: 0,
      end: 900,
      type: 'CDS',
      name: 'pp1ab',
      gene_name: 'ORF1ab',
    })
    expect(productLabelText(cds, byGeneName(), jexl)).toBe('pp1ab')
  })
})

// E. coli K-12 MG1655, NCBI RefSeq GFF3: a gene whose product sits on its one
// CDS, a gene with two children, and a human RefSeq gene with a description
const thrL = new SimpleFeature({
  uniqueId: 'gene-b0001',
  refName: 'chr',
  start: 189,
  end: 255,
  type: 'gene',
  name: 'thrL',
  gene: 'thrL',
  locus_tag: 'b0001',
  subfeatures: [
    {
      uniqueId: 'cds-NP_414542.1',
      refName: 'chr',
      start: 189,
      end: 255,
      type: 'CDS',
      name: 'NP_414542.1',
      gene: 'thrL',
      locus_tag: 'b0001',
      product: 'thr operon leader peptide',
    },
  ],
})

const twoChildren = new SimpleFeature({
  uniqueId: 'gene-2',
  refName: 'chr',
  start: 0,
  end: 900,
  type: 'gene',
  name: 'abcD',
  subfeatures: [
    { refName: 'chr', start: 0, end: 900, type: 'CDS', product: 'first' },
    { refName: 'chr', start: 0, end: 600, type: 'CDS', product: 'second' },
  ],
})

const brca1 = new SimpleFeature({
  uniqueId: 'gene15876',
  refName: 'chr17',
  start: 43044294,
  end: 43125483,
  type: 'gene',
  name: 'BRCA1',
  description: 'BRCA1 DNA repair associated',
  subfeatures: [
    {
      refName: 'chr17',
      start: 43044294,
      end: 43125483,
      type: 'mRNA',
      name: 'NM_007294.3',
      product: 'BRCA1 DNA repair associated, transcript variant 1',
    },
  ],
})

const mRNAChain = new SimpleFeature({
  uniqueId: 'gene-3',
  refName: 'chr',
  start: 0,
  end: 900,
  type: 'gene',
  name: 'xyzA',
  subfeatures: [
    {
      refName: 'chr',
      start: 0,
      end: 900,
      type: 'mRNA',
      subfeatures: [
        { refName: 'chr', start: 0, end: 900, type: 'CDS', product: 'deep' },
      ],
    },
  ],
})

describe('the default description reads down a line of only children', () => {
  const jexl = createJexlInstance()

  it.each([
    ['a gene its one CDS', thrL, 'thr operon leader peptide'],
    ['a gene through one mRNA its one CDS', mRNAChain, 'deep'],
    ['a gene with two children nothing', twoChildren, undefined],
    ['a gene with a description its own', brca1, 'BRCA1 DNA repair associated'],
  ])('%s', (_, feature, expected) => {
    const config = mockDisplayConfig({
      labels: {
        name: FEATURE_NAME_FIELD,
        description: FEATURE_DESCRIPTION_FIELD,
      },
    })
    expect(readFeatureLabels(config, feature, jexl).description).toBe(expected)
    expect(fieldReader(FEATURE_DESCRIPTION_FIELD, undefined)(feature)).toBe(
      expected,
    )
    expect(
      stringToJexlExpression(FEATURE_DESCRIPTION_FIELD, jexl).eval(
        buildJexlContext({ feature }),
      ),
    ).toBe(expected)
  })
})

describe('the default label and tooltip fields', () => {
  it.each([FEATURE_NAME_FIELD, FEATURE_DESCRIPTION_FIELD, DEFAULT_TOOLTIP])(
    'read natively, with no jexl instance: %s',
    field => {
      expect(() => fieldReader(field, undefined)).not.toThrow()
    },
  )
})
