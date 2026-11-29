import { useId, useState } from 'react'

import {
  EmbedProvider,
  EngineBoundary,
  Toolbar,
  TrackStack,
} from '@jbrowse/display-ui/embed'
import { useCreateViewState } from '@jbrowse/react-linear-genome-view2'
import { observer } from 'mobx-react'

const brca1 = 'chr17:43,044,295..43,125,364'

const loads = {
  name: 'hg38 (2bit), which loads',
  assembly: {
    name: 'hg38',
    uri: 'https://hgdownload.soe.ucsc.edu/goldenPath/hg38/bigZips/hg38.2bit',
  },
  loc: brca1,
}

const scenarios = [
  loads,
  {
    name: 'GRCh38 (bgzip FASTA), four files to fetch first',
    assembly: {
      name: 'GRCh38',
      uri: 'https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz',
      refNameAliases: {
        uri: 'https://jbrowse.org/genomes/GRCh38/hg38_aliases.txt',
      },
    },
    loc: 'chr17:1..2,000,000',
  },
  {
    name: 'a sequence file behind a 404',
    assembly: {
      name: 'hg38',
      uri: 'https://jbrowse.org/genomes/GRCh38/does-not-exist.2bit',
    },
    loc: brca1,
  },
  {
    name: 'a view with no location yet',
    assembly: {
      name: 'hg38',
      uri: 'https://hgdownload.soe.ucsc.edu/goldenPath/hg38/bigZips/hg38.2bit',
    },
    loc: undefined,
  },
  {
    name: 'a hosted genome that does not exist',
    jbrowseHub: 'not-a-genome',
    loc: brca1,
  },
]

type Scenario = (typeof scenarios)[number]

const Browser = observer(function Browser({
  scenario,
}: {
  scenario: Scenario
}) {
  const { name: _name, loc, ...genome } = scenario
  const tracks = ['hg38_phylop']
  const state = useCreateViewState({
    ...genome,
    tracks: [
      {
        trackId: 'hg38_phylop',
        name: 'phyloP 100-way conservation',
        uri: 'https://jbrowse.org/demos/phylop/hg38.phyloP100way.brca1.bw',
        displayDefaults: {
          height: 100,
          encoding: { color: { value: '#3a7ca5' } },
        },
      },
    ],
    view: loc ? { loc, tracks } : undefined,
  })
  if (!state) {
    return null
  }
  const { session } = state
  const { view } = session
  return (
    <EmbedProvider session={session}>
      <button
        type="button"
        style={{ marginBottom: 8 }}
        onClick={() => {
          void view.launchTrack('a_track_that_is_not_in_the_config')
        }}
      >
        Show a track that isn't in the config
      </button>
      {view.status.type === 'noRegions' ? (
        <div role="status" style={{ padding: '10px 12px' }}>
          This view has no location.{' '}
          <button
            type="button"
            onClick={() => {
              view.setLaunch({ assembly: 'hg38', loc: brca1, tracks })
            }}
          >
            Show {brca1}
          </button>
        </div>
      ) : (
        <TrackStack view={view} />
      )}
    </EmbedProvider>
  )
})

const ViewLoadingAndErrors = observer(function ViewLoadingAndErrors() {
  const radioGroupId = useId()
  const [scenario, setScenario] = useState<Scenario>(loads)
  return (
    <div>
      <Toolbar>
        Load
        {scenarios.map(option => (
          <label key={option.name}>
            <input
              type="radio"
              name={radioGroupId}
              checked={scenario === option}
              onChange={() => {
                setScenario(option)
              }}
            />
            {option.name}
          </label>
        ))}
      </Toolbar>
      <EngineBoundary key={scenario.name}>
        <Browser scenario={scenario} />
      </EngineBoundary>
    </div>
  )
})

export default ViewLoadingAndErrors
