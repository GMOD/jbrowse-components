import { ColumnTable, readerOf } from '@jbrowse/core/util/featureTable'

import type { RawFeatureArrays, RawSummary } from '../util.ts'
import type { Column, NumberLane } from '@jbrowse/core/util/featureTable'

interface SummarizedRows
  extends Omit<RawFeatureArrays, 'summary'>, RawSummary {}

function lane(values: NumberLane): Column {
  return { kind: 'number', values, at: undefined }
}

// A NaN score is a base the file holds no value for, which is how every other
// reader of these rows already answers it: `processFeaturesFromArrays` drops
// such a row before the wiggle display sees it, a numeric channel reads the
// NaN itself and the plot skips it, and a filter tests it as missing. Without
// the flag a facet, a group key and the hover printed the NaN as a value.
function scoreLane(values: NumberLane): Column {
  return { kind: 'number', values, at: undefined, nanIsAbsent: true }
}

/**
 * Scored rows as a table. A raw record's min and max lanes hold its score.
 */
export function wiggleRowsTable(
  rows: SummarizedRows,
  refName: string,
  source: Column,
  summary: Column,
) {
  const { starts, ends, scores, minScores, maxScores } = rows
  const sourceOf = readerOf(source)
  const columns = new Map<string, Column>([
    ['start', lane(starts)],
    ['end', lane(ends)],
    ['score', scoreLane(scores)],
    ['refName', { kind: 'value', read: () => refName }],
    ['source', source],
    ['summary', summary],
    ['minScore', scoreLane(minScores)],
    ['maxScore', scoreLane(maxScores)],
  ])
  return new ColumnTable(
    rows.count,
    columns,
    i => `${sourceOf(i)}:${refName}:${starts[i]}-${ends[i]}`,
  )
}

/**
 * A region's rows over the adapter's arrays: bbi's buffer for raw and file-tier
 * rows, `binRawRegion`'s for a synthetic tier. The lanes are read and never
 * transferred.
 */
export function bigWigFeatureTable(
  rows: RawFeatureArrays,
  source: string,
  refName: string,
) {
  const { starts, ends, scores, summary, count } = rows
  return wiggleRowsTable(
    {
      starts,
      ends,
      scores,
      minScores: summary?.minScores ?? scores,
      maxScores: summary?.maxScores ?? scores,
      count,
    },
    refName,
    { kind: 'value', read: () => source },
    { kind: 'value', read: () => summary !== undefined },
  )
}
