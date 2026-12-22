import { SimpleFeature } from '@jbrowse/core/util'

import { impliedUTRs } from './impliedUTRs.ts'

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

// A GTF writes the stop codon outside its CDS and UTR rows alike, and AUGUSTUS
// or a trimmed file may carry no exon rows to fill it from.
describe('stop_codon rows with no exons imply what the exons would', () => {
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
    ['beside a 3UTR row', [...whole, ['3UTR', 233, 300]], [[230, 233]]],
    ['with no 3UTR row', whole, [[230, 300]]],
    [
      'split over an intron, beside a 3UTR row',
      [...split, ['3UTR', 201, 300]],
      [
        [98, 100],
        [200, 201],
      ],
    ],
    [
      'split over an intron, with no 3UTR row',
      split,
      [
        [98, 100],
        [200, 300],
      ],
    ],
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

// its last row ends in the intron the origin falls in
test('a CDS over rows of its own implies none, though it is cut past its last row', () => {
  expect(
    spans(transcript([{ type: 'CDS', start: 100, end: 300 }], { type: 'CDS' })),
  ).toEqual([])
})
