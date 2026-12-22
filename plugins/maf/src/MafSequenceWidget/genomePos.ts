import { partitionPoint } from '@jbrowse/core/util/binarySearch'

import type { WidgetRegion } from './stateModelFactory.ts'

/**
 * The reference base a display column shows, or `undefined` for an inserted
 * column (the worker's `-1` sentinel) and an out-of-range one. The tooltip and
 * the cross-display hover highlight both read it.
 */
export function colToLocus(
  col: number,
  {
    colToGenomePos,
    regionStartCols,
  }: { colToGenomePos: number[]; regionStartCols: number[] },
  regions: readonly WidgetRegion[],
): WidgetRegion | undefined {
  const pos = colToGenomePos[col]
  const next = partitionPoint(
    0,
    regionStartCols.length,
    i => regionStartCols[i]! <= col,
  )
  const region = regions[next - 1]
  return pos !== undefined && pos >= 0 && region
    ? {
        refName: region.refName,
        start: pos,
        end: pos + 1,
        assemblyName: region.assemblyName,
      }
    : undefined
}
