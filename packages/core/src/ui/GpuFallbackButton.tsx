import { Button, Tooltip } from '@mui/material'
import { observer } from 'mobx-react'

import { gpuFallbackAction } from './gpuFallback.ts'

/**
 * The "Use Canvas2D" remedy on a GPU error banner, for the MUI chrome.
 *
 * **Renders nothing when the error is not one it fixes**, which is what lets a
 * call site pass it unconditionally as `extraAction` instead of repeating the
 * predicate. Every place that repeated it is a place that could forget it, and
 * two already had.
 */
const GpuFallbackButton = observer(function GpuFallbackButton({
  error,
  onRetry,
}: {
  error: unknown
  onRetry: () => void
}) {
  const action = gpuFallbackAction(error, onRetry)
  return action ? (
    <Tooltip title={action.title}>
      <Button data-testid="use_canvas2d_button" onClick={action.onClick}>
        {action.label}
      </Button>
    </Tooltip>
  ) : null
})

export default GpuFallbackButton
