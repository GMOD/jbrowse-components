import { parseChromSizes } from './chromSizesUtils.ts'

test.each([
  ['LF lines', 'chr1\t1000\nchr2\t500\n'],
  ['CRLF lines', 'chr1\t1000\r\nchr2\t500\r\n'],
  ['blank and # lines', '#chrom\tsize\n\nchr1\t1000\n  \nchr2\t500'],
  [
    'further columns, as a .fai has',
    'chr1\t1000\t6\t60\t61\nchr2\t500\t9\t60\t61',
  ],
  ['the exponent R writes', 'chr1\t1e+03\nchr2\t5e+02\n'],
])('reads %s', (_name, data) => {
  expect(parseChromSizes(data)).toEqual({ chr1: 1000, chr2: 500 })
})

test('an empty file has no sequences', () => {
  expect(parseChromSizes('')).toEqual({})
})

test.each([
  ['spaces for the tab', 'chr1\t1000\nchr2 500\n', '2 is "chr2 500"'],
  ['thousands separators', 'chr1\t1,000\n', String.raw`1 is "chr1\t1,000"`],
  ['a header row', 'chrom\tsize\nchr1\t1000\n', String.raw`1 is "chrom\tsize"`],
  ['no length', 'chr1\t\n', String.raw`1 is "chr1\t"`],
  ['no name', '\t1000\n', String.raw`1 is "\t1000"`],
  ['a web page', '<!DOCTYPE html>\n<html>', '1 is "<!DOCTYPE html>"'],
])('refuses %s, quoting the line', (_name, data, quoted) => {
  expect(() => parseChromSizes(data)).toThrow(
    `chrom.sizes line ${quoted}, where a sequence name, a tab and its length as a whole number are expected`,
  )
})
