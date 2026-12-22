import { useState } from 'react'

import { SingleSlider } from '@jbrowse/core/ui'
import CascadingMenuButton from '@jbrowse/core/ui/CascadingMenuButton'
import { getBpDisplayStr } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import MoreVert from '@mui/icons-material/MoreVert'
import { observer } from 'mobx-react'

import { zoomMenuItems } from '../menuItems.ts'
import ZoomButton from './ZoomButton.tsx'

import type { LinearGenomeViewModel } from '../index.ts'

const useStyles = makeStyles()(theme => ({
  container: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
  },
  slider: {
    width: 100,
    color: theme.palette.text.secondary,
    // no transition: the value changes every frame, so MUI's ease never completes
    '& .MuiSlider-thumb, & .MuiSlider-track': {
      transition: 'none',
    },
  },
}))

// own observer: it tracks live bpPerPx, the surrounding buttons must not
const ZoomSlider = observer(function ZoomSlider({
  model,
}: {
  model: LinearGenomeViewModel
}) {
  const { classes } = useStyles()
  const { width, maxBpPerPx, minBpPerPx, bpPerPx } = model
  const [dragValue, setDragValue] = useState<number | null>(null)
  const value = dragValue ?? -Math.log2(bpPerPx) * 100
  const windowSize = (sliderValue: number) =>
    `Window size: ${getBpDisplayStr(2 ** (-sliderValue / 100) * width)}`
  return (
    <SingleSlider
      size="small"
      className={classes.slider}
      value={value}
      min={-Math.log2(maxBpPerPx) * 100}
      max={-Math.log2(minBpPerPx) * 100}
      onChangeCommitted={val => {
        setDragValue(null)
        model.cancelZoomAnimation()
        model.zoomTo(2 ** (-val / 100))
      }}
      valueLabelDisplay="auto"
      aria-label="Zoom level"
      valueLabelFormat={newValue => windowSize(newValue)}
      getAriaValueText={newValue => windowSize(newValue)}
      onChange={val => {
        if (dragValue === null) {
          model.cancelZoomAnimation()
        }
        setDragValue(val)
      }}
    />
  )
})

const HeaderZoomControls = observer(function HeaderZoomControls({
  model,
  showSlider = true,
}: {
  model: LinearGenomeViewModel
  showSlider?: boolean
}) {
  const { classes } = useStyles()
  return (
    <div className={classes.container}>
      <ZoomButton model={model} direction="out" />
      {showSlider ? <ZoomSlider model={model} /> : null}
      <ZoomButton model={model} direction="in" />
      <CascadingMenuButton
        tooltip="Zoom options"
        menuItems={() => zoomMenuItems(model)}
      >
        <MoreVert />
      </CascadingMenuButton>
    </div>
  )
})

export default HeaderZoomControls
