import {
  getAlleleLength,
  getInsertedBp,
  getStatedAlleleLengths,
} from './alleleLength.ts'

import type { Feature } from '@jbrowse/core/util'

function feature(data: Record<string, unknown>) {
  return { get: (key: string) => data[key] } as unknown as Feature
}

test('a deletion measures its reference span', () => {
  expect(getAlleleLength(feature({ start: 100, end: 180, ALT: ['A'] }))).toBe(
    80,
  )
})

test('an insertion measures its ALT, not its 1 bp span', () => {
  expect(
    getAlleleLength(feature({ start: 100, end: 101, ALT: ['A'.repeat(64)] })),
  ).toBe(64)
})

test('a multiallelic record takes its longest allele', () => {
  expect(
    getAlleleLength(feature({ start: 100, end: 101, ALT: ['AT', 'ATTTT'] })),
  ).toBe(5)
})

test('a symbolic ALT falls through to the span vcfRecordEnd resolved', () => {
  expect(
    getAlleleLength(feature({ start: 100, end: 700, ALT: ['<DEL>'] })),
  ).toBe(600)
})

test('a record with no ALT is its span', () => {
  expect(getAlleleLength(feature({ start: 10, end: 11 }))).toBe(1)
})

// Breakend mate notation is a locus, not sequence: measuring the ALT string
// reported a 14 bp insertion here (and one that grows with the contig name).
test.each(['G]chr17:198982]', '[chr17:198982[G', '.A', 'G.', 'G<DEL>'])(
  'the breakend ALT %s is not measured as sequence',
  alt => {
    const f = feature({ start: 100, end: 101, ALT: [alt] })
    expect(getAlleleLength(f)).toBe(1)
    expect(getInsertedBp(f)).toEqual([])
  },
)

// A breakend with inserted sequence still measures nothing here: the bases sit
// inside mate notation this function cannot parse, and the SV panels read the
// breakend itself.
test('a multiallelic record ignores its breakend ALT but keeps the real one', () => {
  expect(
    getAlleleLength(
      feature({ start: 100, end: 101, ALT: ['ATTTT', 'G]chr17:198982]'] }),
    ),
  ).toBe(5)
})

test('an insertion reports the bases beyond its reference span', () => {
  expect(
    getInsertedBp(feature({ start: 100, end: 101, ALT: ['A'.repeat(64)] })),
  ).toEqual([63])
})

// Dog10K's Graphtyper RNASE1 SINE: REF G, a 225-character ALT, SVLEN=223. The
// record's own length wins over the string arithmetic, which read 224.
test('a sequence insertion takes the length its SVLEN states', () => {
  const f = feature({
    start: 18164071,
    end: 18164072,
    REF: 'G',
    ALT: [`G${'A'.repeat(224)}`],
    INFO: { SVLEN: [223] },
  })
  expect(getInsertedBp(f)).toEqual([223])
  expect(getAlleleLength(f)).toBe(224)
})

test('a multiallelic insertion pairs each ALT with its own SVLEN', () => {
  const f = feature({
    start: 100,
    end: 101,
    REF: 'G',
    ALT: [`G${'A'.repeat(50)}`, `G${'A'.repeat(80)}`],
    INFO: { SVLEN: [40, '.'] },
  })
  expect(getInsertedBp(f)).toEqual([40, 80])
})

test('a deletion inserts nothing', () => {
  expect(getInsertedBp(feature({ start: 100, end: 180, ALT: ['A'] }))).toEqual(
    [],
  )
})

// `<INS>` + SVLEN is how every short-read/long-read SV caller spells an
// insertion, and it is the one symbolic class `vcfRecordEnd` does not resolve into the
// span — an insertion consumes no reference, so the record is 1 bp wide. Reading
// only the span called every one of them 1 bp long: no marker, no "Insertion"
// tooltip row, and dropped by an `alleleLength(feature) >= 50` filter.
describe('symbolic insertions read their SVLEN', () => {
  const ins = (info: Record<string, unknown>, ALT = ['<INS>']) =>
    feature({ start: 100, end: 101, REF: 'A', ALT, INFO: info })

  it('measures the declared inserted bases past the span', () => {
    expect(getAlleleLength(ins({ SVLEN: [250] }))).toBe(251)
    expect(getInsertedBp(ins({ SVLEN: [250] }))).toEqual([250])
  })

  it('reads a negative SVLEN as a magnitude', () => {
    expect(getInsertedBp(ins({ SVLEN: [-250] }))).toEqual([250])
  })

  it('reads a subclassed insertion the same way', () => {
    expect(getInsertedBp(ins({ SVLEN: [300] }, ['<INS:ME:ALU>']))).toEqual([
      300,
    ])
  })

  it('measures each of several symbolic insertions', () => {
    expect(
      getInsertedBp(ins({ SVLEN: [40, 900] }, ['<INS>', '<INS:ME:LINE1>'])),
    ).toEqual([40, 900])
  })

  it('gives one SVLEN to every symbolic insertion, and to no sequence', () => {
    expect(
      getInsertedBp(ins({ SVLEN: [250] }, ['<INS>', '<INS:ME:ALU>', 'ACCC'])),
    ).toEqual([250, 250, 3])
  })

  it('is empty for an insertion that declares no length', () => {
    expect(getInsertedBp(ins({}))).toEqual([])
    expect(getInsertedBp(ins({ SVLEN: ['.'] }))).toEqual([])
  })

  // The other symbolic classes already span what they describe (vcfRecordEnd resolved
  // END/SVLEN into it), so adding SVLEN again would double the deletion.
  it('leaves a symbolic deletion on the span vcfRecordEnd resolved', () => {
    expect(
      getAlleleLength(
        feature({
          start: 100,
          end: 700,
          ALT: ['<DEL>'],
          INFO: { SVLEN: [-600] },
        }),
      ),
    ).toBe(600)
    expect(
      getInsertedBp(
        feature({
          start: 100,
          end: 700,
          ALT: ['<DEL>'],
          INFO: { SVLEN: [-600] },
        }),
      ),
    ).toEqual([])
  })
})

test('a tandem repeat expansion measures its runs, not the reference span', () => {
  const kiv2 = feature({
    start: 1000,
    end: 1060,
    ALT: ['<CNV:TR>', '<CNV:TR>'],
    INFO: {
      SVLEN: [60, 60],
      RN: [1, 1],
      RUL: [10, 10],
      RUC: [4, 27],
      RB: [40, 270],
    },
  })
  expect(getAlleleLength(kiv2)).toBe(270)
  expect(getInsertedBp(kiv2)).toEqual([0, 210])
})

test('a tandem repeat allele stating no runs falls back to the span', () => {
  expect(
    getAlleleLength(
      feature({
        start: 1000,
        end: 1060,
        ALT: ['<CNV:TR>'],
        INFO: { SVLEN: [60] },
      }),
    ),
  ).toBe(60)
})

test('an allele whose ALEN is `.` states no length', () => {
  expect(
    getStatedAlleleLengths(feature({ INFO: { ALEN: [39, '.', 53149] } }), 2),
  ).toEqual([39, undefined, 53149])
})
