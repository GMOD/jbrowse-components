import { getEnv, getSession } from '@jbrowse/core/util'
import {
  canonicalTrackId,
  toTrackConfigEntry,
  trackDisplayType,
} from '@jbrowse/core/util/tracks'

import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * Loads the code of the display `view` opens a track as. A launch awaits this
 * and then asks whether it was withdrawn, since a `launchTrack` that has the
 * code to load itself adds its track whatever happened meanwhile. A failure is
 * left for `launchTrack` to meet again and report.
 */
export async function preloadTrackDisplay(
  view: IStateTreeNode & { type: string },
  trackId: string,
  requestedType?: string,
) {
  try {
    const { pluginManager } = getEnv(view)
    const session = getSession(view)
    const conf = session.getTrackById(canonicalTrackId(session, trackId))
    const displayType =
      conf &&
      trackDisplayType(
        pluginManager,
        toTrackConfigEntry(conf),
        view.type,
        requestedType,
      )
    if (displayType) {
      await pluginManager
        .resolveDisplayTypeRecord(displayType)
        ?.loadStateModel()
    }
  } catch {
    // reported by launchTrack
  }
}
