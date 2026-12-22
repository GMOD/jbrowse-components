import { fileNameOf, matchFormat, tableAlsoReads } from './formats.ts'

test('summary statistics in a .txt.gz or .txt.bgz open as GWASAdapter', () => {
  for (const name of ['sumstats.txt.gz', 'sumstats.txt.bgz']) {
    expect(matchFormat(name)?.spec).toMatchObject({
      adapterType: 'GWASAdapter',
    })
  }
})

test.each([
  ['s_peaks.narrowPeak', 'BedAdapter'],
  ['s_peaks.broadPeak', 'BedAdapter'],
  ['s_peaks.narrowPeak.gz', 'BedTabixAdapter'],
  ['s_peaks.broadPeak.bgz', 'BedTabixAdapter'],
])("a peak caller's %s opens as %s", (name, adapterType) => {
  expect(matchFormat(name)?.spec).toMatchObject({ adapterType })
})

test.each([
  'https://bucket.s3.amazonaws.com/sample.bw?X-Amz-Credential=AKIA/2026/us-east-1/s3/aws4_request&X-Amz-Signature=abc',
  'https://example.com/sample.bw?token=a/b',
  'https://example.com/sample.bw#frag/x',
  'data/sample.bw?token=abc',
  'sample.bw?token=a/b',
  'sample.bw#frag',
  '//cdn.example.org/a/sample.bw?sig=a/b',
])('a URL is named by its path, not its query or fragment: %s', url => {
  expect(fileNameOf(url)).toBe('sample.bw')
})

test.each([
  '/data/run?1#2.bw',
  './run?1#2.bw',
  '../data/run?1#2.bw',
  '~/data/run?1#2.bw',
  'C:\\data\\run?1#2.bw',
  'C:/data/run?1#2.bw',
  '.\\run?1#2.bw',
])('a local path keeps a ? or # in its name: %s', path => {
  expect(fileNameOf(path)).toBe('run?1#2.bw')
})

test('a relative summary-statistics URL with a token opens as GWASAdapter', () => {
  expect(
    matchFormat(fileNameOf('data/sumstats.txt.bgz?token=abc'))?.spec,
  ).toMatchObject({ adapterType: 'GWASAdapter' })
})

test.each([
  ['aln.paf', 'PAFAdapter'],
  ['aln.paf.gz', 'PAFAdapter'],
  ['aln.pif.gz', 'PIFAdapter'],
])(
  '%s guesses %s, which reads a multi-genome file too',
  (name, adapterType) => {
    expect(matchFormat(name)?.spec).toMatchObject({ adapterType })
    expect(tableAlsoReads('PAFAdapter', name)).toBe(false)
  },
)
