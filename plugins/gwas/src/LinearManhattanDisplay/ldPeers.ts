import { viewDisplays } from '@jbrowse/core/util/viewDisplays'

import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

/** A Manhattan display another one in its view can set the index SNP of. */
export interface LdPeer {
  takesLdIndex: boolean
  colorByLdToHit: (hit: { refName: string; start: number }) => void
}

function isLdPeer(thing: unknown): thing is LdPeer {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'takesLdIndex' in thing &&
    'colorByLdToHit' in thing
  )
}

/** The other displays in `node`'s view that can color by LD to an index SNP. */
export function ldPeers(node: IAnyStateTreeNode) {
  return viewDisplays(node).filter(
    (d): d is LdPeer => isLdPeer(d) && d !== node && d.takesLdIndex,
  )
}
