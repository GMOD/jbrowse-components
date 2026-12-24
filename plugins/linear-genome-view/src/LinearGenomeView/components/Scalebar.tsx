import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Paper } from '@mui/material'
import { observer } from 'mobx-react'

import { SCALE_BAR_HEIGHT } from '../consts.ts'
import Gridlines from './Gridlines.tsx'
import { InsertionGapChips } from './InsertionGaps.tsx'
import PaddingBlocks from './PaddingBlocks.tsx'
import ScalebarCoordinateLabels from './ScalebarCoordinateLabels.tsx'
import ScalebarRefNameLabels from './ScalebarRefNameLabels.tsx'

import type { LinearGenomeViewModel } from '../index.ts'

type LGV = LinearGenomeViewModel

const useStyles = makeStyles()({
  // clip, not hidden: a scroll container could be scrolled silently, misaligning labels
  container: {
    overflow: 'clip',
    position: 'relative',
    height: SCALE_BAR_HEIGHT,
    boxSizing: 'border-box',
  },
})

const Scalebar = observer(function Scalebar({ model }: { model: LGV }) {
  const { classes } = useStyles()

  return (
    <Paper
      // keeps the view's click-drag pan from also starting here
      data-gesture-owner="true"
      className={classes.container}
      variant="outlined"
    >
      <Gridlines model={model} offset={1} />
      <PaddingBlocks model={model} offset={1} />
      <ScalebarCoordinateLabels model={model} />
      <ScalebarRefNameLabels model={model} />
      <InsertionGapChips model={model} />
    </Paper>
  )
})

export default Scalebar
