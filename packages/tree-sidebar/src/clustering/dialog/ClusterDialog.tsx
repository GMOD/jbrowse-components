import { Dialog, ErrorBanner, SubmitForm } from '@jbrowse/core/ui'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

import ClusterProgress from '../ClusterProgress.tsx'
import { useClusterRun } from '../useClusterRun.ts'
import ClusterAdvancedOptions from './ClusterAdvancedOptions.tsx'
import { resolveClusterRunArgs } from './clusterRunArgs.ts'

import type { ClusterDialogProps } from './types.ts'

/**
 * The "Cluster rows by ..." dialog for every clusterable display.
 * `useClusterRun` owns the run's lifecycle; the display contributes `run` and
 * `canRun`.
 */
const ClusterDialog = observer(function ClusterDialog({
  model,
  handleClose,
  title,
  description,
  maxWidth,
  canRun,
  run: runClustering,
  advancedOptions,
}: ClusterDialogProps) {
  const { status, loading, error, run, stop } = useClusterRun({
    model,
    onSuccess: () => {
      handleClose()
    },
    run: handles => runClustering(resolveClusterRunArgs(model, handles)),
  })
  return (
    <Dialog
      open
      title={title}
      maxWidth={maxWidth}
      onClose={(_, reason) => {
        // don't close on backdrop click
        if (reason !== 'backdropClick') {
          handleClose()
        }
      }}
    >
      <SubmitForm
        submitText="Run clustering"
        submitDisabled={loading || !canRun}
        onSubmit={() => {
          void run()
        }}
        onCancel={() => {
          stop()
          handleClose()
        }}
      >
        {description ? (
          <Typography style={{ marginBottom: 30 }}>{description}</Typography>
        ) : null}
        <ClusterAdvancedOptions>{advancedOptions}</ClusterAdvancedOptions>
        <div>
          {loading ? (
            <ClusterProgress
              status={status}
              onStop={() => {
                stop()
              }}
            />
          ) : null}
          {error ? <ErrorBanner error={error} /> : null}
        </div>
      </SubmitForm>
    </Dialog>
  )
})

export default ClusterDialog
