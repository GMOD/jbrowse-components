import fs from 'node:fs'
import path from 'node:path'

import stateModelFactory from '../SpreadsheetModel.tsx'
import { parseBedPEBuffer } from './BedpeImport.ts'

function stringToUint8Array(str: string): Uint8Array {
  return new TextEncoder().encode(str)
}

// Test 1: Standard 6-column BED file
test('parses standard 6-column BED file', () => {
  const bedContent = `1	564465	564465	MT	3917	3917	122419_0	,	-	+	TRA
1	565470	565470	MT	4920	4920	116060_1	,	-	+	TRA
1	567235	567235	MT	6707	6707	116060_1	,	+	-	TRA
`

  expect(parseBedPEBuffer(stringToUint8Array(bedContent))).toMatchSnapshot()
})

test('a Sniffles BEDPE sheet is classed by its SV type column', () => {
  const buf = fs.readFileSync(
    path.join(
      __dirname,
      '..',
      'test_data',
      'reads_lr_skbr3.fa_ngmlr-0.2.3_mapped.bam.sniffles1kb_auto_l8_s5_noalt.bedpe',
    ),
  )
  const sheet = stateModelFactory().create(parseBedPEBuffer(buf))
  expect(sheet.svTypeOptions.map(o => [o.type, o.count])).toEqual([
    ['DEL', 382],
    ['DUP', 226],
    ['INV', 524],
    ['BND', 273],
  ])
})

test('a row whose first end is unmapped is located at its mapped end, with no mate', () => {
  const sheet = stateModelFactory().create(
    parseBedPEBuffer(
      stringToUint8Array('.\t-1\t-1\tchr1\t300\t400\tu2\t5\t.\t-\n'),
    ),
  )
  expect(sheet.rows?.map(r => r.derived)).toEqual([
    {
      svType: undefined,
      location: 'chr1:301..400',
      size: 100,
      mate: undefined,
    },
  ])
})

test('a first row of column names with no # is the header, not a row', () => {
  const { columns, rowSet } = parseBedPEBuffer(
    stringToUint8Array(
      [
        'chrom1\tstart1\tend1\tchrom2\tstart2\tend2\tname\tscore\tstrand1\tstrand2\tsample',
        'chr1\t100\t200\tchr2\t300\t400\tsv1\t5\t+\t-\ttumor',
      ].join('\n'),
    ),
  )
  expect(columns.at(-1)).toEqual({ name: 'sample' })
  expect(rowSet.rows.map(r => r.cellData)).toMatchObject([
    { refName: 'chr1', mateRefName: 'chr2', sample: 'tumor' },
  ])
})
