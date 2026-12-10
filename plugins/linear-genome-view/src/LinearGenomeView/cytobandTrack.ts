import { readConfObject } from '@jbrowse/core/configuration'
import { getSession, isSessionWithAddSessionTrack } from '@jbrowse/core/util'

import type { LinearGenomeViewModel } from './model.ts'
import type { SessionWithAddSessionTrack } from '@jbrowse/core/util'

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

function openCytobandTrack(
  view: LinearGenomeViewModel,
  session: SessionWithAddSessionTrack,
  trackConf: ReturnType<typeof cytobandTrackConf>,
) {
  if (!session.tracks.some(t => t.trackId === trackConf.trackId)) {
    session.addSessionTrackConf(trackConf)
  }
  void view.launchTrack(trackConf.trackId)
}

export function cytobandTrackMenuItems(view: LinearGenomeViewModel) {
  const session = getSession(view)
  const { assemblyNames } = view
  return isSessionWithAddSessionTrack(session)
    ? assemblyNames.flatMap(name => {
        const assembly = session.assemblyManager.get(name)
        const conf = assembly?.configuration
        return conf && assembly.cytobandsByRefName.size > 0
          ? [
              {
                label:
                  assemblyNames.length > 1
                    ? `Open cytoband track (${assembly.displayName})`
                    : 'Open cytoband track',
                onClick: () => {
                  openCytobandTrack(
                    view,
                    session,
                    cytobandTrackConf(
                      name,
                      readConfObject(conf, ['cytobands', 'adapter']),
                    ),
                  )
                },
              },
            ]
          : []
      })
    : []
}
