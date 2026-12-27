import CascadingMenuButton from '@jbrowse/core/ui/CascadingMenuButton'
import { SimpleFeature } from '@jbrowse/core/util'
import {
  SHOW_BOTH_BREAKENDS,
  breakpointSplitViewId,
  hasBreakpointSplitView,
  junctionEnds,
  launchBreakpointSplitView,
  placesBothEnds,
} from '@jbrowse/sv-core'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import { observer } from 'mobx-react'

import type { SimpleFeatureSerialized } from '@jbrowse/core/util'
import type {
  BreakpointSplitViewHost,
  Callset,
  FindJunctionsNear,
  SvEvent,
} from '@jbrowse/sv-core'

const FeatureMenu = observer(function FeatureMenu({
  assemblyName,
  session,
  spreadsheetViewId,
  feature,
  trackIds,
  callset,
  findJunctionsNear,
  svEventFor,
  onOpenLinear,
}: {
  spreadsheetViewId: string
  assemblyName: string
  session: BreakpointSplitViewHost
  feature: SimpleFeatureSerialized
  /** the sheet's `drilldownTrackIds`, which the split view opens */
  trackIds: string[]
  /** the track the sheet's rows were read from, where it is one */
  callset?: Callset
  /** the sheet's read of the callset; chain walking is offered only with it */
  findJunctionsNear?: FindJunctionsNear
  svEventFor: (feature: SimpleFeatureSerialized) => SvEvent | undefined
  onOpenLinear: () => void
}) {
  const ends = junctionEnds(new SimpleFeature(feature))
  return (
    <CascadingMenuButton
      size="small"
      sx={{ padding: 0 }}
      data-testid="spreadsheet-row-menu"
      menuItems={[
        {
          label: 'Open in linear genome view',
          onClick: onOpenLinear,
        },
        // a host may ship the sheet without breakpoint-split-view, and a row
        // naming no other end this assembly has leaves it nothing to open
        ...(hasBreakpointSplitView(session) &&
        ends &&
        placesBothEnds(session, assemblyName, ends)
          ? [
              {
                label: SHOW_BOTH_BREAKENDS,
                onClick: () => {
                  launchBreakpointSplitView({
                    session,
                    feature: new SimpleFeature(feature),
                    assemblyName,
                    stableViewId: breakpointSplitViewId(
                      spreadsheetViewId,
                      assemblyName,
                    ),
                    defaultTrackIds: trackIds,
                    callset,
                    findJunctionsNear,
                    event: svEventFor(feature),
                  })
                },
              },
            ]
          : []),
      ]}
    >
      <ArrowDropDownIcon />
    </CascadingMenuButton>
  )
})

export default FeatureMenu
