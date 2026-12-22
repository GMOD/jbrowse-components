import CascadingMenuButton from '@jbrowse/core/ui/CascadingMenuButton'
import ControlRow from '@jbrowse/core/ui/ControlRow'
import { TrackSelector as TrackSelectorIcon } from '@jbrowse/core/ui/Icons'
import ScrollZoomToggle from '@jbrowse/core/ui/ScrollZoomToggle'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import {
  HeaderSearchBoxRow,
  rowLabels,
  useSearchBoxPrefs,
} from '@jbrowse/plugin-linear-genome-view'
import LinkIcon from '@mui/icons-material/Link'
import { ToggleButton, Tooltip } from '@mui/material'
import { observer } from 'mobx-react'

import ConnectionKey from './ConnectionKey.tsx'

import type { BreakpointViewModel } from '../model.ts'

const useStyles = makeStyles()({
  header: {
    flexWrap: 'wrap',
    padding: 4,
  },
  buttons: {
    display: 'flex',
    alignItems: 'center',
  },
  toggleButton: {
    border: 'none',
  },
})

const Header = observer(function Header({
  model,
}: {
  model: BreakpointViewModel
}) {
  const { classes } = useStyles()
  const { views } = model
  const prefs = useSearchBoxPrefs('bsv', views.length)
  return (
    <ControlRow className={classes.header}>
      <div className={classes.buttons}>
        <CascadingMenuButton
          tooltip="Open track selectors"
          menuItems={() =>
            rowLabels(views).map((label, idx) => ({
              label,
              onClick: () => {
                views[idx]!.activateTrackSelector()
              },
            }))
          }
        >
          <TrackSelectorIcon />
        </CascadingMenuButton>
        <ScrollZoomToggle model={model} iconOnly />
        <Tooltip title="Link views (sync scroll/zoom across views)">
          <ToggleButton
            value="linkViews"
            selected={model.linkViews}
            onChange={() => {
              model.setLinkViews(!model.linkViews)
            }}
            className={classes.toggleButton}
            size="small"
          >
            <LinkIcon fontSize="small" />
          </ToggleButton>
        </Tooltip>
      </div>

      {prefs.showSearchBoxes ? (
        <HeaderSearchBoxRow views={views} sideBySide={prefs.sideBySide} />
      ) : null}
      <ConnectionKey model={model} />
    </ControlRow>
  )
})
export default Header
