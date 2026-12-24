import { getNotificationSink, getSession } from '@jbrowse/core/util'
import {
  isLooseTrackConfig,
  normalizeTrackInit,
} from '@jbrowse/core/util/tracks'
import { isTrackRecipe } from '@jbrowse/core/util/withLaunchInput'

import { preloadTrackDisplay } from './preloadTrackDisplay.ts'

import type { LaunchTrackOptions, TrackInit } from '@jbrowse/core/util/tracks'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * The entry itself when it is a whole track config (ADR-084), naming its own
 * data as `adapter` or `uri`; undefined for one that opens a catalog track.
 */
export function inlineTrackConf(entry: TrackInit) {
  return typeof entry !== 'string' &&
    ('adapter' in entry || isLooseTrackConfig(entry))
    ? entry
    : undefined
}

/**
 * Opens a launch's `tracks` one at a time through `launch`, stopping once the
 * launch is superseded.
 */
export async function launchTrackEntries(
  view: IStateTreeNode & { type: string },
  entries: TrackInit[],
  superseded: () => boolean,
  launch: (trackId: string, options: LaunchTrackOptions) => Promise<unknown>,
) {
  for (const entry of entries) {
    if (!isTrackRecipe(entry)) {
      getNotificationSink(view).notifyError(
        `${JSON.stringify(entry)} in \`tracks\` is not a trackId or an object with one`,
      )
      continue
    }
    const { trackId, trackSnapshot, displaySnapshot, modifiers } =
      normalizeTrackInit(entry)
    const inlineConf = inlineTrackConf(entry)
    if (modifiers.length) {
      getSession(view).notify(
        `"${trackId}" ${modifiers.join(' ')}: track options apply only in a linear genome view`,
        'warning',
      )
    }
    const { type } = displaySnapshot
    await preloadTrackDisplay(
      view,
      trackId,
      typeof type === 'string' ? type : undefined,
    )
    if (superseded()) {
      return
    }
    await launch(
      trackId,
      inlineConf
        ? { inlineConf }
        : { trackSnapshot, settings: displaySnapshot },
    )
  }
}
