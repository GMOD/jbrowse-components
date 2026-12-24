import { convertCodingSequenceToPeptides } from '../../util/convertCodingSequenceToPeptides.ts'
import { getGeneticCode } from '../../util/geneticCodes.ts'
import {
  filterSuccessiveElementsWithSameStartAndEndCoord,
  getSequenceData,
} from './getSequenceData.ts'

import type { SimpleFeatureSerializedNoId } from '../../util/index.ts'
import type { Feat } from './types.ts'

const row = (type: string, start: number, end: number) => ({
  type,
  start,
  end,
  refName: 'NC_045512.2',
})
const product = (start: number, end: number) =>
  row('mature_protein_region_of_CDS', start, end)

function cdsBlocks(subfeatures: SimpleFeatureSerializedNoId[]) {
  return getSequenceData({
    feature: {
      uniqueId: 'pp',
      refName: 'NC_045512.2',
      type: 'CDS',
      start: 100,
      end: 160,
      strand: 1,
      subfeatures,
    },
    sequence: { seq: 'A'.repeat(60) },
    revcomp: false,
  }).cds.map(c => [c.start, c.end])
}

describe('getSequenceData for a polyprotein CDS', () => {
  // dengue's NC_001474.2 nests its capsid in the anchored capsid, and each of
  // pr and M in the membrane precursor
  it('reads the CDS, not the nested and overlapping products it is cut into', () => {
    expect(
      cdsBlocks([
        product(100, 130),
        product(100, 124),
        product(130, 157),
        product(130, 142),
        product(142, 157),
      ]),
    ).toEqual([[0, 60]])
  })

  // @gmod/gff-nostream folds SARS-CoV-2 ORF1ab into one CDS carrying a CDS row per
  // reading frame, overlapping by the slipped base, beside its products.
  it('stitches the reading frames of a frameshift polyprotein, not its products', () => {
    expect(
      cdsBlocks([
        row('CDS', 100, 130),
        row('CDS', 129, 160),
        product(100, 130),
        product(129, 157),
      ]),
    ).toEqual([
      [0, 30],
      [29, 60],
    ])
  })
})

describe('getSequenceData for a cleavage product', () => {
  it('reads the whole product in the frame its phase states', () => {
    const { cds } = getSequenceData({
      feature: { ...product(100, 131), uniqueId: 'p', phase: 1 },
      sequence: { seq: 'A'.repeat(31) },
      revcomp: false,
    })
    expect(cds).toMatchObject([{ start: 0, end: 31, phase: 1 }])
  })
})

describe('getSequenceData for a CDS with no child rows', () => {
  it('reads the whole CDS as one coding block', () => {
    expect(cdsBlocks([])).toEqual([[0, 60]])
  })

  it.each([
    [1, 'GGATGAAATAA'],
    [-1, 'TTATTTCATCC'],
  ])('translates in the frame its phase states (strand %i)', (strand, seq) => {
    const { cds, seq: stranded } = getSequenceData({
      feature: {
        uniqueId: 'segment',
        refName: 'ctgA',
        type: 'CDS',
        start: 100,
        end: 111,
        strand,
        phase: 2,
      },
      sequence: { seq },
      revcomp: false,
    })
    expect(
      convertCodingSequenceToPeptides({
        cds,
        sequence: stranded,
        codonTable: getGeneticCode(1).codonTable,
      }),
    ).toBe('&MK*')
  })
})

describe('filterSuccessiveElementsWithSameStartAndEndCoord', () => {
  test('removes immediately successive duplicates', () => {
    const input: Feat[] = [
      { start: 10, end: 20 },
      { start: 10, end: 20 },
      { start: 30, end: 40 },
    ]
    expect(
      filterSuccessiveElementsWithSameStartAndEndCoord(input),
    ).toStrictEqual([
      { start: 10, end: 20 },
      { start: 30, end: 40 },
    ])
  })

  test('keeps non-successive duplicates', () => {
    const input: Feat[] = [
      { start: 10, end: 20 },
      { start: 30, end: 40 },
      { start: 10, end: 20 },
    ]
    expect(
      filterSuccessiveElementsWithSameStartAndEndCoord(input),
    ).toHaveLength(3)
  })

  test('empty list returns empty list', () => {
    expect(filterSuccessiveElementsWithSameStartAndEndCoord([])).toStrictEqual(
      [],
    )
  })
})
