import { addExtraTrackMenuItems } from '@jbrowse/core/ui/buildExtraTrackMenuItems'
import { isSessionWithMultipleViews } from '@jbrowse/core/util'
import { isSameAssemblyName } from '@jbrowse/core/util/tracks'
import { isTrackContainer } from '@jbrowse/core/util/types'
import ViewComfyIcon from '@mui/icons-material/ViewComfy'

import { importableTrack } from './SpreadsheetView/importableTrack.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

function openAlignments(view: unknown) {
  return isTrackContainer(view)
    ? view.tracks
        .filter(track =>
          track.displays.some(d => d.type === 'LinearAlignmentsDisplay'),
        )
        .map(track => track.configuration.trackId)
    : []
}

function assemblyNamesOf(view: unknown) {
  return typeof view === 'object' &&
    view !== null &&
    'assemblyNames' in view &&
    Array.isArray(view.assemblyNames)
    ? (view.assemblyNames as string[])
    : []
}

/**
 * Adds "Open in spreadsheet view" to a variant, BED, BEDPE or STAR-Fusion
 * track's menu, in the track selector and under the in-view menu's Track
 * actions. The views its rows open start with the reads open in this one.
 */
export default function SpreadsheetTrackMenuItemsF(
  pluginManager: PluginManager,
) {
  addExtraTrackMenuItems(pluginManager, ({ session, config, view }) => {
    const importable = importableTrack(pluginManager, config)
    if (
      !importable?.assemblyNames.length ||
      !isSessionWithMultipleViews(session)
    ) {
      return undefined
    }
    const { assemblyNames } = importable
    return {
      label: 'Open in spreadsheet view',
      icon: ViewComfyIcon,
      onClick: () => {
        const shown = assemblyNamesOf(view)
        void session.launchView('SpreadsheetView', {
          assembly:
            assemblyNames.find(name =>
              shown.some(other =>
                isSameAssemblyName(name, other, session.assemblyManager),
              ),
            ) ?? assemblyNames[0],
          track: config.trackId,
          drilldownTracks: openAlignments(view),
        })
      },
    }
  })
}
