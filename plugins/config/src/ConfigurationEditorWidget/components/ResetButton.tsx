import RestartAltIcon from '@mui/icons-material/RestartAlt'
import { IconButton, Tooltip } from '@mui/material'
import { observer } from 'mobx-react'

import type { SlotFacade } from '@jbrowse/core/configuration'

const ResetButton = observer(function ResetButton({
  slot,
  onReset = slot.set,
}: {
  slot: SlotFacade
  onReset?: (value: unknown) => void
}) {
  const label = slot.resetsToBase
    ? "Reset to the track's config"
    : 'Reset to default'
  return slot.modified ? (
    <Tooltip title={label}>
      <IconButton
        aria-label={label}
        onClick={() => {
          onReset(slot.resetValue)
        }}
      >
        <RestartAltIcon />
      </IconButton>
    </Tooltip>
  ) : null
})

export default ResetButton
