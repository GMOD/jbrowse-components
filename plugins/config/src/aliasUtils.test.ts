import { splitHeader } from './aliasUtils.ts'

test('the last # line is the header, its marker and padding stripped', () => {
  expect(
    splitHeader([
      ['# Assembly name: hg38'],
      ['# Sequence-Name', 'UCSC-style-name '],
      ['chr1', 'chr1'],
    ]),
  ).toEqual({
    header: ['Sequence-Name', 'UCSC-style-name'],
    dataRows: [['chr1', 'chr1']],
  })
})

test('a file with no # line has no header', () => {
  expect(splitHeader([['1', 'chr1']])).toEqual({
    header: undefined,
    dataRows: [['1', 'chr1']],
  })
})
