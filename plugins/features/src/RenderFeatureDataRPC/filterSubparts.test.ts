import { SimpleFeature } from '@jbrowse/core/util'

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
        ['CDS', 100, 500],
        [utrType, 0, 100],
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

// AUGUSTUS leaves the stop codon out of its UTR rows and GENCODE counts it in
// them; neither counts it in the CDS
test.each([
  ['beside', 403],
  ['inside', 400],
  ['with no', undefined],
])('a stop codon %s a UTR row draws as coding', (_name, utrStart) => {
  const row = (type: string, start: number, end: number) => ({
    uniqueId: `${type}-${start}`,
    refName: 'chr1',
    type,
    start,
    end,
  })
  const tx = new SimpleFeature({
    ...row('transcript', 100, 500),
    strand: 1,
    subfeatures: [
      row('exon', 100, 500),
      row('CDS', 100, 400),
      row('stop_codon', 400, 403),
      ...(utrStart === undefined ? [] : [row('UTR', utrStart, 500)]),
    ],
  })
  const parts = getSubparts(tx)
  expect(parts.map(f => [f.get('start'), f.get('end')])).toEqual([
    [100, 403],
    [403, 500],
  ])
  expect(parts[0]!.get('type')).toBe('CDS')
  expect(parts[1]!.get('type')).toMatch(/UTR/)
  expect(parts.every(f => f.parent?.() === tx)).toBe(true)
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

describe('getSubparts of an mRNA whose gene holds its proteins beside it', () => {
  const row = (
    type: string,
    start: number,
    end: number,
    sub: object[] = [],
  ) => ({
    uniqueId: `${type}-${start}-${end}`,
    refName: 'chr1',
    strand: 1,
    type,
    start,
    end,
    subfeatures: sub,
  })
  const protein = (...spans: [number, number][]) =>
    row(
      'CDS',
      spans[0]![0],
      spans.at(-1)![1],
      spans.map(([start, end]) => row('CDS', start, end)),
    )
  const partsOf = (type: string, exons: [number, number][], cds: object[]) => {
    const gene = new SimpleFeature(
      row('gene', 0, 1000, [
        row(
          type,
          0,
          1000,
          exons.map(([start, end]) => row('exon', start, end)),
        ),
        ...cds,
      ]) as ConstructorParameters<typeof SimpleFeature>[0],
    )
    return getSubparts(gene.get('subfeatures')![0]!)
      .map(f => [f.get('type'), f.get('start'), f.get('end')])
      .toSorted((a, b) => Number(a[1]) - Number(b[1]))
  }

  it('sets the bases no protein reads apart, overlapping proteins as one stretch', () => {
    expect(
      partsOf('mRNA', [[0, 1000]], [protein([100, 600]), protein([570, 900])]),
    ).toEqual([
      ['UTR', 0, 100],
      ['exon', 100, 900],
      ['UTR', 900, 1000],
    ])
  })

  it('sets apart what lies between two proteins, and an exon neither reads', () => {
    expect(
      partsOf(
        'mRNA',
        [
          [0, 50],
          [200, 1000],
        ],
        [protein([200, 400]), protein([500, 900])],
      ),
    ).toEqual([
      ['UTR', 0, 50],
      ['exon', 200, 400],
      ['UTR', 400, 500],
      ['exon', 500, 900],
      ['UTR', 900, 1000],
    ])
  })

  it('counts no protein whose rows the exons do not hold', () => {
    expect(
      partsOf(
        'mRNA',
        [
          [0, 400],
          [600, 1000],
        ],
        [protein([100, 300], [600, 700]), protein([200, 500])],
      ),
    ).toEqual([
      ['UTR', 0, 100],
      ['exon', 100, 300],
      ['UTR', 300, 400],
      ['exon', 600, 700],
      ['UTR', 700, 1000],
    ])
  })

  it("counts a protein's stop codon, which a GTF writes apart", () => {
    const cds = row('CDS', 100, 603, [
      row('CDS', 100, 600),
      row('stop_codon', 600, 603),
    ])
    expect(partsOf('mRNA', [[0, 1000]], [cds])).toEqual([
      ['UTR', 0, 100],
      ['exon', 100, 603],
      ['UTR', 603, 1000],
    ])
  })

  it('keeps the attributes of the exon each piece was cut from', () => {
    const gene = new SimpleFeature({
      ...row('gene', 0, 1000, [
        row('mRNA', 0, 1000, [
          { ...row('exon', 0, 1000), itemRgb: '255,0,0', gene: 'M2' },
        ]),
        protein([100, 900]),
      ]),
    } as ConstructorParameters<typeof SimpleFeature>[0])
    const [mrna] = gene.get('subfeatures')!
    const parts = getSubparts(mrna!)
    expect(
      parts.map(f => [f.get('type'), f.get('itemRgb'), f.get('gene')]),
    ).toEqual([
      ['exon', '255,0,0', 'M2'],
      ['UTR', '255,0,0', 'M2'],
      ['UTR', '255,0,0', 'M2'],
    ])
    expect(new Set(parts.map(f => f.id())).size).toBe(3)
    expect(parts.every(f => f.parent?.() === mrna)).toBe(true)
  })

  it('leaves a non-coding RNA beside a protein whole', () => {
    expect(partsOf('lnc_RNA', [[0, 1000]], [protein([100, 600])])).toEqual([
      ['exon', 0, 1000],
    ])
  })
})
