import SimpleFeature from './simpleFeature.ts'
import {
  codingBounds,
  codingRows,
  impliedUTRs,
  isUTR,
  spanOf,
  transcribedSpans,
  utrsPastStopCodon,
} from './transcriptGeometry.ts'

function transcript(
  subs: { type: string; start: number; end: number }[],
  { type = 'mRNA', start = 100, end = 500, strand = 1 } = {},
) {
  return new SimpleFeature({
    uniqueId: 'tx',
    refName: 'chr1',
    type,
    start,
    end,
    strand,
    subfeatures: subs.map((s, i) => ({
      ...s,
      refName: 'chr1',
      uniqueId: `sub${i}`,
    })),
  })
}

const spans = (tx: SimpleFeature) =>
  impliedUTRs(tx).map(u => [u.start, u.end, u.type, u.source.id()])

test('each exon gives up its overhang past the outer CDS bounds', () => {
  expect(
    spans(
      transcript([
        { type: 'exon', start: 100, end: 160 },
        { type: 'exon', start: 300, end: 400 },
        { type: 'CDS', start: 140, end: 160 },
        { type: 'CDS', start: 300, end: 380 },
      ]),
    ),
  ).toEqual([
    [100, 140, 'five_prime_UTR', 'sub0'],
    [380, 400, 'three_prime_UTR', 'sub1'],
  ])
})

test('with no exons the transcript bounds are the evidence, at the ends only', () => {
  expect(
    spans(
      transcript(
        [
          { type: 'CDS', start: 120, end: 150 },
          { type: 'CDS', start: 170, end: 200 },
        ],
        { start: 80, end: 240 },
      ),
    ),
  ).toEqual([
    [80, 120, 'five_prime_UTR', 'tx'],
    [200, 240, 'three_prime_UTR', 'tx'],
  ])
})

test('the minus strand names the left end three prime', () => {
  expect(
    spans(
      transcript(
        [
          { type: 'exon', start: 100, end: 500 },
          { type: 'CDS', start: 200, end: 400 },
        ],
        { strand: -1 },
      ),
    ).map(u => u[2]),
  ).toEqual(['three_prime_UTR', 'five_prime_UTR'])
})

test('a side a UTR row covers implies nothing, and the other side still fills', () => {
  expect(
    spans(
      transcript([
        { type: 'five_prime_UTR', start: 100, end: 200 },
        { type: 'CDS', start: 200, end: 400 },
        { type: 'exon', start: 100, end: 500 },
      ]),
    ),
  ).toEqual([[400, 500, 'three_prime_UTR', 'sub2']])
})

test('with no exons, the uncovered end fills from the transcript bounds', () => {
  expect(
    spans(
      transcript(
        [
          { type: 'five_prime_UTR', start: 0, end: 50 },
          { type: 'CDS', start: 50, end: 100 },
          { type: 'CDS', start: 400, end: 450 },
        ],
        { start: 0, end: 500 },
      ),
    ),
  ).toEqual([[450, 500, 'three_prime_UTR', 'tx']])
})

test('a transcript naming both UTRs implies none', () => {
  expect(
    spans(
      transcript([
        { type: 'five_prime_UTR', start: 100, end: 200 },
        { type: 'CDS', start: 200, end: 400 },
        { type: 'three_prime_UTR', start: 400, end: 500 },
        { type: 'exon', start: 100, end: 500 },
      ]),
    ),
  ).toEqual([])
})

test('a non-coding transcript implies none', () => {
  expect(spans(transcript([{ type: 'exon', start: 100, end: 500 }]))).toEqual(
    [],
  )
})

// GENCODE's GTF leaves the stop codon out of both its CDS and its UTR rows.
test('a stop codon between the CDS and a named UTR fills as untranslated', () => {
  expect(
    spans(
      transcript([
        { type: 'five_prime_UTR', start: 100, end: 200 },
        { type: 'CDS', start: 200, end: 397 },
        { type: 'three_prime_UTR', start: 400, end: 500 },
        { type: 'exon', start: 100, end: 500 },
      ]),
    ),
  ).toEqual([[397, 400, 'three_prime_UTR', 'sub3']])
})

test('a side a UTR row covers only in part fills the rest of it', () => {
  expect(
    spans(
      transcript([
        { type: 'exon', start: 100, end: 500 },
        { type: 'five_prime_UTR', start: 150, end: 200 },
        { type: 'CDS', start: 300, end: 400 },
        { type: 'three_prime_UTR', start: 400, end: 500 },
      ]),
    ),
  ).toEqual([
    [100, 150, 'five_prime_UTR', 'sub0'],
    [200, 300, 'five_prime_UTR', 'sub0'],
  ])
})

test('with no exons, a side a UTR row touches implies nothing, since its gaps may be introns', () => {
  expect(
    spans(
      transcript(
        [
          { type: 'five_prime_UTR', start: 30, end: 40 },
          { type: 'CDS', start: 40, end: 100 },
        ],
        { start: 0, end: 100 },
      ),
    ),
  ).toEqual([])
})

// A GTF writes the stop codon outside its CDS, and AUGUSTUS or a trimmed file may
// carry no exon rows.
describe('a stop_codon row is no part of an implied UTR, with exons or without', () => {
  type Row = [type: string, start: number, end: number]
  const utrRows = (rows: Row[], strand: number) =>
    impliedUTRs(
      transcript(
        rows.map(([type, start, end]) =>
          strand === -1
            ? { type, start: 300 - end, end: 300 - start }
            : { type, start, end },
        ),
        { start: 0, end: 300, strand },
      ),
    )
      .map(u => [u.start, u.end, u.type])
      .sort((a, b) => Number(a[0]) - Number(b[0]))

  const whole: Row[] = [
    ['CDS', 60, 100],
    ['CDS', 200, 230],
    ['stop_codon', 230, 233],
  ]
  const split: Row[] = [
    ['CDS', 60, 98],
    ['stop_codon', 98, 100],
    ['stop_codon', 200, 201],
  ]
  const exons: Row[] = [
    ['exon', 0, 10],
    ['exon', 50, 100],
    ['exon', 200, 300],
  ]
  const fiveUTR: Row[] = [
    ['5UTR', 0, 10],
    ['5UTR', 50, 60],
  ]

  test.each([
    ['beside a 3UTR row', [...whole, ['3UTR', 233, 300]], []],
    ['inside a 3UTR row, as GENCODE', [...whole, ['3UTR', 230, 300]], []],
    ['with no 3UTR row', whole, [[233, 300]]],
    [
      'split over an intron, beside a 3UTR row',
      [...split, ['3UTR', 201, 300]],
      [],
    ],
    ['split over an intron, with no 3UTR row', split, [[201, 300]]],
    [
      'already inside the CDS',
      [
        ['CDS', 60, 100],
        ['CDS', 200, 233],
        ['stop_codon', 230, 233],
      ],
      [[233, 300]],
    ],
  ] as [string, Row[], [number, number][]][])('%s', (_name, rows, expected) => {
    const all = [...fiveUTR, ...rows]
    const plus = expected.map(([s, e]) => [s, e, 'three_prime_UTR'])
    const minus = expected
      .map(([s, e]) => [300 - e, 300 - s, 'three_prime_UTR'])
      .reverse()
    expect(utrRows(all, 1)).toEqual(plus)
    expect(utrRows([...all, ...exons], 1)).toEqual(plus)
    expect(utrRows(all, -1)).toEqual(minus)
    expect(utrRows([...all, ...exons], -1)).toEqual(minus)
  })
})

// SGD's rows for BMH2, YDR099W_id001, and for the tRNA YNCA0002W
describe('yeast rows as SGD writes them', () => {
  test('an intron named in the 5′ UTR is out of the UTR and the transcript', () => {
    const bmh2 = transcript(
      [
        { type: 'five_prime_UTR_intron', start: 652780, end: 653523 },
        { type: 'CDS', start: 653606, end: 654428 },
      ],
      { start: 652660, end: 654775 },
    )
    expect(spans(bmh2).map(([start, end]) => [start, end])).toEqual([
      [652660, 652780],
      [653523, 653606],
      [654428, 654775],
    ])
    expect(transcribedSpans(bmh2)).toEqual([
      [652660, 652780],
      [653523, 654775],
    ])
  })

  test('noncoding_exon rows are exons', () => {
    const tRNA = [
      { type: 'noncoding_exon', start: 139151, end: 139187 },
      { type: 'intron', start: 139187, end: 139218 },
      { type: 'noncoding_exon', start: 139218, end: 139254 },
    ]
    expect(
      transcribedSpans(
        transcript(tRNA, { type: 'tRNA', start: 139151, end: 139254 }),
      ),
    ).toEqual([
      [139151, 139187],
      [139218, 139254],
    ])
  })
})

test('a kind of exon beside plain exon rows repeats no bases', () => {
  expect(
    transcribedSpans(
      transcript([
        { type: 'exon', start: 100, end: 200 },
        { type: 'noncoding_exon', start: 100, end: 150 },
        { type: 'coding_exon', start: 150, end: 200 },
      ]),
    ),
  ).toEqual([[100, 200]])
})

// its last row ends in the intron the origin falls in
test('a CDS over rows of its own implies none, though it is cut past its last row', () => {
  expect(
    spans(transcript([{ type: 'CDS', start: 100, end: 300 }], { type: 'CDS' })),
  ).toEqual([])
})

const typed = (type: string) => transcript([], { type })

describe('isUTR', () => {
  it('detects UTR type', () => {
    expect(isUTR(typed('UTR'))).toBe(true)
    expect(isUTR(typed('five_prime_UTR'))).toBe(true)
    expect(isUTR(typed('three_prime_UTR'))).toBe(true)
    expect(isUTR(typed("5'UTR"))).toBe(true)
    expect(isUTR(typed('untranslated_region'))).toBe(true)
    expect(isUTR(typed('untranslated region'))).toBe(true)
  })

  it('detects the 5UTR and 3UTR a GTF 2.2 file writes', () => {
    expect(isUTR(typed('5UTR'))).toBe(true)
    expect(isUTR(typed('3UTR'))).toBe(true)
  })

  it('rejects non-UTR types', () => {
    expect(isUTR(typed('15UTR'))).toBe(false)
    expect(isUTR(typed('UTRome'))).toBe(false)
    expect(isUTR(typed('exon'))).toBe(false)
    expect(isUTR(typed('CDS'))).toBe(false)
    expect(isUTR(typed('mRNA'))).toBe(false)
  })
})

describe('transcribedSpans', () => {
  type Row = [type: string, start: number, end: number]
  const tx = (rows: Row[], more = {}) =>
    transcript(
      rows.map(([type, start, end]) => ({ type, start, end })),
      { start: 0, end: 300, ...more },
    )

  test.each<[string, Row[], [number, number][]]>([
    [
      'exon rows as written, the CDS and UTRs in them adding nothing',
      [
        ['exon', 0, 100],
        ['exon', 200, 300],
        ['CDS', 60, 100],
        ['CDS', 200, 230],
        ['five_prime_UTR', 0, 60],
      ],
      [
        [0, 100],
        [200, 300],
      ],
    ],
    [
      'the exons CDS and UTR rows tile, with the introns between UTR rows out',
      [
        ['five_prime_UTR', 0, 10],
        ['five_prime_UTR', 50, 60],
        ['CDS', 60, 100],
        ['CDS', 200, 230],
        ['three_prime_UTR', 230, 260],
        ['three_prime_UTR', 290, 300],
      ],
      [
        [0, 10],
        [50, 100],
        [200, 260],
        [290, 300],
      ],
    ],
    [
      'CDS rows alone, out to the bounds',
      [
        ['CDS', 60, 100],
        ['CDS', 200, 230],
      ],
      [
        [0, 100],
        [200, 300],
      ],
    ],
    [
      'the slipped base of a -1 frameshift once',
      [
        ['CDS', 0, 155],
        ['CDS', 154, 300],
      ],
      [[0, 300]],
    ],
    [
      'the one or two bases a frameshift skips, too few for an intron',
      [
        ['CDS', 0, 100],
        ['CDS', 101, 200],
        ['CDS', 202, 250],
        ['CDS', 253, 300],
      ],
      [
        [0, 250],
        [253, 300],
      ],
    ],
    [
      'a stop codon between the CDS and a UTR row',
      [
        ['CDS', 0, 230],
        ['stop_codon', 230, 233],
        ['3UTR', 233, 300],
      ],
      [[0, 300]],
    ],
    [
      'the blocks of an alignment or an unstranded BED12',
      [
        ['match_part', 0, 100],
        ['block', 200, 300],
      ],
      [
        [0, 100],
        [200, 300],
      ],
    ],
  ])('%s', (_name, rows, expected) => {
    expect(transcribedSpans(tx(rows))).toEqual(expected)
    expect(transcribedSpans(tx(rows, { strand: -1 }))).toEqual(expected)
  })

  test('runs past a circular origin in the coordinates of the transcript', () => {
    expect(
      transcribedSpans(
        tx(
          [
            ['five_prime_UTR', 2800, 2850],
            ['CDS', 2900, 4019],
          ],
          { start: 2800, end: 4100 },
        ),
      ),
    ).toEqual([
      [2800, 2850],
      [2900, 4100],
    ])
  })

  test('a CDS cut into nested products has no rows of its own', () => {
    const cds = tx(
      [
        ['mature_protein_region_of_CDS', 0, 150],
        ['mature_protein_region_of_CDS', 0, 100],
      ],
      { type: 'CDS' },
    )
    expect(transcribedSpans(cds)).toEqual([])
    expect(codingBounds(cds)).toEqual([0, 300])
  })
})

describe('a stop codon a GTF writes apart from its CDS', () => {
  const coding = (rows: [string, number, number][], strand = 1) => {
    const tx = transcript(
      rows.map(([type, start, end]) => ({ type, start, end })),
      { strand },
    )
    return { bounds: codingBounds(tx), rows: codingRows(tx).map(spanOf) }
  }

  test('joins both copies of a CDS row the file repeats', () => {
    expect(
      coding([
        ['CDS', 300, 397],
        ['CDS', 300, 397],
        ['stop_codon', 397, 400],
      ]).rows,
    ).toEqual([
      [300, 400],
      [300, 400],
    ])
  })

  test('joins the CDS row it touches, on either strand', () => {
    expect(
      coding([
        ['CDS', 150, 200],
        ['CDS', 300, 397],
        ['stop_codon', 397, 400],
      ]),
    ).toEqual({
      bounds: [150, 400],
      rows: [
        [150, 200],
        [300, 400],
      ],
    })
    expect(
      coding(
        [
          ['CDS', 300, 397],
          ['CDS', 153, 200],
          ['stop_codon', 150, 153],
        ],
        -1,
      ),
    ).toEqual({
      bounds: [150, 397],
      rows: [
        [300, 397],
        [150, 200],
      ],
    })
  })

  test('has a row of its own where an intron splits it from the CDS', () => {
    expect(
      coding([
        ['CDS', 150, 198],
        ['stop_codon', 198, 200],
        ['stop_codon', 300, 301],
      ]),
    ).toEqual({
      bounds: [150, 301],
      rows: [
        [150, 200],
        [300, 301],
      ],
    })
  })

  test('is CDS rows with phases of their own where introns split it off', () => {
    const rowsOf = (strand: number, rows: [string, number, number][]) => {
      const tx = transcript(
        rows.map(([type, start, end]) => ({ type, start, end })),
        { strand },
      )
      return codingRows(tx).map(f => [
        f.get('type'),
        ...spanOf(f),
        f.get('phase'),
        f.parent?.() === tx,
      ])
    }
    expect(
      rowsOf(1, [
        ['CDS', 150, 198],
        ['stop_codon', 198, 199],
        ['stop_codon', 300, 302],
      ]),
    ).toEqual([
      ['CDS', 150, 199, undefined, true],
      ['CDS', 300, 302, 2, true],
    ])
    expect(
      rowsOf(-1, [
        ['CDS', 300, 400],
        ['stop_codon', 200, 202],
        ['stop_codon', 150, 151],
      ]),
    ).toEqual([
      ['CDS', 300, 400, undefined, true],
      ['CDS', 200, 202, 0, true],
      ['CDS', 150, 151, 1, true],
    ])
  })

  // a GFF3 row's own color does not survive a copy
  test('inside the CDS leaves the CDS and UTR rows as the file gave them', () => {
    const tx = transcript([
      { type: 'CDS', start: 150, end: 200 },
      { type: 'stop_codon', start: 197, end: 200 },
      { type: 'three_prime_UTR', start: 200, end: 250 },
    ])
    const [cds, , utr] = tx.get('subfeatures')!
    expect(codingRows(tx)[0]).toBe(cds)
    expect(utrsPastStopCodon(tx.get('subfeatures')!)[2]).toBe(utr)
  })

  test('changes nothing inside the CDS, or with no CDS', () => {
    expect(
      coding([
        ['CDS', 150, 200],
        ['stop_codon', 197, 200],
      ]),
    ).toEqual({ bounds: [150, 200], rows: [[150, 200]] })
    expect(coding([['stop_codon', 197, 200]])).toEqual({
      bounds: undefined,
      rows: [],
    })
  })
})
