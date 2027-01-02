import { bedSchemaOf } from '@jbrowse/add-track-core'

import { isNumber } from './isNumber.ts'
import {
  bufferToLines,
  computeBedColumns,
  parseExtraCols,
  parseStrand,
} from './util.ts'

// the first 6 BED columns are positionally standard, so the ones a line has are
// named even when the file has no header (extra columns past these are read
// from the header or fall back to field_N)
const coreColumns = ['refName', 'start', 'end', 'name', 'score', 'strand']

// a header naming every column the data has names the three past the locus too,
// unless that leaves a column blank or two alike, since a cell is read by name
function sheetColumnNames(positional: string[], headerNames: string[]) {
  const named = [
    ...positional.slice(0, 3),
    ...headerNames.slice(3, coreColumns.length),
    ...positional.slice(coreColumns.length),
  ]
  return headerNames.length === positional.length &&
    !named.includes('') &&
    new Set(named).size === named.length
    ? named
    : positional
}

const peakColumns = ['signalValue', 'pValue', 'qValue', 'peak']

export function parseBedBuffer(buffer: Uint8Array, fileName = '') {
  const { rest, extraNames, headerNames, columns } = computeBedColumns(
    bufferToLines(buffer),
    coreColumns,
    bedSchemaOf(fileName) ? [...coreColumns, ...peakColumns] : undefined,
  )
  const names = sheetColumnNames(
    columns.map(c => c.name),
    headerNames,
  )
  const namedColumns = names.slice(3, coreColumns.length)
  return {
    columns: names.map(name => ({ name })),
    rowSet: {
      rows: rest.map((line, idx) => {
        const cols = line.split('\t')
        const extra = parseExtraCols(cols, extraNames, coreColumns.length)
        const start = +cols[1]!
        const end = +cols[2]!
        const score = isNumber(cols[4]) ? +cols[4] : cols[4]
        return {
          cellData: {
            refName: cols[0],
            start,
            end,
            ...Object.fromEntries(
              namedColumns.map((name, i) => [name, cols[i + 3]]),
            ),
            ...extra,
          },
          feature: {
            uniqueId: `bed-${idx}`,
            refName: cols[0]!,
            start,
            end,
            name: cols[3],
            score,
            strand: parseStrand(cols[5]),
            ...extra,
          },
        }
      }),
    },
  }
}
