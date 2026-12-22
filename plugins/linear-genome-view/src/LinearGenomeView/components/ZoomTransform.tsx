import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import type { LinearGenomeViewModel } from '../index.ts'
import type { ReactNode } from 'react'

type LGV = LinearGenomeViewModel

const useStyles = makeStyles()({
  zoomContainer: {
    position: 'absolute',
    top: 0,
    height: '100%',
    width: '100%',
    pointerEvents: 'none',
  },
  innerContainer: {
    position: 'absolute',
    height: '100%',
    pointerEvents: 'none',
    willChange: 'transform',
  },
})

const ZoomTransform = observer(function ZoomTransform({
  model,
  offset = 0,
  children,
}: {
  model: LGV
  offset?: number
  children: ReactNode
}) {
  const { classes } = useStyles()
  const { staticBlocks, staticBlocksTranslateX } = model
  return (
    <div className={classes.zoomContainer}>
      <div
        className={classes.innerContainer}
        style={{
          // unrounded: the children are paths and boxes, not text
          transform: `translateX(${staticBlocksTranslateX - offset}px)`,
          width: staticBlocks.totalWidthPx,
        }}
      >
        {children}
      </div>
    </div>
  )
})

export default ZoomTransform
