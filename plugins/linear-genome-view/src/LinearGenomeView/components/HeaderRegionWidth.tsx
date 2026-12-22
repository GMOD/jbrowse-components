import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Tooltip, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import type { LinearGenomeViewModel } from '../index.ts'

const useStyles = makeStyles()(theme => ({
  bp: {
    display: 'flex',
    alignItems: 'center',
    minWidth: 50,
    fontVariantNumeric: 'tabular-nums',
    color: theme.palette.text.secondary,
  },
}))

const HeaderRegionWidth = observer(function HeaderRegionWidth({
  model,
}: {
  model: LinearGenomeViewModel
}) {
  const { classes } = useStyles()
  return (
    <Tooltip title="Sequence shown in this view" describeChild>
      <Typography
        variant="body2"
        className={classes.bp}
        data-testid="header_region_width"
      >
        {model.effectiveTotalBpDisplayStr}
      </Typography>
    </Tooltip>
  )
})

export default HeaderRegionWidth
