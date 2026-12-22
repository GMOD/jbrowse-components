import { cx, makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import ZoomTransform from './ZoomTransform.tsx'
import { elidedBlockStyles } from './util.ts'

import type { LinearGenomeViewModel } from '../index.ts'

type LGV = LinearGenomeViewModel

const useStyles = makeStyles()(theme => ({
  absoluteFill: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  block: {
    position: 'absolute',
    height: '100%',
  },
  boundaryBlock: {
    background: theme.palette.action.disabledBackground,
  },
  // opaque: translucent would darken unevenly where two layers overlap
  regionSeparator: {
    background: theme.palette.regionSeparator,
  },
  elided: {
    ...elidedBlockStyles,
  },
}))

const PaddingBlocks = observer(function PaddingBlocks({
  model,
  offset = 0,
}: {
  model: LGV
  offset?: number
}) {
  const { classes } = useStyles()
  const spans = model.paddingSpans

  if (spans.length === 0) {
    return null
  }

  const kindClass = {
    seam: classes.regionSeparator,
    elided: classes.elided,
    boundary: classes.boundaryBlock,
  }

  return (
    <ZoomTransform model={model} offset={offset}>
      <div className={classes.absoluteFill}>
        {/* keyed by position: a zoom changes every span key and would rebuild the list */}
        {spans.map(({ x, width, kind }, i) => (
          <div
            // eslint-disable-next-line @eslint-react/no-array-index-key -- position IS the identity here; keying by the span's block identity is what the pooling above removes
            key={i}
            className={cx(classes.block, kindClass[kind])}
            style={{ transform: `translateX(${x}px)`, width }}
          />
        ))}
      </div>
    </ZoomTransform>
  )
})

export default PaddingBlocks
