import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

import SearchBox from './SearchBox.tsx'

import type { LinearGenomeViewModel } from '../model.ts'

const useStyles = makeStyles()(theme => ({
  text: {
    display: 'flex',
    alignItems: 'center',
  },
  searchBox: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    minWidth: 0,
  },
}))

const MIN_BOX_WIDTH = 100
const boxStyle = { margin: 0, minWidth: MIN_BOX_WIDTH }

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
  return (
    <span className={classes.searchBox}>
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
        {view.coarseTotalBpDisplayStr}
      </Typography>
    </span>
  )
})

export default HeaderSearchBoxes
