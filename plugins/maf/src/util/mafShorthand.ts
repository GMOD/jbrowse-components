import {
  dataFileOf,
  fillLocations,
  siblingOf,
  tabixIndexSnapshot,
} from '@jbrowse/core/configuration'

type Snapshot = Record<string, unknown>

/**
 * The one-line shorthand every MAF adapter's schema accepts: `uri` becomes the
 * adapter's gz slot, a `tree` sidecar becomes `treeLocation`, and `index`
 * derives the index slot the format uses, from the gz slot where that is
 * written out instead.
 */
export function expandMafShorthand(
  snap: Snapshot,
  gzSlot: string,
  index: (snap: Snapshot, file: Snapshot) => Snapshot,
  indexKeys: readonly string[] = [],
) {
  const file = dataFileOf(snap, gzSlot)
  return file
    ? fillLocations(
        snap,
        {
          ...(snap.tree
            ? { treeLocation: { uri: snap.tree, baseUri: snap.baseUri } }
            : {}),
          [gzSlot]: file,
          ...index(snap, file),
        },
        ['tree', ...indexKeys],
      )
    : snap
}

export function taiIndexSlot(_snap: Snapshot, file: Snapshot) {
  return { taiLocation: siblingOf(file, '.tai') }
}

export function tabixIndexSlot(snap: Snapshot, file: Snapshot) {
  return { index: tabixIndexSnapshot(snap, file) }
}
