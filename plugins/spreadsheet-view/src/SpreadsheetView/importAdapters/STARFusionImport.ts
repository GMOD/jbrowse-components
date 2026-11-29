import { starFusionColumns, starFusionFeature } from '@jbrowse/plugin-variants'

import { isNumber } from './isNumber.ts'
import { bufferToLines } from './util.ts'

export function parseSTARFusionBuffer(buffer: Uint8Array) {
  const lines = bufferToLines(buffer)
  if (!lines[0]) {
    return { columns: [], rowSet: { rows: [] } }
  }
  const columns = starFusionColumns(lines[0])
  return {
    columns: columns.map(c => ({ name: c })),
    rowSet: {
      rows: lines.slice(1).map((line, rowNumber) => {
        const cols = line.split('\t')
        return {
          cellData: Object.fromEntries(
            columns.map((h, i) => [h, isNumber(cols[i]) ? +cols[i] : cols[i]!]),
          ),
          feature: starFusionFeature(
            columns,
            cols,
            `sf-${rowNumber}`,
            false,
          ).toJSON(),
        }
      }),
    },
  }
}
