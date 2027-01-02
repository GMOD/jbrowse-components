import BaseCard from '@jbrowse/core/BaseFeatureWidget/BaseFeatureDetail/BaseCard'
import { ActionLink } from '@jbrowse/core/ui'
import { SimpleFeature, getSession } from '@jbrowse/core/util'
import { junctionEnds } from '@jbrowse/core/util/svAlt'
import {
  SHOW_BOTH_BREAKENDS,
  breakpointSplitViewId,
  hasBreakpointSplitView,
  launchBreakpointSplitView,
  linearGenomeViewOf,
  makeFindJunctionsNear,
  navToLoc,
  placesBothEnds,
  widgetAssemblyName,
} from '@jbrowse/sv-core'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

import type { VariantFeatureWidgetModel } from '../stateModelFactory.ts'
import type { SimpleFeatureSerialized } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

const LocStringList = observer(function LocStringList({
  locStrings,
  model,
}: {
  locStrings: string[]
  model: VariantFeatureWidgetModel
}) {
  return locStrings.length ? (
    <div>
      <Typography>Navigate to breakend endpoint in linear view:</Typography>
      <ul>
        {locStrings.map(locString => (
          <li key={locString}>
            {locString}{' '}
            <ActionLink
              onClick={() => {
                navToLoc(locString, model)
              }}
            >
              Open in linear view
            </ActionLink>
          </li>
        ))}
      </ul>
    </div>
  ) : null
})

// One link, not one per endpoint: the split view is launched from the feature,
// and launchBreakpointSplitView resolves the mate from it, so a multi-mate
// record used to render N links that all did the same thing. The endpoints
// themselves are enumerated by LocStringList above.
const LaunchBreakpointSplitViewPanel = observer(
  function LaunchBreakpointSplitViewPanel({
    model,
    feature,
  }: {
    model: VariantFeatureWidgetModel
    feature: SimpleFeatureSerialized
  }) {
    const assemblyName = widgetAssemblyName(model)
    const record = new SimpleFeature(feature)
    const ends = junctionEnds(record)
    return assemblyName &&
      ends &&
      placesBothEnds(getSession(model), assemblyName, ends) ? (
      <ActionLink
        onClick={() => {
          const { track, trackId } = model
          const view = linearGenomeViewOf(model.view)
          const display =
            trackId === undefined
              ? undefined
              : view?.getTrack(trackId)?.displays[0]
          const filters =
            display && 'filters' in display
              ? (display.filters as FieldPredicate[])
              : undefined
          launchBreakpointSplitView({
            session: getSession(model),
            view,
            assemblyName,
            feature: record,
            findJunctionsNear: track
              ? makeFindJunctionsNear(track, assemblyName, filters)
              : undefined,
            // with no view to copy tracks from, one view per callset, since a
            // reused one keeps the tracks it opened with
            stableViewId: breakpointSplitViewId(
              view ? model.id : `${model.id}_${trackId}`,
              assemblyName,
            ),
            defaultTrackIds: trackId === undefined ? undefined : [trackId],
            callset: trackId === undefined ? undefined : { trackId, filters },
          })
        }}
      >
        {SHOW_BOTH_BREAKENDS}
      </ActionLink>
    ) : null
  },
)

const LaunchBreakendPanel = observer(function LaunchBreakendPanel({
  model,
  locStrings,
  feature,
}: {
  locStrings: string[]
  model: VariantFeatureWidgetModel
  feature: SimpleFeatureSerialized
}) {
  return (
    <BaseCard title="Breakends">
      <LocStringList model={model} locStrings={locStrings} />
      {hasBreakpointSplitView(model) ? (
        <LaunchBreakpointSplitViewPanel model={model} feature={feature} />
      ) : null}
    </BaseCard>
  )
})

export default LaunchBreakendPanel
