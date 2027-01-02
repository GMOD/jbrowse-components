import { clamp } from '@jbrowse/core/util'
import {
  basePaintedAt,
  bpIntoPaintedBase,
} from '@jbrowse/core/util/Base1DUtils'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import CloseIcon from '@mui/icons-material/Close'
import { IconButton, Tooltip } from '@mui/material'
import { observer } from 'mobx-react'

import { RESIZE_ALL_HANDLE_HEIGHT } from '../consts.ts'

import type { LinearGenomeViewModel } from '../index.ts'

type LGV = LinearGenomeViewModel

const useStyles = makeStyles()(theme => ({
  centerLineContainer: {
    background: 'transparent',
    height: '100%',
    zIndex: 4,
    position: 'absolute',
    left: 0,
    border: `1px ${theme.palette.action.active} solid`,
    borderTop: 'none',
    borderBottom: 'none',
    pointerEvents: 'none',
  },
  centerLineText: {
    position: 'absolute',
    left: 0,
    // clear of the handle resizing all tracks, which covers it
    bottom: RESIZE_ALL_HANDLE_HEIGHT,
    display: 'flex',
    alignItems: 'center',
    gap: 2,
    whiteSpace: 'nowrap',
    fontWeight: 'bold',
  },
  dismiss: {
    pointerEvents: 'auto',
    padding: 2,
  },
}))

const CenterLine = observer(function CenterLine({ model }: { model: LGV }) {
  const { bpPerPx, centerLineInfo, tracks, width } = model
  const { classes } = useStyles()
  const left =
    centerLineInfo && bpPerPx < 1
      ? width / 2 -
        bpIntoPaintedBase(centerLineInfo, centerLineInfo.offset) / bpPerPx
      : width / 2

  return tracks.length ? (
    <div
      data-testid="centerline_container"
      className={classes.centerLineContainer}
      role="presentation"
      style={{
        transform: `translateX(${left}px)`,
        width: Math.max(1 / bpPerPx, 1),
      }}
    >
      {centerLineInfo && (
        <div
          data-testid="centerline_text"
          className={classes.centerLineText}
          role="presentation"
          style={{
            transform: `translateX(${Math.max(1 / bpPerPx, 1) + 5}px)`,
          }}
        >
          {centerLineInfo.refName}:{' '}
          {(
            clamp(
              basePaintedAt(centerLineInfo, centerLineInfo.offset),
              centerLineInfo.start,
              centerLineInfo.end - 1,
            ) + 1
          ).toLocaleString('en-US')}
          <Tooltip title="Hide center line">
            <IconButton
              className={classes.dismiss}
              onClick={() => {
                model.setShowCenterLine(false)
              }}
            >
              <CloseIcon fontSize="inherit" />
            </IconButton>
          </Tooltip>
        </div>
      )}
    </div>
  ) : null
})

export default CenterLine
