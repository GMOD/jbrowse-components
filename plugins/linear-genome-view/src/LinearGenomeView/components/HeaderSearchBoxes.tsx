import { measureText } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

import SearchBox from './SearchBox.tsx'

import type { LinearGenomeViewModel } from '../model.ts'

const useStyles = makeStyles()(theme => ({
  text: {
    display: 'flex',
    alignItems: 'center',
    whiteSpace: 'nowrap',
  },
  searchBox: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    flexGrow: 1,
    // else the box's own width is the least the group takes, and it wraps
    // before it shrinks
    minWidth: 0,
    maxWidth: 'max-content',
  },
}))

const MIN_BOX_WIDTH = 100
const boxStyle = { margin: 0, minWidth: MIN_BOX_WIDTH }
const TEXT_SIZE = 12
const GAPS = 12

// One row's locate control in a header that stacks several linear genome views:
// the row's name, the compact search box, then the span on screen. The
// comparative view and the breakpoint split view each draw one per row, and each
// carried a character-identical copy of it — the same plugin-to-plugin import
// (`SearchBox`) both were already making, one file further down.
const HeaderSearchBoxes = observer(function HeaderSearchBoxes({
  view,
  label,
}: {
  view: LinearGenomeViewModel
  label: string
}) {
  const { classes } = useStyles()
  const span = view.coarseTotalBpDisplayStr
  // what the row needs with its box at its narrowest, so the boxes of a header
  // short of room shrink that far before one moves to a second line
  const flexBasis =
    measureText(label, TEXT_SIZE) +
    MIN_BOX_WIDTH +
    measureText(span, TEXT_SIZE) +
    GAPS
  return (
    <span className={classes.searchBox} style={{ flexBasis }}>
      <Typography
        variant="body2"
        color="text.secondary"
        className={classes.text}
      >
        {label}
      </Typography>
      <SearchBox
        model={view}
        showHelp={false}
        maxWidth={250}
        minWidth={MIN_BOX_WIDTH}
        style={boxStyle}
      />
      <Typography
        variant="body2"
        color="text.secondary"
        className={classes.text}
      >
        {span}
      </Typography>
    </span>
  )
})

export default HeaderSearchBoxes
