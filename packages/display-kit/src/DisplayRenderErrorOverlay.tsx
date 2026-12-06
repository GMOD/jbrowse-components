import ErrorOverlay from '@jbrowse/core/ui/ErrorOverlay'
import { Button, Tooltip } from '@mui/material'
import { observer } from 'mobx-react'

import type { RenderErrorProps } from '@jbrowse/display-ui'

const DisplayRenderErrorOverlay = observer(function DisplayRenderErrorOverlay({
  error,
  onRetry,
  height,
  gpuFallback,
}: RenderErrorProps) {
  return (
    <ErrorOverlay
      error={error}
      width="100%"
      height={height}
      onRetry={onRetry}
      extraAction={
        gpuFallback ? (
          <Tooltip title={gpuFallback.title}>
            <Button
              data-testid="use_canvas2d_button"
              onClick={gpuFallback.onClick}
            >
              {gpuFallback.label}
            </Button>
          </Tooltip>
        ) : undefined
      }
    />
  )
})

export default DisplayRenderErrorOverlay
