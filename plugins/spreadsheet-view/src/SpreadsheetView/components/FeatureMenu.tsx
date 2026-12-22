import CascadingMenuButton from '@jbrowse/core/ui/CascadingMenuButton'
import { SimpleFeature, assembleLocStringRaw } from '@jbrowse/core/util'
import {
  breakpointSplitViewId,
  hasBreakpointSplitView,
  junctionEnds,
  launchBreakpointSplitView,
  pairedEndsLocString,
} from '@jbrowse/sv-core'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import { observer } from 'mobx-react'

import { locationLinkClick } from '../util.ts'

import type { SimpleFeatureSerialized } from '@jbrowse/core/util'
import type {
  BreakpointSplitViewHost,
  Callset,
  FindJunctionsNear,
  SvEvent,
} from '@jbrowse/sv-core'

// either side of each breakpoint when a row's two ends open as one view
const PAIRED_END_WINDOW_BP = 5000

const FeatureMenu = observer(function FeatureMenu({
  assemblyName,
  session,
  spreadsheetViewId,
  feature,
  trackIds,
  callset,
  findJunctionsNear,
  svEventFor,
}: {
  spreadsheetViewId: string
  assemblyName: string
  session: BreakpointSplitViewHost
  feature: SimpleFeatureSerialized
  /** the sheet's `drilldownTrackIds`; both launches open them */
  trackIds: string[]
  /** the track the sheet's rows were read from, where it is one */
  callset?: Callset
  /** the sheet's read of the callset; chain walking is offered only with it */
  findJunctionsNear?: FindJunctionsNear
  svEventFor: (feature: SimpleFeatureSerialized) => SvEvent | undefined
}) {
  return (
    <CascadingMenuButton
      size="small"
      sx={{ padding: 0 }}
      data-testid="spreadsheet-row-menu"
      menuItems={[
        {
          label: 'Open in linear genome view',
          onClick: () =>
            locationLinkClick({
              spreadsheetViewId,
              assemblyName,
              session,
              locString:
                pairedEndsLocString(
                  new SimpleFeature(feature),
                  PAIRED_END_WINDOW_BP,
                ) ?? assembleLocStringRaw(feature),
              trackIds,
            }),
        },
        // a host may ship the sheet without breakpoint-split-view, and a row
        // naming no other end has nothing to open in it
        ...(hasBreakpointSplitView(session) &&
        junctionEnds(new SimpleFeature(feature))
          ? [
              {
                label: 'Open in breakpoint split view',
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
