import { ClusterDialog } from '@jbrowse/tree-sidebar'
import { observer } from 'mobx-react'

import { runMafClustering } from '../runMafClustering.ts'

import type { MafClusterSelf } from '../runMafClustering.ts'

// What "cluster rows by identity" means for a MAF display: per-bin identity to
// the reference over the focused rows, a hidden reference row among them so
// its leaf is in the tree when it shows again, where an unaligned bin scores zero.
// `run` is the function the declarative `runClustering` autorun calls.
// Running replaces the guide tree until "Reset row order" puts it back: the
// guide tree states how genomes relate in general, clustering how they differ
// here.
const MafClusterDialog = observer(function MafClusterDialog({
  model,
  handleClose,
}: {
  model: MafClusterSelf
  handleClose: () => void
}) {
  return (
    <ClusterDialog
      model={model}
      handleClose={() => {
        handleClose()
      }}
      title="Cluster rows by identity"
      description="This procedure will cluster the alignment rows by how much of the window each one aligns and matches at, using hierarchical clustering"
      canRun={model.autoClusterReady}
      run={args => runMafClustering({ model, ...args })}
    />
  )
})

export default MafClusterDialog
