import { observer } from 'mobx-react'

import { progressLabel } from '../util/progress.ts'
import LoadingEllipses from './LoadingEllipses.tsx'
import { progressAria } from './progressAria.ts'

import type { TypographyProps } from '@mui/material'

/**
 * The body of every loading indicator: an indeterminate phase shows the label
 * with animated dots, a determinate one the label with its percentage. Callers
 * own the layout.
 */
const LoadingProgress = observer(function LoadingProgress({
  message,
  fraction,
  variant,
}: {
  message?: string
  fraction?: number
  variant?: TypographyProps['variant']
}) {
  const label = message || 'Loading'
  return (
    <LoadingEllipses
      variant={variant}
      message={progressLabel(label, fraction)}
      dots={fraction === undefined}
      {...progressAria(label, fraction)}
    />
  )
})

export default LoadingProgress
