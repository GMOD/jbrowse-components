import { svSize } from './svSize.ts'

import type { SimpleFeatureSerialized } from '@jbrowse/core/util'

function feat(rest: Record<string, unknown>): SimpleFeatureSerialized {
  return {
    uniqueId: 'f1',
    refName: 'chr1',
    start: 0,
    end: 1,
    ...rest,
  }
}

test('SVLEN wins, and its sign is dropped', () => {
  expect(
    svSize(feat({ start: 100, end: 1899, INFO: { SVLEN: [-1799] } })),
  ).toBe(1799)
})

test('an insertion gets its declared size, not its one-base footprint', () => {
  expect(svSize(feat({ start: 100, end: 101, INFO: { SVLEN: [2000] } }))).toBe(
    2000,
  )
})

// nanomonsv writes SVINSLEN, and an END past POS
test('an insertion sized by SVINSLEN alone', () => {
  const ins = { start: 16_634_231, end: 16_634_256, ALT: ['<INS>'] }
  expect(svSize(feat({ ...ins, INFO: { SVINSLEN: [348] } }))).toBe(348)
})

test('SVINSLEN beside another end is not the size', () => {
  const del = { start: 99, end: 1099, ALT: ['<DEL>'] }
  expect(svSize(feat({ ...del, INFO: { END: [1099], SVINSLEN: [5] } }))).toBe(
    999,
  )
})

test('a string SVLEN parses', () => {
  expect(svSize(feat({ INFO: { SVLEN: ['-42'] } }))).toBe(42)
})

test('a malformed SVLEN falls through to the endpoints rather than reading 0', () => {
  expect(svSize(feat({ start: 10, end: 60, INFO: { SVLEN: [null] } }))).toBe(50)
  expect(svSize(feat({ start: 10, end: 60, INFO: { SVLEN: [] } }))).toBe(50)
})

test('an interchromosomal breakend has no size', () => {
  expect(
    svSize(
      feat({
        refName: 'chr3',
        start: 139976413,
        end: 139976414,
        ALT: ['C]chr13:11435321]'],
      }),
    ),
  ).toBeUndefined()
})

test('an intrachromosomal breakend spans to its mate', () => {
  expect(
    svSize(
      feat({
        refName: 'chr2',
        start: 80401504,
        end: 80401505,
        ALT: ['[chr2:80401784[C'],
      }),
    ),
  ).toBe(279)
})

test('a symbolic deletion with no SVLEN measures the bases it removes, not its padding base', () => {
  expect(
    svSize(
      feat({
        refName: 'chr1',
        start: 72195287,
        end: 72215499,
        ALT: ['<DEL>'],
        INFO: { END: [72215499] },
      }),
    ),
  ).toBe(20211)
})

test.each([
  ['<DEL>', 99, 200, {}, 'N[chr1:201[', 99],
  ['<DUP>', 99, 200, {}, ']chr1:200]N', 100],
  ['<INV>', 99, 200, { CHR2: ['chr1'], STRANDS: ['++'] }, 'N]chr1:200]', 99],
  ['<INV>', 99, 200, { CHR2: ['chr1'], STRANDS: ['--'] }, '[chr1:201[N', 100],
])(
  'a 100 bp %s and its breakend spelling measure 100',
  (symbolic, start, end, info, bnd, bndStart) => {
    expect(
      svSize(
        feat({ start, end, ALT: [symbolic], INFO: { END: [end], ...info } }),
      ),
    ).toBe(100)
    expect(
      svSize(feat({ start: bndStart, end: bndStart + 1, ALT: [bnd] })),
    ).toBe(100)
  },
)

test('a symbolic allele naming another chromosome has no size', () => {
  expect(
    svSize(
      feat({
        refName: 'chr1',
        start: 1000,
        end: 2000,
        ALT: ['<TRA>'],
        INFO: { END: [5000], CHR2: ['chr7'] },
      }),
    ),
  ).toBeUndefined()
})

// sniffles writes one on every `<TRA>` in the SKBR3 callset, and it is the gap
// between two coordinate systems rather than a length
test('a declared SVLEN cannot give an interchromosomal record a size', () => {
  expect(
    svSize(
      feat({
        refName: '1',
        start: 564463,
        end: 564464,
        ALT: ['<TRA>'],
        INFO: { CHR2: ['MT'], END: [3916], SVLEN: [-1199826432] },
      }),
    ),
  ).toBeUndefined()
})

test('a bedpe row with no strands spans between the facing edges of its blocks', () => {
  expect(
    svSize(
      feat({
        refName: 'chr1',
        start: 100,
        end: 200,
        mate: { refName: 'chr1', start: 5100 },
      }),
    ),
  ).toBe(4901)
})

test.each([
  [1, 1, 49000],
  [1, -1, 46001],
  [-1, 1, 51999],
])(
  'a bedpe row stranded %i %i spans between its two junction edges',
  (strand, mateStrand, size) => {
    expect(
      svSize(
        feat({
          refName: 'chr1',
          start: 1000,
          end: 4000,
          strand,
          mate: {
            refName: 'chr1',
            start: 50000,
            end: 53000,
            strand: mateStrand,
          },
        }),
      ),
    ).toBe(size)
  },
)

test('a plain interval is its own length', () => {
  expect(svSize(feat({ start: 100, end: 250 }))).toBe(150)
})

test('a breakend whose bracket spells its own contig in another case spans to its mate', () => {
  const record = (alt: string) =>
    feat({ refName: 'chr3', start: 999, end: 1000, ALT: [alt] })
  expect(svSize(record('N]CHR3:3000]'))).toBe(2000)
  expect(svSize(record('N]chr3:3000]'))).toBe(2000)
})
