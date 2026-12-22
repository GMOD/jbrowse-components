import { getSubparts } from './filterSubparts.ts'

import type { Feature } from '@jbrowse/core/util'

function mockFeature(opts: {
  type: string
  start: number
  end: number
  strand?: number
  refName?: string
  subfeatures?: ReturnType<typeof mockFeature>[]
}): Feature {
  const {
    type,
    start,
    end,
    strand = 1,
    refName = 'chr1',
    subfeatures = [],
  } = opts
  const f = {
    get: (key: string) => {
      const map: Record<string, unknown> = {
        type,
        start,
        end,
        strand,
        refName,
        subfeatures,
      }
      return map[key]
    },
    id: () => `${type}-${start}-${end}`,
    parent: () => undefined,
  }
  return f as unknown as Feature
}

function typesOf(feats: Feature[]) {
  return feats.map(f => f.get('type')).sort()
}

// exon spanning the CDS with no explicit UTR features: the UTR regions are
// implied from the exon/CDS difference.
function transcript(type: string, cdsType = 'CDS') {
  return mockFeature({
    type,
    start: 100,
    end: 500,
    subfeatures: [
      mockFeature({ type: 'exon', start: 100, end: 500 }),
      mockFeature({ type: cdsType, start: 200, end: 400 }),
    ],
  })
}

describe('getSubparts implied UTRs', () => {
  it.each(["5'UTR", 'untranslated_region'])(
    'keeps a UTR row a file spells %s, which the implied fill counts as covered',
    utrType => {
      const parts = getSubparts(
        mockFeature({
          type: 'mRNA',
          start: 0,
          end: 500,
          subfeatures: [
            mockFeature({ type: 'exon', start: 0, end: 500 }),
            mockFeature({ type: utrType, start: 0, end: 100 }),
            mockFeature({ type: 'CDS', start: 100, end: 500 }),
          ],
        }),
      )
      expect(
        parts.map(f => [f.get('type'), f.get('start'), f.get('end')]),
      ).toEqual([
        [utrType, 0, 100],
        ['CDS', 100, 500],
      ])
    },
  )

  it('implies UTRs for mRNA', () => {
    expect(typesOf(getSubparts(transcript('mRNA')))).toEqual([
      'CDS',
      'five_prime_UTR',
      'three_prime_UTR',
    ])
  })

  it('implies UTRs for primary_transcript (was previously skipped)', () => {
    expect(typesOf(getSubparts(transcript('primary_transcript')))).toEqual([
      'CDS',
      'five_prime_UTR',
      'three_prime_UTR',
    ])
  })

  it('implies UTRs around a lowercase cds', () => {
    expect(typesOf(getSubparts(transcript('mRNA', 'cds')))).toEqual([
      'cds',
      'five_prime_UTR',
      'three_prime_UTR',
    ])
  })

  it('flips 5p/3p assignment on the minus strand', () => {
    const minus = mockFeature({
      type: 'mRNA',
      start: 100,
      end: 500,
      strand: -1,
      subfeatures: [
        mockFeature({ type: 'exon', start: 100, end: 500, strand: -1 }),
        mockFeature({ type: 'CDS', start: 200, end: 400, strand: -1 }),
      ],
    })
    const result = getSubparts(minus)
    const left = result.find(f => f.get('start') === 100)
    const right = result.find(f => f.get('end') === 500)
    // upstream (left) on the minus strand is the 3' end
    expect(left!.get('type')).toBe('three_prime_UTR')
    expect(right!.get('type')).toBe('five_prime_UTR')
  })

  it('implies UTRs structurally regardless of feature type', () => {
    // UTR synthesis is structural rather than type-gated, so even a bare `gene`
    // with direct exon+CDS children gets implied UTRs.
    expect(typesOf(getSubparts(transcript('gene')))).toEqual([
      'CDS',
      'five_prime_UTR',
      'three_prime_UTR',
    ])
  })

  it('keeps explicit UTRs and does not synthesize duplicates', () => {
    const tx = mockFeature({
      type: 'mRNA',
      start: 100,
      end: 500,
      subfeatures: [
        mockFeature({ type: 'five_prime_UTR', start: 100, end: 200 }),
        mockFeature({ type: 'CDS', start: 200, end: 400 }),
        mockFeature({ type: 'three_prime_UTR', start: 400, end: 500 }),
      ],
    })
    expect(typesOf(getSubparts(tx))).toEqual([
      'CDS',
      'five_prime_UTR',
      'three_prime_UTR',
    ])
  })

  it('implies UTRs from parent bounds for a CDS-only transcript (no exons)', () => {
    // No exon subfeatures: parent transcript bounds are the only evidence for
    // coding overhang, so UTRs are implied from parentStart/parentEnd.
    const cdsOnly = mockFeature({
      type: 'mRNA',
      start: 100,
      end: 500,
      subfeatures: [mockFeature({ type: 'CDS', start: 200, end: 400 })],
    })
    expect(typesOf(getSubparts(cdsOnly))).toEqual([
      'CDS',
      'five_prime_UTR',
      'three_prime_UTR',
    ])
  })

  it('does not invent parent-bounds UTRs when exons exist but do not overhang the CDS', () => {
    // Exon exactly equals the CDS while the mRNA bounds are wider — malformed but
    // real GFF. Exons are the authority, so the parent overhang must not become
    // a UTR over untranscribed sequence.
    const tightExon = mockFeature({
      type: 'mRNA',
      start: 100,
      end: 500,
      subfeatures: [
        mockFeature({ type: 'exon', start: 200, end: 400 }),
        mockFeature({ type: 'CDS', start: 200, end: 400 }),
      ],
    })
    expect(typesOf(getSubparts(tightExon))).toEqual(['CDS'])
  })

  it('gives synthesized UTRs the transcript as their parent', () => {
    // `feature.parent.x` is how a callback reaches a per-transcript attribute
    // from the box it paints; without the handle a UTR answers undefined and
    // comes out the default color beside exons that took the callback's
    const tx = transcript('mRNA')
    const utrs = getSubparts(tx).filter(f =>
      String(f.get('type')).endsWith('UTR'),
    )
    expect(utrs).toHaveLength(2)
    for (const utr of utrs) {
      expect(utr.parent!()).toBe(tx)
    }
  })

  it('does not duplicate explicit UTRs with implied ones', () => {
    // Without the !hasUTRs guard a transcript with explicit UTRs and no exon
    // subfeatures gets a second, parent-derived set on top of the real ones.
    const tx = mockFeature({
      type: 'mRNA',
      start: 100,
      end: 500,
      subfeatures: [
        mockFeature({ type: 'five_prime_UTR', start: 100, end: 200 }),
        mockFeature({ type: 'CDS', start: 200, end: 400 }),
        mockFeature({ type: 'three_prime_UTR', start: 400, end: 500 }),
      ],
    })
    expect(typesOf(getSubparts(tx))).toEqual([
      'CDS',
      'five_prime_UTR',
      'three_prime_UTR',
    ])
  })
})

describe('getSubparts of a feature with no coding rows', () => {
  const partsOf = (type: string, ...types: string[]) =>
    typesOf(
      getSubparts(
        mockFeature({
          type,
          start: 0,
          end: 500,
          subfeatures: types.map((t, i) =>
            mockFeature({ type: t, start: i * 100, end: i * 100 + 100 }),
          ),
        }),
      ),
    )

  it('is every row it carries, but no intron', () => {
    expect(partsOf('match', 'match_part', 'match_part')).toEqual([
      'match_part',
      'match_part',
    ])
    expect(partsOf('mRNA', 'five_prime_UTR', 'three_prime_UTR')).toEqual([
      'five_prime_UTR',
      'three_prime_UTR',
    ])
    expect(partsOf('ncRNA', 'exon', 'intron', 'exon')).toEqual(['exon', 'exon'])
  })

  it('is the feature itself where no part of it draws a box', () => {
    expect(partsOf('CDS', 'mat_peptide', 'mat_peptide')).toEqual(['CDS'])
    expect(partsOf('ncRNA', 'intron')).toEqual(['ncRNA'])
    expect(partsOf('tRNA')).toEqual(['tRNA'])
  })
})

test('two implied UTR pieces cut from one exon side take distinct ids', () => {
  const tx = mockFeature({
    type: 'mRNA',
    start: 100,
    end: 500,
    subfeatures: [
      mockFeature({ type: 'exon', start: 100, end: 500 }),
      mockFeature({ type: 'five_prime_UTR', start: 150, end: 200 }),
      mockFeature({ type: 'CDS', start: 300, end: 400 }),
    ],
  })
  const ids = getSubparts(tx)
    .filter(f => f.get('type') === 'five_prime_UTR')
    .map(f => f.id())
  expect(ids).toHaveLength(3)
  expect(new Set(ids).size).toBe(3)
})
