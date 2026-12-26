import { ClusterDialog } from '@jbrowse/tree-sidebar'
import { observer } from 'mobx-react'

import { runMarkClustering } from '../runMarkClustering.ts'

import type { MarkClusterDialogModel } from '../runMarkClustering.ts'

const MarkClusterDialog = observer(function MarkClusterDialog({
  model,
  handleClose,
}: {
  model: MarkClusterDialogModel
  handleClose: () => void
}) {
  return (
    <ClusterDialog
      model={model}
      handleClose={handleClose}
      title="Cluster rows by similarity"
      description={`This procedure will cluster the rows by ${model.rowCompare?.by === 'y' ? 'the values their bars or points stand at' : `their ${model.rowCompareLabel}`} across the window in view, using hierarchical clustering`}
      run={args => runMarkClustering({ model, ...args })}
    />
  )
})

export default MarkClusterDialog
