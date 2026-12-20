import { DialogContentText } from '@mui/material'
import { observer } from 'mobx-react'

import ConfirmDialog from './ConfirmDialog.tsx'

import type { ReactNode } from 'react'

const FactoryResetDialog = observer(function FactoryResetDialog({
  onClose,
  open,
  onFactoryReset,
  description,
}: {
  onClose: () => void
  open: boolean
  onFactoryReset: () => void
  // what the reset discards, which differs by product: the default suits web,
  // where it only drops the session; Desktop passes its own list
  description?: ReactNode
}) {
  return (
    <ConfirmDialog
      open={open}
      title="Reset"
      submitText="Reset"
      submitColor="error"
      onCancel={onClose}
      onSubmit={() => {
        onFactoryReset()
        onClose()
      }}
    >
      {description ?? (
        <DialogContentText>
          Are you sure you want to reset? This will restore the default
          configuration.
        </DialogContentText>
      )}
    </ConfirmDialog>
  )
})

export default FactoryResetDialog
