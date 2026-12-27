import { getSnapshot } from '@jbrowse/mobx-state-tree'

import type { TrackInit } from '@jbrowse/core/util/tracks'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * A shown track as another view's launch takes it: its trackId, or its whole
 * config where the track carries that itself (ADR-084) and no session list
 * holds the id. A track's snapshot writes its `configuration` in the same two
 * forms.
 */
export function carriedTrack(track: IAnyStateTreeNode): TrackInit {
  return getSnapshot<{ configuration: TrackInit }>(track).configuration
}
