import { StatusProgressBar } from '@jbrowse/core/ui'
import {
  progressLabel,
  statusFraction,
  statusMessageText,
} from '@jbrowse/core/util'
import { Button } from '@mui/material'
import { observer } from 'mobx-react'

import type { RpcStatus } from '@jbrowse/core/util'

/**
 * The in-progress row of the cluster dialog: the current phase and percentage,
 * a Stop button pushed to the far right so it never crowds the text, and a
 * determinate bar underneath.
 *
 * The bar holds at 0 rather than going indeterminate for the sub-second startup
 * before the first counts arrive. Every clustering phase reports counts, so a
 * sweep here says only "something is happening" during the one moment that is
 * never in doubt. The label leaves the percentage off until there is a real one.
 *
 * The cost is that a determinate 0 announces "0 percent" for that moment where
 * an indeterminate bar would announce nothing. Revisit if the startup ever stops
 * being sub-second.
 */
const ClusterProgress = observer(function ClusterProgress({
  status,
  onStop,
}: {
  status?: RpcStatus
  onStop: () => void
}) {
  const fraction = statusFraction(status)
  return (
    <div style={{ padding: '24px 8px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          marginBottom: 8,
        }}
      >
        <span style={{ flex: 1 }}>
          {progressLabel(statusMessageText(status), fraction) || 'Loading...'}
        </span>
        <Button variant="contained" color="primary" onClick={onStop}>
          Stop
        </Button>
      </div>
      <StatusProgressBar label="Clustering" fraction={fraction ?? 0} />
    </div>
  )
})

export default ClusterProgress
