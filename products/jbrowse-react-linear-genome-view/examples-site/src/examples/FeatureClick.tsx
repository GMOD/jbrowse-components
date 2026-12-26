import { useState } from 'react'

import { LinearGenomeView } from '@jbrowse/react-linear-genome-view2'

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

interface Clicked {
  name?: string
  type?: string
  start: number
  end: number
}

export default function FeatureClick() {
  const [clicked, setClicked] = useState<Clicked>()
  return (
    <div>
      <p>
        {clicked
          ? `${clicked.type} ${clicked.name}, ${clicked.start + 1}-${clicked.end}`
          : 'Click a gene'}
      </p>
      <LinearGenomeView
        assembly={assembly}
        tracks={tracks}
        view={{ loc: 'ctgA:1-20,000', tracks: ['volvox_gff3'] }}
        configuration={{ formatDetails: { show: false } }}
        onFeatureSelect={feature => {
          setClicked(feature as Clicked)
        }}
      />
    </div>
  )
}
