import { ClusterDialog, MIN_CLUSTER_ROWS } from '@jbrowse/tree-sidebar'
import { observer } from 'mobx-react'

import { runWiggleClustering } from '../runWiggleClustering.ts'
import SamplesPerPixelField from './SamplesPerPixelField.tsx'
import { useClusterSamplingOptions } from './clusterOptions.ts'

import type { ReducedModel } from '../clusterModelTypes.ts'

// "Cluster rows by score": the score matrix over the visible region, binned at
// the chosen sampling density.
const WiggleClusterDialog = observer(function WiggleClusterDialog({
  model,
  handleClose,
}: {
  model: ReducedModel
  handleClose: () => void
}) {
  const { samplesPerPixel, setSamplesPerPixel } = useClusterSamplingOptions()
  return (
    <ClusterDialog
      model={model}
      handleClose={handleClose}
      title="Cluster rows by score"
      description="This procedure will cluster the rows by their scores across the window in view, using hierarchical clustering"
      maxWidth="xl"
      canRun={model.shownRows.length >= MIN_CLUSTER_ROWS}
      run={args => runWiggleClustering({ model, samplesPerPixel, ...args })}
      advancedOptions={
        <SamplesPerPixelField
          value={samplesPerPixel}
          onChange={val => {
            setSamplesPerPixel(val)
          }}
        />
      }
    />
  )
})

export default WiggleClusterDialog
