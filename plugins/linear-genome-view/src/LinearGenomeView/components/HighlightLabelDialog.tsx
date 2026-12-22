import { useState } from 'react'

import { SubmitDialog } from '@jbrowse/core/ui'
import { TextField } from '@mui/material'
import { observer } from 'mobx-react'

const HighlightLabelDialog = observer(function HighlightLabelDialog({
  label,
  onSubmit,
  handleClose,
}: {
  label?: string
  onSubmit: (label: string | undefined) => void
  handleClose: () => void
}) {
  const [val, setVal] = useState(label ?? '')
  return (
    <SubmitDialog
      open
      maxWidth="xs"
      fullWidth
      title="Edit highlight label"
      onCancel={handleClose}
      onSubmit={() => {
        onSubmit(val.trim() || undefined)
        handleClose()
      }}
    >
      <TextField
        label="Label"
        autoFocus
        fullWidth
        variant="outlined"
        value={val}
        onChange={event => {
          setVal(event.target.value)
        }}
      />
    </SubmitDialog>
  )
})

export default HighlightLabelDialog
