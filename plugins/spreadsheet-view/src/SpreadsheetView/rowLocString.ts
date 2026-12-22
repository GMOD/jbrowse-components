import { assembleLocStringRaw } from '@jbrowse/core/util'

import type { GridRow } from './SpreadsheetModel.tsx'
import type { SimpleFeatureSerialized } from '@jbrowse/core/util'

// what `jb2export batch` shows either side of a record: split reads at a
// breakpoint, or the bases around a small variant
export const FLANK_BP = 500
const SMALL_VARIANT_FLANK_BP = 50
const SMALL_VARIANT_BP = 50

function withFlank(
  { refName, start, end }: { refName: string; start: number; end: number },
  flank = FLANK_BP,
) {
  return assembleLocStringRaw({
    refName,
    start: Math.max(0, start - flank),
    end: end + flank,
  })
}

/** The other end of a row's record, and the sequence around it */
export function mateLocString({
  refName,
  pos,
}: {
  refName: string
  pos: number
}) {
  return withFlank({ refName, start: pos, end: pos + 1 })
}

/** A row's own record from end to end, and the sequence around it */
export function ownLocString({
  feature,
  derived: { svType, mate, size = 0 },
}: GridRow & { feature: SimpleFeatureSerialized }) {
  const small =
    svType === undefined && mate === undefined && size < SMALL_VARIANT_BP
  return withFlank(feature, small ? SMALL_VARIANT_FLANK_BP : FLANK_BP)
}
