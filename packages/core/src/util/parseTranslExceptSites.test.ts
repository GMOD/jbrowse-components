import { parseTranslExcept, parseTranslExceptSites } from './geneticCodes.ts'

test('a range on the minus strand', () => {
  expect(
    parseTranslExceptSites('(pos:complement(42808177..42808179),aa:Sec)'),
  ).toEqual([
    { ranges: [{ start: 42808177, end: 42808179 }], strand: -1, aa: 'Sec' },
  ])
})

test('a plain range', () => {
  expect(parseTranslExceptSites('(pos:3600..3602,aa:Sec)')).toEqual([
    { ranges: [{ start: 3600, end: 3602 }], strand: 1, aa: 'Sec' },
  ])
})

test('a single base and a partial codon', () => {
  expect(parseTranslExceptSites('(pos:1017,aa:TERM)')).toEqual([
    { ranges: [{ start: 1017, end: 1017 }], strand: 1, aa: 'TERM' },
  ])
  expect(
    parseTranslExceptSites('(pos:complement(42808177..42808178),aa:TERM)'),
  ).toEqual([
    { ranges: [{ start: 42808177, end: 42808178 }], strand: -1, aa: 'TERM' },
  ])
  expect(parseTranslExceptSites('(pos:<1..>2,aa:Met)')).toEqual([
    { ranges: [{ start: 1, end: 2 }], strand: 1, aa: 'Met' },
  ])
})

test('a codon split by an intron', () => {
  expect(
    parseTranslExceptSites('(pos:complement(join(100..101,200)),aa:Sec)'),
  ).toEqual([
    {
      ranges: [
        { start: 100, end: 101 },
        { start: 200, end: 200 },
      ],
      strand: -1,
      aa: 'Sec',
    },
  ])
})

test('a split codon written as a join of complements, the older INSDC form', () => {
  const value = '(pos:join(complement(4918..4919),complement(4851)),aa:TERM)'
  expect(parseTranslExceptSites(value)).toEqual([
    {
      ranges: [
        { start: 4918, end: 4919 },
        { start: 4851, end: 4851 },
      ],
      strand: -1,
      aa: 'TERM',
    },
  ])
  expect(parseTranslExcept(value)).toEqual([
    { start: 4917, end: 4919, aa: '*' },
  ])
  expect(
    parseTranslExceptSites('(pos:join(complement(1..2),3),aa:TERM)'),
  ).toBeUndefined()
})

test('a single partial position', () => {
  expect(parseTranslExceptSites('(pos:>1235,aa:TERM)')).toEqual([
    { ranges: [{ start: 1235, end: 1235 }], strand: 1, aa: 'TERM' },
  ])
})

test('several, as one string or as the array an unescaped comma splits them into', () => {
  const two = [
    { ranges: [{ start: 10, end: 12 }], strand: -1, aa: 'Sec' },
    { ranges: [{ start: 20, end: 22 }], strand: -1, aa: 'Sec' },
  ]
  expect(
    parseTranslExceptSites([
      '(pos:complement(10..12),aa:Sec)',
      '(pos:complement(20..22),aa:Sec)',
    ]),
  ).toEqual(two)
  expect(
    parseTranslExceptSites([
      '(pos:complement(10..12)',
      'aa:Sec)',
      '(pos:complement(20..22)',
      'aa:Sec)',
    ]),
  ).toEqual(two)
})

test('a contig accession on the coordinates, as NCBI genomic GFF3 writes', () => {
  const value = '(pos:complement(NC_000003.11:49395565..49395567),aa:Sec)'
  expect(parseTranslExceptSites(value)).toEqual([
    { ranges: [{ start: 49395565, end: 49395567 }], strand: -1, aa: 'Sec' },
  ])
  expect(parseTranslExcept(value)).toEqual([
    { start: 49395564, end: 49395567, aa: 'U' },
  ])
  expect(
    parseTranslExceptSites('(pos:join(NC_1.1:100..101,NC_1.1:200),aa:Sec)'),
  ).toEqual([
    {
      ranges: [
        { start: 100, end: 101 },
        { start: 200, end: 200 },
      ],
      strand: 1,
      aa: 'Sec',
    },
  ])
})

test('the codon list keeps the sites that read when another does not', () => {
  expect(
    parseTranslExcept('(pos:3600..3602,aa:Sec) (pos:order(1..2,5),aa:Sec)'),
  ).toEqual([{ start: 3599, end: 3602, aa: 'U' }])
  expect(parseTranslExcept('selenocysteine at 3600')).toEqual([])
  expect(parseTranslExcept(undefined)).toEqual([])
})

test('anything else is not guessed at', () => {
  expect(parseTranslExceptSites('selenocysteine at 3600')).toBeUndefined()
  expect(parseTranslExceptSites('(pos:3602..3600,aa:Sec)')).toBeUndefined()
  expect(
    parseTranslExceptSites('(pos:3600..3602,aa:Sec) and more'),
  ).toBeUndefined()
  expect(parseTranslExceptSites('(pos:order(1..2,5),aa:Sec)')).toBeUndefined()
  expect(parseTranslExceptSites('')).toBeUndefined()
})
