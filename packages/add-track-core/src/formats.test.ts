import { fileNameOf, matchFormat } from './formats.ts'

test('summary statistics in a .txt.gz or .txt.bgz open as GWASAdapter', () => {
  for (const name of ['sumstats.txt.gz', 'sumstats.txt.bgz']) {
    expect(matchFormat(name)?.spec).toMatchObject({
      adapterType: 'GWASAdapter',
    })
  }
})

test.each([
  'https://bucket.s3.amazonaws.com/sample.bw?X-Amz-Credential=AKIA/2026/us-east-1/s3/aws4_request&X-Amz-Signature=abc',
  'https://example.com/sample.bw?token=a/b',
  'https://example.com/sample.bw#frag/x',
])('a URL is named by its path, not its query or fragment: %s', url => {
  expect(fileNameOf(url)).toBe('sample.bw')
})

test('a local path keeps a ? or # in its name', () => {
  expect(fileNameOf('/data/run?1#2.bw')).toBe('run?1#2.bw')
  expect(fileNameOf('C:\\data\\sample.bw')).toBe('sample.bw')
})
