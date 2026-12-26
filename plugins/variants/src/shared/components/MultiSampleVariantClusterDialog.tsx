import { ClusterDialog } from '@jbrowse/tree-sidebar'
import { observer } from 'mobx-react'

import { runGenotypeClustering } from '../runGenotypeClustering.ts'

import type { ReducedModel } from '../clusterModelTypes.ts'

// What "cluster rows by genotype" means for the variant display: the
// genotype matrix over the rows on screen. The dialog itself is shared, and
// `run` is the same function the declarative `runClustering` autorun calls.
const MultiSampleVariantClusterDialog = observer(
  function MultiSampleVariantClusterDialog({
    model,
    handleClose,
  }: {
    model: ReducedModel
    handleClose: () => void
  }) {
    return (
      <ClusterDialog
        model={model}
        handleClose={handleClose}
        title="Cluster rows by genotype"
        description="This procedure will cluster the visible genotype data using hierarchical clustering"
        run={args => runGenotypeClustering({ model, ...args })}
      />
    )
  },
)

export default MultiSampleVariantClusterDialog
