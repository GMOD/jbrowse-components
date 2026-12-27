import { getSnapshot } from '@jbrowse/mobx-state-tree'

import type { TrackInit } from '@jbrowse/core/util/tracks'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * A shown track as another view's launch takes it: its trackId, or its whole
 * config where the track carries that itself (ADR-084) and no session list
 * holds the id.
 */
export function carriedTrack(track: IAnyStateTreeNode): TrackInit {
  const { configuration } = getSnapshot<{
    configuration: string | { trackId: string; [key: string]: unknown }
  }>(track)
  return typeof configuration === 'string'
    ? track.configuration.trackId
    : configuration
}
