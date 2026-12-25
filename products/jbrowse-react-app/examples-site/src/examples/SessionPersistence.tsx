import {
  JBrowseApp,
  createViewStateAsync,
  useCreateViewState,
  useSessionObservers,
} from '@jbrowse/react-app2'

const STORAGE_KEY = 'jbrowse-app-example-session'

const base = 'https://jbrowse.org/code/jb2/main/test_data/volvox'

const config = {
  assemblies: [
    { name: 'volvox', uri: 'https://jbrowse.org/genomes/volvox/volvox.2bit' },
  ],
  tracks: [
    {
      trackId: 'volvox_gff3',
      name: 'Volvox genes',
      uri: `${base}/volvox.sort.gff3.gz`,
    },
  ],
  defaultSession: {
    name: 'Persisted session',
    views: [
      {
        id: 'view-0',
        type: 'LinearGenomeView',
        assembly: 'volvox',
        loc: 'ctgA:1..50000',
        tracks: ['volvox_gff3'],
      },
    ],
  },
}

async function build() {
  const saved = localStorage.getItem(STORAGE_KEY)
  localStorage.removeItem(STORAGE_KEY)
  try {
    return await createViewStateAsync({
      config,
      session: saved ? JSON.parse(saved) : undefined,
    })
  } catch (e) {
    console.error(e)
    return createViewStateAsync({ config })
  }
}

export default function SessionPersistence() {
  const state = useCreateViewState(build)

  useSessionObservers(state, {
    onSessionChange: session => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
    },
  })

  return state ? (
    <JBrowseApp
      viewState={state}
      headerButtons={
        <button
          type="button"
          onClick={() => {
            state.setDefaultSession()
          }}
        >
          Reset saved session
        </button>
      }
    />
  ) : null
}
