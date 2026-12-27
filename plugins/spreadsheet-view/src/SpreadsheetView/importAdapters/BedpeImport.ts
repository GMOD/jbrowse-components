import { bedpeFeature } from '@jbrowse/plugin-bed'

import { bufferToLines, computeBedColumns, parseExtraCols } from './util.ts'

const coreColumns = [
  'refName',
  'start',
  'end',
  'mateRefName',
  'mateStart',
  'mateEnd',
  'name',
  'score',
  'strand',
  'mateStrand',
]

export function parseBedPEBuffer(buffer: Uint8Array) {
  const { rest, extraNames, headerNames, columns } = computeBedColumns(
    bufferToLines(buffer),
    coreColumns,
  )
  // the header's own names, one of which can say where the SV type is
  const names = columns.map(({ name }, i) =>
    i < coreColumns.length ? (headerNames[i] ?? name) : name,
  )
  return {
    columns,
    rowSet: {
      rows: rest.map((line, idx) => {
        const cols = line.split('\t')
        return {
          cellData: {
            refName: cols[0],
            start: +cols[1]!,
            end: +cols[2]!,
            mateRefName: cols[3],
            mateStart: +cols[4]!,
            mateEnd: +cols[5]!,
            name: cols[6],
            score: cols[7],
            strand: cols[8],
            mateStrand: cols[9],
            ...parseExtraCols(cols, extraNames, coreColumns.length),
          },
          feature: bedpeFeature(line, `bedpe-${idx}`, false, names).toJSON(),
        }
      }),
    },
  }
}
