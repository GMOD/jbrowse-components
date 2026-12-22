import { originHeadId, originTailId } from '@jbrowse/core/util/originCut'

/**
 * The id of the feature a drawn one is, or is a piece of where a circular
 * origin cut it in two: what a list of the user's picks stores, so a pick on
 * either piece is one on the feature.
 */
export function uncutFeatureId(id: string) {
  return originHeadId(id) ?? id
}

const PICK_LISTS = ['soloFeatureIds', 'hiddenFeatureIds', 'expandedGeneIds']

/**
 * A display's snapshot with its lists of picks naming uncut features, each
 * once: 5.0.0-rc.2 stored the id of whichever piece was clicked.
 */
export function withUncutPicks(snap: Record<string, unknown>) {
  const lists = PICK_LISTS.flatMap((key): [string, unknown[]][] => {
    const ids: unknown = snap[key]
    return Array.isArray(ids)
      ? [
          [
            key,
            [
              ...new Set(
                ids.map((id: unknown) =>
                  typeof id === 'string' ? uncutFeatureId(id) : id,
                ),
              ),
            ],
          ],
        ]
      : []
  })
  return lists.length > 0 ? { ...snap, ...Object.fromEntries(lists) } : snap
}

/** Every id the feature `id` names, or is a piece of, can draw under. */
export function featurePieceIds(id: string) {
  const uncut = uncutFeatureId(id)
  return [uncut, originTailId(uncut)]
}
