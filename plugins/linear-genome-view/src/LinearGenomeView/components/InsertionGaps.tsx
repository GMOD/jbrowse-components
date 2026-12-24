import { measureText } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import type { LinearGenomeViewModel } from '../index.ts'

type LGV = LinearGenomeViewModel

const FONT_SIZE = 11

const useStyles = makeStyles()({
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: '100%',
    boxSizing: 'border-box',
    pointerEvents: 'none',
    background: 'rgba(128, 0, 128, 0.07)',
    borderLeft: '1px solid rgba(128, 0, 128, 0.6)',
    borderRight: '1px solid rgba(128, 0, 128, 0.6)',
  },
  chip: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: '100%',
    boxSizing: 'border-box',
    zIndex: 2,
    border: 'none',
    padding: 0,
    margin: 0,
    overflow: 'clip',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    color: 'white',
    background: 'rgb(128, 0, 128)',
    fontSize: FONT_SIZE,
    lineHeight: 'normal',
    '&:hover': {
      background: 'rgb(160, 0, 160)',
    },
  },
})

/** The tint over each expanded insertion's columns, behind the tracks. */
export const InsertionGapFills = observer(function InsertionGapFills({
  model,
}: {
  model: LGV
}) {
  const { classes } = useStyles()
  return model.visibleInsertions.map(b => (
    <div
      key={b.displayedRegionIndex}
      data-testid="insertion-gap"
      className={classes.fill}
      style={{
        transform: `translateX(${b.screenStartPx}px)`,
        width: Math.max(1, b.screenEndPx - b.screenStartPx),
      }}
    />
  ))
})

/** Each expanded insertion's size on the ruler, which has no coordinate there. A click closes it. */
export const InsertionGapChips = observer(function InsertionGapChips({
  model,
}: {
  model: LGV
}) {
  const { classes } = useStyles()
  return model.visibleInsertions.map(b => {
    const region = model.displayedRegions[b.displayedRegionIndex]
    const length = region ? region.end - region.start : 0
    const width = Math.max(10, b.screenEndPx - b.screenStartPx)
    const text = [
      `${length.toLocaleString('en-US')} bp insertion ✕`,
      `${length.toLocaleString('en-US')} ✕`,
      '✕',
    ].find(t => measureText(t, FONT_SIZE) + 6 <= width)
    return (
      <button
        type="button"
        key={b.displayedRegionIndex}
        data-testid="insertion-gap-chip"
        className={classes.chip}
        title={`Collapse this ${length.toLocaleString('en-US')} bp insertion`}
        style={{
          transform: `translateX(${b.screenStartPx - 1}px)`,
          width,
        }}
        onClick={() => {
          model.collapseInsertion(b.displayedRegionIndex)
        }}
      >
        {text}
      </button>
    )
  })
})
