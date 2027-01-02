import { featureInfoOf } from '../../shared/cellData.fixture.ts'
import { buildRecordHit, buildVariantHit, cellHit } from './buildVariantHit.ts'
import { getTooltipRows } from './getTooltipRows.ts'

import type { VariantFeatureInfo } from '../../shared/types.ts'

// A monomorphic record spells its ALT column '.', which @gmod/vcf parses to
// `undefined` rather than a list. Such a site still ships: it has called alleles
// (all reference), so the filter chokepoint keeps it, and a reference cell is
// drawn for it — always in columns, and in the genomic layout whenever "Show
// reference alleles" is on. Hovering that cell used to throw on `info.alt.length`,
// so `VariantFeatureInfo.alt` has to be normalized to `[]` by the producers.
test('a site with no ALT alleles builds a tooltip instead of throwing', () => {
  const info: VariantFeatureInfo = {
    featureId: 'mono1',
    ref: 'A',
    alt: [],
    name: 'mono1',
    description: 'no alternative alleles',
    length: 1,
    insertedBp: [],
    type: 'remark',
    failedFilter: '',
    svType: '',
    parts: [],
    svAlleles: [],
    altOrder: ['1'],
    alleleBp: [],
    tooltip: '',
    groupKey: '',
    labelName: '',
    labelDescription: '',
    genotypeCodes: new Uint32Array(),
  }
  const fields = buildVariantHit({
    info,
    genotype: '0|0',
    sampleName: 'HG001',
    name: 'HG001',
    insertedBp: 0,
  })
  expect(fields.description).toBe('no alternative alleles')
  expect(fields.alleles).toBe('ref(A)|ref(A)')
})

describe('a genotype hit', () => {
  const info: VariantFeatureInfo = {
    featureId: 'rs123',
    ref: 'A',
    alt: ['T', 'G', 'C'],
    name: 'rs123',
    description: 'SNV',
    length: 1,
    insertedBp: [],
    type: 'SNV',
    failedFilter: '',
    svType: '',
    parts: [],
    svAlleles: [],
    altOrder: ['1'],
    alleleBp: [],
    tooltip: '',
    groupKey: '',
    labelName: '',
    labelDescription: '',
    genotypeCodes: new Uint32Array(),
  }
  const hit = (over: Partial<VariantFeatureInfo>, insertedBp = 0) =>
    buildVariantHit({
      info: { ...info, ...over },
      genotype: '0|1',
      sampleName: 'HG001',
      name: 'HG001',
      insertedBp,
    })

  test('summarizes multiple ALTs, whose colors stop being decodable', () => {
    expect(hit({}).description).toBe('multiple ALT alleles')
  })

  test('names the genotype and the record in the tooltip rows', () => {
    const rows = getTooltipRows(hit({ alt: ['T'] }))
    expect(rows.map(r => r.key)).toEqual(
      expect.arrayContaining(['featureName', 'genotype', 'alleles']),
    )
  })

  test('an insertion reports the bp this cell carries, none for a reference cell', () => {
    expect(hit({ alt: ['T'], insertedBp: [42] }, 42).insertion).toBe('42bp')
    expect(hit({ alt: ['T'], insertedBp: [42] }, 0).insertion).toBe('')
  })
})

describe('a cell hit', () => {
  // HG001 carries a 42bp insertion, HG002 is reference; HG003 is drawn but
  // absent from the payload's samples
  const info: VariantFeatureInfo = {
    featureId: 'ins1',
    ref: 'A',
    alt: ['AT'],
    name: 'ins1',
    description: 'insertion',
    length: 1,
    insertedBp: [42],
    type: 'indel',
    failedFilter: '',
    svType: '',
    parts: [],
    svAlleles: [],
    altOrder: ['1'],
    alleleBp: [],
    tooltip: '',
    groupKey: '',
    labelName: '',
    labelDescription: '',
    genotypeCodes: Uint32Array.from([1, 2]),
  }
  const drawnRows = ['HG001', 'HG002', 'HG003'].map(sampleName => ({
    sampleName,
    name: sampleName,
  }))
  const at = (rowIndex: number) =>
    cellHit({
      drawnRows,
      genotypeDict: ['0|1', '0|0'],
      sampleIndex: new Map([
        ['HG001', 0],
        ['HG002', 1],
      ]),
      info,
      rowIndex,
    })

  test('an alt cell reports the inserted bp, a reference cell none', () => {
    expect(at(0)).toMatchObject({ genotype: '0|1', insertion: '42bp' })
    expect(at(1)).toMatchObject({ genotype: '0|0', insertion: '' })
  })

  test('a row not drawn, or outside the payload, names no cell', () => {
    expect(at(3)).toBeUndefined()
    expect(at(2)).toBeUndefined()
  })

  // A>T, and two insertions
  test.each([
    ['1/1', undefined, ''],
    ['0/2', undefined, '42bp'],
    ['2|3', undefined, '500bp'],
    ['3/.', undefined, '500bp'],
    ['2|3', 0, '42bp'],
    ['2|3', 1, '500bp'],
    ['1|3', 0, ''],
    ['3', 0, '500bp'],
    ['2/3', 0, ''],
    ['0/2|3', 1, ''],
  ])(
    'at a multiallelic site %s on haplotype %s inserts "%s"',
    (genotype, HP, insertion) => {
      const hit = cellHit({
        drawnRows: [{ sampleName: 'HG001', name: 'HG001', HP }],
        genotypeDict: [genotype],
        sampleIndex: new Map([['HG001', 0]]),
        info: {
          ...info,
          alt: ['T', `A${'C'.repeat(42)}`, `A${'C'.repeat(500)}`],
          insertedBp: [0, 42, 500],
          genotypeCodes: Uint32Array.of(1),
        },
        rowIndex: 0,
      })
      expect(hit!.insertion).toBe(insertion)
    },
  )
})

describe('a records-band hit', () => {
  const info: VariantFeatureInfo = {
    featureId: 'rs123',
    ref: 'A',
    alt: ['T', 'G', 'C'],
    name: 'rs123',
    description: 'SNV',
    length: 1,
    insertedBp: [42],
    type: 'SNV',
    failedFilter: '',
    svType: '',
    parts: [],
    svAlleles: [],
    altOrder: ['1'],
    alleleBp: [],
    tooltip: '',
    groupKey: '',
    labelName: '',
    labelDescription: '',
    genotypeCodes: new Uint32Array(),
  }

  // the description already spells REF and ALT, and a one-base span says
  // nothing the insertion row does not
  test('reports the record, with no genotype, sample, alleles or 1bp span', () => {
    expect(getTooltipRows(buildRecordHit({ info, featureId: 'v0' }))).toEqual([
      { key: 'featureName', label: 'Name', value: 'rs123' },
      { key: 'insertion', label: 'Insertion', value: '42bp' },
      { key: 'description', label: 'Description', value: 'SNV' },
    ])
  })
  test('an SV record names its class and size, not its alleles', () => {
    const rows = getTooltipRows(
      buildRecordHit({
        info: {
          ...info,
          ref: 'A'.repeat(1926),
          alt: ['A'],
          svType: 'DEL',
          description: '<DEL> 1.93Kbp',
          length: 1926,
          insertedBp: [],
        },
        featureId: 'v0',
      }),
    )
    expect(rows.map(r => r.key)).toEqual([
      'featureName',
      'length',
      'description',
    ])
  })
})

test('a failed filter shows on the record and its cells, a pass on neither', () => {
  const failed = featureInfoOf('v1', { failedFilter: 'ManualLQ' })
  const cell = { genotype: '0/1', sampleName: 'S0', name: 'S0', insertedBp: 0 }
  const row = expect.objectContaining({
    label: 'Failed filter',
    value: 'ManualLQ',
  })
  expect(
    getTooltipRows(buildVariantHit({ info: failed, ...cell })),
  ).toContainEqual(row)
  expect(
    getTooltipRows(buildRecordHit({ info: failed, featureId: 'v1' })),
  ).toContainEqual(row)
  expect(
    getTooltipRows(buildVariantHit({ info: featureInfoOf('v1'), ...cell })).map(
      r => r.label,
    ),
  ).not.toContain('Failed filter')
})
