import { useRef } from 'react'

import {
  JBrowseLinearGenomeView,
  createViewStateAsync,
  useCreateViewState,
  useSessionObservers,
} from '@jbrowse/react-linear-genome-view2'

const STORAGE_KEY = 'jbrowse-lgv-example-session'

const assembly = {
  name: 'volvox',
  uri: 'https://jbrowse.org/genomes/volvox/volvox.2bit',
}

const tracks = [
  {
    trackId: 'volvox_gff3',
    name: 'Volvox genes',
    uri: 'https://jbrowse.org/code/jb2/main/test_data/volvox/volvox.sort.gff3.gz',
  },
]

const view = { loc: 'ctgA:1105..1221', tracks: ['volvox_gff3'] }

async function build() {
  const saved = localStorage.getItem(STORAGE_KEY)
  localStorage.removeItem(STORAGE_KEY)
  try {
    return await createViewStateAsync({
      assembly,
      tracks,
      session: saved ? JSON.parse(saved) : undefined,
      view,
    })
  } catch (e) {
    console.error(e)
    return createViewStateAsync({ assembly, tracks, view })
  }
}

export default function SessionPersistence() {
  const state = useCreateViewState(build)

  const resetting = useRef(false)

  useSessionObservers(state, {
    onSessionChange: session => {
      // a change still waiting is reported as the page closes
      if (!resetting.current) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
      }
    },
  })

  return state ? (
    <div>
      <p>
        Pan, zoom, or toggle tracks, then reload the page — the view comes back
        where you left it.{' '}
        <button
          onClick={() => {
            resetting.current = true
            localStorage.removeItem(STORAGE_KEY)
            location.reload()
          }}
        >
          Reset saved session
        </button>
      </p>
      <JBrowseLinearGenomeView viewState={state} />
    </div>
  ) : null
}
