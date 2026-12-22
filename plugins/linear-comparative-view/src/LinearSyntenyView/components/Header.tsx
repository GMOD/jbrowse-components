import ControlRow from '@jbrowse/core/ui/ControlRow'
import ScrollZoomToggle from '@jbrowse/core/ui/ScrollZoomToggle'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import useMeasure from '@jbrowse/core/util/useMeasure'
import {
  HeaderSearchBoxRow,
  useSearchBoxPrefs,
} from '@jbrowse/plugin-linear-genome-view'
import { ColorBySelector, TrackWarningsButton } from '@jbrowse/synteny-core'
import { observer } from 'mobx-react'

import { showsHeaderLabels } from '../headerLabels.ts'
import FollowSyntenyToggle from './FollowSyntenyToggle.tsx'
import SyntenySettingsMenu from './SyntenySettingsMenu.tsx'
import TrackSelectorMenuButton from './TrackSelectorMenuButton.tsx'
import ViewOptionsMenuButton from './ViewOptionsMenuButton.tsx'

import type { LinearSyntenyViewModel } from '../model.ts'

const useStyles = makeStyles()({
  headerBar: {
    minHeight: 48,
  },
  endOfBar: {
    marginLeft: 'auto',
  },
})

// A redesign folding these buttons into one view menu and moving each row's
// locate box and name onto the row was built and declined
const Header = observer(function Header({
  model,
}: {
  model: LinearSyntenyViewModel
}) {
  const { classes } = useStyles()
  const prefs = useSearchBoxPrefs('lcv', model.views.length)
  const [ref, { width }] = useMeasure('width')
  const labels = showsHeaderLabels({
    width,
    searchRows: prefs.showSearchBoxes
      ? prefs.sideBySide
        ? model.views.length
        : 1
      : 0,
    numbered:
      new Set(model.views.map(v => v.assemblyDisplayNames.join(','))).size <
      model.views.length,
  })

  return (
    <ControlRow className={classes.headerBar} ref={ref}>
      <TrackSelectorMenuButton model={model} />
      <ViewOptionsMenuButton model={model} />
      <ScrollZoomToggle model={model} iconOnly={!labels} />
      <FollowSyntenyToggle model={model} iconOnly={!labels} />

      <ColorBySelector model={model} />
      <SyntenySettingsMenu model={model} prefs={prefs} />

      {prefs.showSearchBoxes ? (
        <HeaderSearchBoxRow views={model.views} sideBySide={prefs.sideBySide} />
      ) : null}

      <TrackWarningsButton
        model={model}
        noun="synteny"
        title="Synteny warnings"
        className={classes.endOfBar}
      />
    </ControlRow>
  )
})
export default Header
