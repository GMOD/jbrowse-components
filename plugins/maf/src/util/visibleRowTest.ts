import { narrows, rowFilterTest } from '@jbrowse/tree-sidebar/narrowRows'

import { copyParent } from './sampleCopies.ts'

import type { MafRow } from '../types.ts'
import type { RowNarrowing } from '@jbrowse/tree-sidebar/narrowRows'

/** What narrows the species, as the display sends it to the worker. */
export type MafRowNarrowing = Omit<RowNarrowing, 'rowAlias'>

/**
 * Whether `narrowing` shows a row, for the worker's two reads and the
 * display's `shownRows` alike. A copy row (`hg38~2`) is kept or hidden by its
 * own name or its sample's, and `filter` reads its sample's attributes off
 * `samples`, a species they do not list having none.
 */
export function visibleRowTest(
  samples: readonly MafRow[],
  narrowing: MafRowNarrowing | undefined,
): (rowId: string) => boolean {
  if (!narrowing || !narrows(narrowing)) {
    return () => true
  }
  const kept = new Set(narrowing.kept)
  const hidden = new Set(narrowing.hidden)
  const admits = rowFilterTest(narrowing.filter)
  const byName = new Map(samples.map(s => [s.name, s]))
  return rowId => {
    const sampleId = copyParent(rowId) ?? rowId
    const names = (set: ReadonlySet<string>) =>
      set.has(rowId) || set.has(sampleId)
    return (
      (kept.size === 0 || names(kept)) &&
      !names(hidden) &&
      (!admits || admits(byName.get(sampleId) ?? {}))
    )
  }
}
