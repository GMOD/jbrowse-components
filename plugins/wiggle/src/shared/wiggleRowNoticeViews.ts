import { sourceRowValue } from './wiggleRowGroups.ts'

import type { Source } from '../util.ts'

/** What {@link wiggleRowNoticeViews} reads. */
export interface WiggleRowNoticeHost {
  isGroupedRows: boolean
  isDensityMode: boolean
  sharesPanel: boolean
  rowsField: string
  discoveredRows: Source[]
  wiggleRows: readonly { sources: readonly unknown[] }[]
}

/** What the rows settings leave the plot unable to draw apart. */
export function wiggleRowNoticeViews(self: WiggleRowNoticeHost) {
  return {
    /**
     * #getter
     * A `rows.field` no subtrack carries, and a heatmap laying several
     * sources on one strip. The corner notice and the tables both warn with
     * these.
     */
    get wiggleRowNotices(): string[] {
      return [
        ...(self.isGroupedRows &&
        self.discoveredRows.length > 0 &&
        !self.discoveredRows.some(
          row => sourceRowValue(row, self.rowsField) !== '',
        )
          ? [
              `rows: no subtrack carries "${self.rowsField}", so every subtrack shares one row`,
            ]
          : []),
        ...(self.isDensityMode &&
        self.sharesPanel &&
        self.wiggleRows.some(row => row.sources.length > 1)
          ? [
              self.isGroupedRows
                ? `rows: a heatmap row on "${self.rowsField}" draws its sources on one strip, the last covering the rest; put each source on a row of its own`
                : 'rows: an overlaid heatmap draws every source on one strip, the last covering the rest; put the sources on rows',
            ]
          : []),
      ]
    },
  }
}
