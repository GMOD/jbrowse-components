import { junctionKey } from '../../features/junctions/junctions.ts'

import type { MergedJunction } from '../../features/junctions/junctions.ts'

export const JUNCTION_FEATURE_ID_PREFIX = 'junctions-'

// Scoped by group, so selecting a junction in one sample's section does not
// outline it in every other.
export function junctionFeatureId(
  groupKey: string,
  arc: Pick<
    MergedJunction,
    'refName' | 'start' | 'endRefName' | 'end' | 'kind' | 'feet'
  >,
) {
  return `${JUNCTION_FEATURE_ID_PREFIX}${groupKey}-${junctionKey(arc)}`
}
