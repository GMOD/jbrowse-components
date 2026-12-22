import {
  anyIsoformsHidden,
  isoformPickEntries,
  tallyIsoformPicks,
} from './isoformPicks.ts'

const gene = (canonicalTag?: string) => ({ canonicalTag })

describe('tallyIsoformPicks', () => {
  it('counts each gene under the rule that picked it', () => {
    expect(
      tallyIsoformPicks([
        gene('MANE Select'),
        gene('MANE Select'),
        gene('RefSeq Select'),
        gene(),
      ]),
    ).toEqual({
      byTag: { 'MANE Select': 2, 'RefSeq Select': 1 },
      byLength: 1,
    })
  })

  // NCBI's GFF3 writes `tag=MANE Select`, GENCODE's `tag=MANE_Select`, and
  // split apart they split the chip's majority.
  it('counts the two spellings of a tag as one rule', () => {
    expect(
      tallyIsoformPicks([
        gene('MANE Select'),
        gene('MANE_Select'),
        gene('Ensembl_canonical'),
      ]),
    ).toEqual({
      byTag: { 'MANE Select': 2, 'Ensembl canonical': 1 },
      byLength: 0,
    })
  })
})

describe('isoformPickEntries', () => {
  it('reads commonest first, with the length fallback last', () => {
    expect(
      isoformPickEntries({
        byTag: { 'RefSeq Select': 3, 'MANE Select': 9 },
        byLength: 40,
      }),
    ).toEqual([
      ['MANE Select', 9],
      ['RefSeq Select', 3],
      ['longest coding', 40],
    ])
  })

  // otherwise panning between two equally common tags swaps the chip's word
  it('breaks a tie by name', () => {
    expect(
      isoformPickEntries({
        byTag: { 'RefSeq Select': 4, 'Ensembl canonical': 4 },
        byLength: 0,
      }).map(([rule]) => rule),
    ).toEqual(['Ensembl canonical', 'RefSeq Select'])
  })
})

describe('anyIsoformsHidden', () => {
  it('is false only when no rule picked anything', () => {
    expect(anyIsoformsHidden({ byTag: {}, byLength: 0 })).toBe(false)
    expect(anyIsoformsHidden(undefined)).toBe(false)
    expect(anyIsoformsHidden({ byTag: {}, byLength: 1 })).toBe(true)
    expect(
      anyIsoformsHidden({ byTag: { 'MANE Select': 1 }, byLength: 0 }),
    ).toBe(true)
  })
})
