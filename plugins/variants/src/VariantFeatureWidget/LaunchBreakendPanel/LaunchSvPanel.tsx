import BaseCard from '@jbrowse/core/BaseFeatureWidget/BaseFeatureDetail/BaseCard'
import { ActionLink } from '@jbrowse/core/ui'
import {
  SimpleFeature,
  assembleLocString,
  getBpDisplayStr,
  getSession,
} from '@jbrowse/core/util'
import { junctionEnds } from '@jbrowse/core/util/svAlt'
import {
  SHOW_BOTH_BREAKENDS,
  breakpointSplitViewId,
  hasBreakpointSplitView,
  launchBreakpointSplitView,
  linearGenomeViewOf,
  navToLoc,
  widgetAssemblyName,
} from '@jbrowse/sv-core'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

import { SPLIT_VIEW_MIN_SPAN } from '../svLaunchType.ts'

import type { VariantFeatureWidgetModel } from '../stateModelFactory.ts'
import type { VCFFeatureSerialized } from '../types.ts'

const LaunchSvPanel = observer(function LaunchSvPanel({
  model,
  feature,
}: {
  model: VariantFeatureWidgetModel
  feature: VCFFeatureSerialized
}) {
  const assemblyName = widgetAssemblyName(model)
  const { trackId } = model
  const record = new SimpleFeature(feature)
  const view = linearGenomeViewOf(model.view)
  const { refName, start, end, name, type = 'variant' } = feature
  const length = end - start
  const locString = assembleLocString({ refName, start, end })
  return assemblyName ? (
    <BaseCard title="Launch views">
      <Typography>
        {`${type} at ${locString}, spanning ${getBpDisplayStr(length)}`}
      </Typography>
      <ul>
        <li>
          <ActionLink
            onClick={() => {
              navToLoc(locString, model, 0.2)
            }}
          >
            Zoom to variant in linear view
          </ActionLink>
        </li>
        {length >= SPLIT_VIEW_MIN_SPAN && hasBreakpointSplitView(model) ? (
          <li>
            <ActionLink
              onClick={() => {
                launchBreakpointSplitView({
                  session: getSession(model),
                  view,
                  assemblyName,
                  // a deletion written as sequence names no other end
                  feature: junctionEnds(record)
                    ? record
                    : new SimpleFeature({
                        uniqueId: 'sv',
                        name,
                        refName,
                        start,
                        end: start + 1,
                        mate: { refName, start: end, end: end + 1 },
                      }),
                  stableViewId: breakpointSplitViewId(
                    view ? model.id : `${model.id}_${trackId}`,
                    assemblyName,
                  ),
                  defaultTrackIds:
                    trackId === undefined ? undefined : [trackId],
                })
              }}
            >
              {SHOW_BOTH_BREAKENDS}
            </ActionLink>
          </li>
        ) : null}
      </ul>
    </BaseCard>
  ) : null
})

export default LaunchSvPanel
