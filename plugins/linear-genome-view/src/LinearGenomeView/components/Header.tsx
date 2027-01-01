import CascadingMenuButton from '@jbrowse/core/ui/CascadingMenuButton'
import ControlRow from '@jbrowse/core/ui/ControlRow'
import ScrollZoomToggle from '@jbrowse/core/ui/ScrollZoomToggle'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import useMeasure from '@jbrowse/core/util/useMeasure'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import { useMediaQuery } from '@mui/material'
import { observer } from 'mobx-react'

import { HEADER_BAR_HEIGHT } from '../consts.ts'
import { headerFit } from '../headerFit.ts'
import HeaderClearHighlightButton, {
  highlightedDisplays,
} from './HeaderClearHighlightButton.tsx'
import HeaderPanControls from './HeaderPanControls.tsx'
import HeaderRegionWidth from './HeaderRegionWidth.tsx'
import HeaderTrackSelectorButton from './HeaderTrackSelectorButton.tsx'
import HeaderZoomControls from './HeaderZoomControls.tsx'
import OverviewScalebar from './OverviewScalebar.tsx'
import SearchBox, { searchBoxText, searchBoxWidth } from './SearchBox.tsx'

import type { LinearGenomeViewModel } from '../index.ts'

const useStyles = makeStyles()({
  headerBar: {
    // a floor, not a height: the controls outgrow it at large root fonts
    minHeight: HEADER_BAR_HEIGHT,
  },
  spacer: {
    flexGrow: 1,
  },
})

const Controls = observer(function Controls({
  model,
}: {
  model: LinearGenomeViewModel
}) {
  const { classes } = useStyles()
  const [ref, { width }] = useMeasure('width')
  const highlighted = highlightedDisplays(model)
  const rowMenu = !model.isTopLevelView
  // `pointer: coarse`: headless Chrome matches `pointer: none`, reading figure captures as phones
  const touch = useMediaQuery('(pointer: coarse)', {
    noSsr: true,
  })
  const fit = headerFit({
    width,
    searchBoxPx: searchBoxWidth(searchBoxText(model)),
    clearHighlight: highlighted.length > 0,
    rowMenu,
    touch,
  })
  return (
    <ControlRow className={classes.headerBar} ref={ref}>
      <HeaderTrackSelectorButton
        model={model}
        indent={fit.trackSelectorIndent}
      />
      {touch ? null : (
        <ScrollZoomToggle model={model} iconOnly={!fit.scrollZoomLabel} />
      )}
      <div className={classes.spacer} />
      {touch ? null : (
        <HeaderPanControls model={model} compact={!fit.panButtonSpacing} />
      )}
      <SearchBox model={model} />
      <HeaderClearHighlightButton highlighted={highlighted} />
      {fit.regionWidth ? <HeaderRegionWidth model={model} /> : null}
      <HeaderZoomControls model={model} showSlider={fit.zoomSlider} />
      <div className={classes.spacer} />
      {rowMenu ? (
        <CascadingMenuButton
          tooltip="Row menu"
          menuItems={() => model.menuItems()}
        >
          <MoreVertIcon fontSize="small" />
        </CascadingMenuButton>
      ) : null}
    </ControlRow>
  )
})

const LinearGenomeViewHeader = observer(function LinearGenomeViewHeader({
  model,
}: {
  model: LinearGenomeViewModel
}) {
  const { showHeader, showHeaderOverview } = model
  return showHeader ? (
    showHeaderOverview ? (
      <OverviewScalebar model={model}>
        <Controls model={model} />
      </OverviewScalebar>
    ) : (
      <Controls model={model} />
    )
  ) : null
})

export default LinearGenomeViewHeader
