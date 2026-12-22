import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import {
  TICK_LABEL_FONT_SIZE,
  refNameLabelSpanPx,
  tickLabelWidth,
} from '../util.ts'

import type { LinearGenomeViewModel } from '../index.ts'

type LGV = LinearGenomeViewModel

const useStyles = makeStyles()(theme => ({
  container: {
    position: 'absolute',
    height: 13,
    pointerEvents: 'none',
    // clip, not hidden: never a scroll container
    overflow: 'clip',
  },
  tick: {
    position: 'absolute',
    width: 0,
    display: 'flex',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  tickLabel: {
    fontSize: TICK_LABEL_FONT_SIZE,
    zIndex: 1,
    lineHeight: 'normal',
    pointerEvents: 'none',
    background: theme.palette.background.paper,
    padding: '0 2px',
  },
}))

const ScalebarCoordinateLabels = observer(function ScalebarCoordinateLabels({
  model,
}: {
  model: LGV
}) {
  const { classes } = useStyles()
  const { scalebarLabels, staticBlocks, staticBlocksTranslateX } = model
  // rounded because these are text
  const offsetLeft = Math.round(staticBlocksTranslateX)

  // hide rather than drop numbers under the sticky label and caption: the node count is pooled
  const { labels, caption, captionSpanPx } = model.scalebarRefNameLabels
  const sticky = labels.find(l => l.sticky)
  const covered = [
    ...(sticky ? [refNameLabelSpanPx(sticky)] : []),
    ...(caption === undefined ? [] : [{ left: 0, right: captionSpanPx }]),
  ]

  return (
    <div
      className={classes.container}
      style={{
        width: staticBlocks.totalWidthPx,
        transform: `translateX(${offsetLeft - 1}px)`,
      }}
    >
      {/* keyed by position: keying by base rebuilds every node on zoom */}
      {scalebarLabels.map(({ x, label }, i) => {
        const halfWidth = tickLabelWidth(label) / 2
        const centerPx = offsetLeft - 1 + x
        const hidden = covered.some(
          span =>
            centerPx - halfWidth < span.right &&
            centerPx + halfWidth > span.left,
        )
        return (
          <div
            // eslint-disable-next-line @eslint-react/no-array-index-key -- position IS the identity here; keying by label is what the pooling above removes
            key={i}
            className={classes.tick}
            style={{
              transform: `translateX(${x}px)`,
              visibility: hidden ? 'hidden' : undefined,
            }}
          >
            <div className={classes.tickLabel}>{label}</div>
          </div>
        )
      })}
    </div>
  )
})

export default ScalebarCoordinateLabels
