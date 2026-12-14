import { fillLocations, tabixIndexSnapshot } from '@jbrowse/core/configuration'

type Snapshot = Record<string, unknown>

/**
 * The one-line shorthand every MAF adapter's schema accepts: `uri` becomes the
 * adapter's gz slot, a `tree` sidecar becomes `treeLocation`, and `index`
 * derives the index slot the format uses. A snapshot already in full form
 * passes through untouched.
 */
export function expandMafShorthand(
  snap: Snapshot,
  gzSlot: string,
  index: (snap: Snapshot) => Snapshot,
  indexKeys: readonly string[] = [],
) {
  // @deprecated `nhUri`, jbrowse-plugin-mafviewer 1.6.1's spelling: write `tree`
  const tree = snap.tree ?? snap.nhUri
  return snap.uri
    ? fillLocations(
        snap,
        {
          ...(tree
            ? { treeLocation: { uri: tree, baseUri: snap.baseUri } }
            : {}),
          [gzSlot]: { uri: snap.uri, baseUri: snap.baseUri },
          ...index(snap),
        },
        ['tree', 'nhUri', ...indexKeys],
      )
    : snap
}

export function taiIndexSlot(snap: Snapshot) {
  return { taiLocation: { uri: `${snap.uri}.tai`, baseUri: snap.baseUri } }
}

export function tabixIndexSlot(snap: Snapshot) {
  return { index: tabixIndexSnapshot(snap) }
}
