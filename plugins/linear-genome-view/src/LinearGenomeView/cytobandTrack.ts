import { readConfObject } from '@jbrowse/core/configuration'
import { getSession, isSessionWithAddSessionTrack } from '@jbrowse/core/util'

import type { LinearGenomeViewModel } from './model.ts'

function cytobandAssemblies(view: LinearGenomeViewModel) {
  const { assemblyManager } = getSession(view)
  return view.assemblyNames.flatMap(name => {
    const assembly = assemblyManager.get(name)
    const conf = assembly?.configuration
    return assembly && conf && assembly.cytobandsByRefName.size > 0
      ? [
          {
            displayName: assembly.displayName,
            trackConf: cytobandTrackConf(
              assembly.name,
              readConfObject(conf, ['cytobands', 'adapter']),
            ),
          },
        ]
      : []
  })
}

function cytobandTrackConf(assemblyName: string, adapter: unknown) {
  return {
    type: 'FeatureTrack',
    trackId: `${assemblyName}-cytobands`,
    name: 'Cytobands',
    assemblyNames: [assemblyName],
    adapter,
    displayDefaults: {
      displayMode: 'collapsed',
      height: 30,
      encoding: { color: 'gieStain' },
      legend: { show: false },
    },
  }
}

export function cytobandTrackMenuItems(view: LinearGenomeViewModel) {
  const session = getSession(view)
  return isSessionWithAddSessionTrack(session)
    ? cytobandAssemblies(view).map(({ displayName, trackConf: conf }) => ({
        label:
          view.assemblyNames.length > 1
            ? `Open cytoband track (${displayName})`
            : 'Open cytoband track',
        onClick: () => {
          if (!session.tracks.some(t => t.trackId === conf.trackId)) {
            session.addSessionTrackConf(conf)
          }
          void view.launchTrack(conf.trackId)
        },
      }))
    : []
}
