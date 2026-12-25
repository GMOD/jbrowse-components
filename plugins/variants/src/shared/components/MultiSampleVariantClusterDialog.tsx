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
        // The same pair of gates the auto path uses (`autoClusterReady`), not
        // just "are there sources". In
        // phased mode the haplotype matrix needs `samplePloidy`, which arrives
        // with cellData; running before it builds a sample-level tree whose
        // leaves never match the haplotype rows, so the run appears to do
        // nothing. The row count is the second half: the menu row that opens
        // this dialog carries it too, but a subtree filter applied while the
        // dialog is open can take the rows away underneath it. Reachable while
        // the display is showing "region too large" — this RPC fetches its own
        // regions, so it happily succeeds there.
        canRun={model.clusteringReady && model.hasClusterableRows}
        run={args => runGenotypeClustering({ model, ...args })}
      />
    )
  },
)

export default MultiSampleVariantClusterDialog
